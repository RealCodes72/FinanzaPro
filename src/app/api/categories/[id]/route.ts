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

    const current = db
      .prepare("SELECT * FROM categories WHERE id = ?")
      .get(Number(id)) as
      | { id: number; name: string; type: string; color: string; monthly_budget: number }
      | undefined;

    if (!current) {
      return NextResponse.json({ error: "Categoría no encontrada" }, { status: 404 });
    }

    const name = body.name !== undefined ? String(body.name).trim() : current.name;
    const color = body.color !== undefined ? String(body.color) : current.color;
    const monthlyBudget =
      body.monthly_budget !== undefined
        ? Math.max(0, Number(body.monthly_budget || 0))
        : current.monthly_budget;

    db.prepare(
      "UPDATE categories SET name = ?, color = ?, monthly_budget = ? WHERE id = ?"
    ).run(name, color, monthlyBudget, Number(id));

    const updated = db
      .prepare("SELECT * FROM categories WHERE id = ?")
      .get(Number(id));
    return NextResponse.json(updated);
  } catch (error) {
    console.error("PUT /api/categories/[id] error:", error);
    return NextResponse.json(
      { error: "Error al actualizar categoría" },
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
    db.prepare("DELETE FROM categories WHERE id = ?").run(Number(id));
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("DELETE /api/categories/[id] error:", error);
    return NextResponse.json(
      { error: "Error al eliminar categoría" },
      { status: 500 }
    );
  }
}
