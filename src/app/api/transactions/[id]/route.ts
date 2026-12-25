import { NextRequest, NextResponse } from "next/server";
import { requireTenant } from "@/lib/tenant";

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const tenant = await requireTenant();
    if (!tenant.ok) return tenant.response;

    const { id } = await context.params;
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

    const { data: updated, error } = await tenant.sb
      .from("transactions")
      .update({
        type,
        amount,
        date: body.date,
        category_id: body.category_id ? Number(body.category_id) : null,
        payment_method: String(body.payment_method || "Transferencia"),
        description: String(body.description || ""),
        notes: String(body.notes || ""),
        client_id: body.client_id ? Number(body.client_id) : null,
        product_id: body.product_id ? Number(body.product_id) : null,
        quantity: Math.max(1, Number(body.quantity || 1)),
        status: txStatus,
        due_date: dueDate,
        has_iva: hasIva,
        iva_amount: ivaAmount,
      })
      .eq("id", Number(id))
      .eq("user_id", tenant.userId)
      .select("*")
      .single();

    if (error) throw error;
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
    const tenant = await requireTenant();
    if (!tenant.ok) return tenant.response;

    const { id } = await context.params;
    const body = await req.json();
    const txStatus = body.status === "pending" ? "pending" : "paid";

    const { data: updated, error } = await tenant.sb
      .from("transactions")
      .update({ status: txStatus })
      .eq("id", Number(id))
      .eq("user_id", tenant.userId)
      .select("*")
      .single();

    if (error) throw error;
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
    const tenant = await requireTenant();
    if (!tenant.ok) return tenant.response;

    const { id } = await context.params;
    await tenant.sb
      .from("transactions")
      .delete()
      .eq("id", Number(id))
      .eq("user_id", tenant.userId);

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("DELETE /api/transactions/[id] error:", error);
    return NextResponse.json(
      { error: "Error al eliminar movimiento" },
      { status: 500 }
    );
  }
}
