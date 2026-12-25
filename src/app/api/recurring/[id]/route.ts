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
      .prepare("SELECT * FROM recurring_items WHERE id = ?")
      .get(Number(id)) as
      | {
          id: number;
          name: string;
          type: string;
          amount: number;
          category_id: number | null;
          payment_method: string;
          day_of_month: number;
          notes: string;
          active: number;
        }
      | undefined;

    if (!current) {
      return NextResponse.json({ error: "No encontrado" }, { status: 404 });
    }

    const name = body.name !== undefined ? String(body.name).trim() : current.name;
    const type =
      body.type !== undefined
        ? body.type === "income"
          ? "income"
          : "expense"
        : current.type;
    const amount =
      body.amount !== undefined ? Math.max(0, Number(body.amount)) : current.amount;
    const categoryId =
      body.category_id !== undefined
        ? body.category_id
          ? Number(body.category_id)
          : null
        : current.category_id;
    const paymentMethod =
      body.payment_method !== undefined
        ? String(body.payment_method)
        : current.payment_method;
    const dayOfMonth =
      body.day_of_month !== undefined
        ? Math.min(31, Math.max(1, Number(body.day_of_month)))
        : current.day_of_month;
    const notes = body.notes !== undefined ? String(body.notes) : current.notes;
    const active =
      body.active !== undefined ? (body.active ? 1 : 0) : current.active;

    db.prepare(
      `UPDATE recurring_items
       SET name = ?, type = ?, amount = ?, category_id = ?, payment_method = ?,
           day_of_month = ?, notes = ?, active = ?
       WHERE id = ?`
    ).run(
      name,
      type,
      amount,
      categoryId,
      paymentMethod,
      dayOfMonth,
      notes,
      active,
      Number(id)
    );

    const updated = db
      .prepare(
        `SELECT r.*, c.name as category_name
         FROM recurring_items r
         LEFT JOIN categories c ON c.id = r.category_id
         WHERE r.id = ?`
      )
      .get(Number(id));

    return NextResponse.json(updated);
  } catch (error) {
    console.error("PUT /api/recurring/[id] error:", error);
    return NextResponse.json(
      { error: "Error al actualizar movimiento fijo" },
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
    db.prepare("DELETE FROM recurring_items WHERE id = ?").run(Number(id));
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("DELETE /api/recurring/[id] error:", error);
    return NextResponse.json(
      { error: "Error al eliminar movimiento fijo" },
      { status: 500 }
    );
  }
}
