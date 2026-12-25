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

    const type = body.type === "income" ? "income" : "expense";
    const amount = Number(body.amount);
    if (!amount || isNaN(amount) || amount <= 0) {
      return NextResponse.json(
        { error: "El monto debe ser mayor a 0" },
        { status: 400 }
      );
    }

    const txStatus = body.status === "pending" ? "pending" : "paid";
    const dueDate = String(body.due_date || "");
    const hasIva = body.has_iva ? 1 : 0;
    const ivaAmount = hasIva
      ? body.iva_amount !== undefined
        ? Math.max(0, Number(body.iva_amount))
        : Math.round(amount - amount / 1.19)
      : 0;

    db.prepare(
      `UPDATE transactions
       SET type = ?, amount = ?, date = ?, category_id = ?, payment_method = ?,
           description = ?, notes = ?, client_id = ?, product_id = ?, quantity = ?,
           status = ?, due_date = ?, has_iva = ?, iva_amount = ?
       WHERE id = ?`
    ).run(
      type,
      amount,
      body.date,
      body.category_id ? Number(body.category_id) : null,
      String(body.payment_method || "Transferencia"),
      String(body.description || ""),
      String(body.notes || ""),
      body.client_id ? Number(body.client_id) : null,
      body.product_id ? Number(body.product_id) : null,
      Math.max(1, Number(body.quantity || 1)),
      txStatus,
      dueDate,
      hasIva,
      ivaAmount,
      Number(id)
    );

    const updated = db
      .prepare(
        `SELECT t.*, c.name as category_name, c.color as category_color,
                cl.name as client_name, p.name as product_name
         FROM transactions t
         LEFT JOIN categories c ON t.category_id = c.id
         LEFT JOIN clients cl ON t.client_id = cl.id
         LEFT JOIN products p ON t.product_id = p.id
         WHERE t.id = ?`
      )
      .get(Number(id));

    return NextResponse.json(updated);
  } catch (error) {
    console.error("PUT /api/transactions/[id] error:", error);
    return NextResponse.json(
      { error: "Error al actualizar movimiento" },
      { status: 500 }
    );
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const tenant = await requireTenant();
    if (!tenant.ok) return tenant.response;
    const { db } = tenant;
    const body = await req.json();
    const txStatus = body.status === "pending" ? "pending" : "paid";

    db.prepare("UPDATE transactions SET status = ? WHERE id = ?").run(
      txStatus,
      Number(id)
    );

    const updated = db
      .prepare(
        `SELECT t.*, c.name as category_name, c.color as category_color,
                cl.name as client_name, p.name as product_name
         FROM transactions t
         LEFT JOIN categories c ON t.category_id = c.id
         LEFT JOIN clients cl ON t.client_id = cl.id
         LEFT JOIN products p ON t.product_id = p.id
         WHERE t.id = ?`
      )
      .get(Number(id));

    return NextResponse.json(updated);
  } catch (error) {
    console.error("PATCH /api/transactions/[id] error:", error);
    return NextResponse.json(
      { error: "Error al actualizar estado" },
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
    db.prepare("DELETE FROM transactions WHERE id = ?").run(Number(id));
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("DELETE /api/transactions/[id] error:", error);
    return NextResponse.json(
      { error: "Error al eliminar movimiento" },
      { status: 500 }
    );
  }
}
