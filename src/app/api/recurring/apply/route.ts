import { NextRequest, NextResponse } from "next/server";
import { requireTenant } from "@/lib/tenant";

export async function POST(req: NextRequest) {
  try {
    const tenant = await requireTenant();
    if (!tenant.ok) return tenant.response;
    const { db } = tenant;
    const body = await req.json();
    const month = String(body.month || "").trim(); // YYYY-MM
    const status = body.status === "pending" ? "pending" : "paid";

    if (!/^\d{4}-\d{2}$/.test(month)) {
      return NextResponse.json(
        { error: "Mes inválido (YYYY-MM)" },
        { status: 400 }
      );
    }

    const [y, m] = month.split("-").map(Number);
    const lastDay = new Date(y, m, 0).getDate();

    const items = db
      .prepare(
        `SELECT * FROM recurring_items
         WHERE active = 1 AND last_applied_month != ?`
      )
      .all(month) as {
      id: number;
      name: string;
      type: "income" | "expense";
      amount: number;
      category_id: number | null;
      payment_method: string;
      day_of_month: number;
      notes: string;
    }[];

    const insertTx = db.prepare(
      `INSERT INTO transactions
        (type, amount, date, category_id, payment_method, description, notes, status, due_date, quantity)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`
    );
    const markApplied = db.prepare(
      "UPDATE recurring_items SET last_applied_month = ? WHERE id = ?"
    );

    let appliedCount = 0;
    for (const item of items) {
      const day = Math.min(lastDay, Math.max(1, Number(item.day_of_month || 1)));
      const date = `${month}-${String(day).padStart(2, "0")}`;
      insertTx.run(
        item.type,
        item.amount,
        date,
        item.category_id,
        item.payment_method || "Transferencia",
        item.name,
        item.notes ? `[Fijo] ${item.notes}` : "[Movimiento fijo mensual]",
        status,
        status === "pending" ? date : ""
      );
      markApplied.run(month, item.id);
      appliedCount++;
    }

    return NextResponse.json({ applied: appliedCount, month });
  } catch (error) {
    console.error("POST /api/recurring/apply error:", error);
    return NextResponse.json(
      { error: "Error al aplicar movimientos fijos" },
      { status: 500 }
    );
  }
}
