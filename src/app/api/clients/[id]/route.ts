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
        { error: "El nombre del cliente es obligatorio" },
        { status: 400 }
      );
    }

    db.prepare(
      "UPDATE clients SET name = ?, email = ?, phone = ?, notes = ? WHERE id = ?"
    ).run(
      name,
      String(body.email || ""),
      String(body.phone || ""),
      String(body.notes || ""),
      Number(id)
    );

    const updated = db
      .prepare("SELECT * FROM clients WHERE id = ?")
      .get(Number(id));
    return NextResponse.json(updated);
  } catch (error) {
    console.error("PUT /api/clients/[id] error:", error);
    return NextResponse.json(
      { error: "Error al actualizar cliente" },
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
    db.prepare("DELETE FROM clients WHERE id = ?").run(Number(id));
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("DELETE /api/clients/[id] error:", error);
    return NextResponse.json(
      { error: "Error al eliminar cliente" },
      { status: 500 }
    );
  }
}
