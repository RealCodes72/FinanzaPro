import { NextRequest, NextResponse } from "next/server";
import { requireTenant } from "@/lib/tenant";

export async function POST(req: NextRequest) {
  try {
    const tenant = await requireTenant();
    if (!tenant.ok) return tenant.response;

    const body = await req.json();
    const month = String(body.month || "").trim();
    const status = body.status === "pending" ? "pending" : "paid";

    if (!/^\d{4}-\d{2}$/.test(month)) {
      return NextResponse.json(
        { error: "Mes inválido (YYYY-MM)" },
        { status: 400 }
      );
    }

    const [y, m] = month.split("-").map(Number);
    const lastDay = new Date(y, m, 0).getDate();

    const { data: items } = await tenant.sb
      .from("recurring_items")
      .select("*")
      .eq("user_id", tenant.userId)
      .eq("active", 1)
      .neq("last_applied_month", month);

    const toApply = items || [];
    if (toApply.length === 0) {
      return NextResponse.json({ applied: 0, month });
    }

    const txRows = toApply.map((item) => {
      const day = Math.min(lastDay, Math.max(1, Number(item.day_of_month || 1)));
      const date = `${month}-${String(day).padStart(2, "0")}`;
      return {
        user_id: tenant.userId,
        type: item.type,
        amount: Number(item.amount),
        date,
        category_id: item.category_id,
        payment_method: item.payment_method || "Transferencia",
        description: item.name,
        notes: item.notes ? `[Fijo] ${item.notes}` : "[Movimiento fijo mensual]",
        status,
        due_date: status === "pending" ? date : "",
        quantity: 1,
      };
    });

    await tenant.sb.from("transactions").insert(txRows);

    const ids = toApply.map((i) => i.id);
    await tenant.sb
      .from("recurring_items")
      .update({ last_applied_month: month })
      .in("id", ids)
      .eq("user_id", tenant.userId);

    return NextResponse.json({ applied: toApply.length, month });
  } catch (error) {
    console.error("POST /api/recurring/apply error:", error);
    return NextResponse.json(
      { error: "Error al aplicar movimientos fijos" },
      { status: 500 }
    );
  }
}
