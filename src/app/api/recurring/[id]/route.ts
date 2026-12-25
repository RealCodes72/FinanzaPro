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

    const { data: current } = await tenant.sb
      .from("recurring_items")
      .select("*")
      .eq("id", Number(id))
      .eq("user_id", tenant.userId)
      .maybeSingle();

    if (!current) {
      return NextResponse.json({ error: "No encontrado" }, { status: 404 });
    }

    const { data: updated, error } = await tenant.sb
      .from("recurring_items")
      .update({
        name: body.name !== undefined ? String(body.name).trim() : current.name,
        type:
          body.type !== undefined
            ? body.type === "income"
              ? "income"
              : "expense"
            : current.type,
        amount:
          body.amount !== undefined ? Math.max(0, Number(body.amount)) : current.amount,
        category_id:
          body.category_id !== undefined
            ? body.category_id
              ? Number(body.category_id)
              : null
            : current.category_id,
        payment_method:
          body.payment_method !== undefined
            ? String(body.payment_method)
            : current.payment_method,
        day_of_month:
          body.day_of_month !== undefined
            ? Math.min(31, Math.max(1, Number(body.day_of_month)))
            : current.day_of_month,
        notes: body.notes !== undefined ? String(body.notes) : current.notes,
        active: body.active !== undefined ? (body.active ? 1 : 0) : current.active,
      })
      .eq("id", Number(id))
      .eq("user_id", tenant.userId)
      .select("*")
      .single();

    if (error) throw error;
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
    const tenant = await requireTenant();
    if (!tenant.ok) return tenant.response;

    const { id } = await context.params;
    await tenant.sb
      .from("recurring_items")
      .delete()
      .eq("id", Number(id))
      .eq("user_id", tenant.userId);

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("DELETE /api/recurring/[id] error:", error);
    return NextResponse.json(
      { error: "Error al eliminar movimiento fijo" },
      { status: 500 }
    );
  }
}
