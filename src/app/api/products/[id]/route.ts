import { NextRequest, NextResponse } from "next/server";
import { requireTenant } from "@/lib/tenant";

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const tenant = await requireTenant();
    if (!tenant.ok) return tenant.response;
    const { db } = tenant;
    const body = await req.json();
    const name = String(body.name || "").trim();
    if (!name) {
      return NextResponse.json(
        { error: "El nombre es obligatorio" },
        { status: 400 }
      );
    }

    const type = body.type === "service" ? "service" : "product";
    const price = Math.max(0, Number(body.price || 0));
    const cost = Math.max(0, Number(body.cost || 0));
    const sku = String(body.sku || "");
    const active = body.active === 0 ? 0 : 1;

    db.prepare(
      "UPDATE products SET name = ?, type = ?, price = ?, cost = ?, sku = ?, active = ? WHERE id = ?"
    ).run(name, type, price, cost, sku, active, Number(id));

    const updated = db
      .prepare("SELECT * FROM products WHERE id = ?")
      .get(Number(id));
    return NextResponse.json(updated);
  } catch (error) {
    console.error("PUT /api/products/[id] error:", error);
    return NextResponse.json(
      { error: "Error al actualizar producto/servicio" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const tenant = await requireTenant();
    if (!tenant.ok) return tenant.response;
    const { db } = tenant;
    db.prepare("DELETE FROM products WHERE id = ?").run(Number(id));
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("DELETE /api/products/[id] error:", error);
    return NextResponse.json(
      { error: "Error al eliminar producto/servicio" },
      { status: 500 }
    );
  }
}
