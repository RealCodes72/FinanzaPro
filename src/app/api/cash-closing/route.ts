import { NextRequest, NextResponse } from "next/server";
import { requireTenant } from "@/lib/tenant";

export async function GET(req: NextRequest) {
  const dateParam = req.nextUrl.searchParams.get("date");
  const date =
    dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam)
      ? dateParam
      : new Date().toISOString().slice(0, 10);

  try {
    const tenant = await requireTenant();
    if (!tenant.ok) return tenant.response;
    const { db } = tenant;

    // Calculate expected cash & bank from PAID transactions on this date
    const txRows = db
      .prepare(
        `SELECT type, amount, payment_method
         FROM transactions
         WHERE date = ? AND status = 'paid'`
      )
      .all(date) as {
      type: "income" | "expense";
      amount: number;
      payment_method: string;
    }[];

    let cashIncome = 0;
    let cashExpense = 0;
    let bankIncome = 0;
    let bankExpense = 0;

    for (const t of txRows) {
      const isCash = t.payment_method.toLowerCase().includes("efectivo");
      const amt = Number(t.amount || 0);
      if (isCash) {
        if (t.type === "income") cashIncome += amt;
        else cashExpense += amt;
      } else {
        if (t.type === "income") bankIncome += amt;
        else bankExpense += amt;
      }
    }

    const expectedCash = cashIncome - cashExpense;
    const expectedBank = bankIncome - bankExpense;

    const existing =
      db.prepare("SELECT * FROM cash_closings WHERE date = ?").get(date) ?? null;

    const history = db
      .prepare("SELECT * FROM cash_closings ORDER BY date DESC LIMIT 30")
      .all();

    return NextResponse.json({
      date,
      summary: {
        cashIncome,
        cashExpense,
        expectedCash,
        bankIncome,
        bankExpense,
        expectedBank,
        txCount: txRows.length,
      },
      existing,
      history,
    });
  } catch (error) {
    console.error("GET /api/cash-closing error:", error);
    return NextResponse.json(
      { error: "Error al calcular cierre de caja" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const tenant = await requireTenant();
    if (!tenant.ok) return tenant.response;
    const { db } = tenant;
    const body = await req.json();
    const date = String(body.date || "").trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return NextResponse.json(
        { error: "Fecha inválida (YYYY-MM-DD)" },
        { status: 400 }
      );
    }

    const expectedCash = Number(body.expected_cash || 0);
    const actualCash = Number(body.actual_cash || 0);
    const expectedBank = Number(body.expected_bank || 0);
    const actualBank = Number(body.actual_bank || 0);
    const difference = actualCash + actualBank - (expectedCash + expectedBank);
    const notes = String(body.notes || "").trim();

    db.prepare(
      `INSERT INTO cash_closings
        (date, expected_cash, actual_cash, expected_bank, actual_bank, difference, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(date) DO UPDATE SET
         expected_cash = excluded.expected_cash,
         actual_cash = excluded.actual_cash,
         expected_bank = excluded.expected_bank,
         actual_bank = excluded.actual_bank,
         difference = excluded.difference,
         notes = excluded.notes`
    ).run(
      date,
      expectedCash,
      actualCash,
      expectedBank,
      actualBank,
      difference,
      notes
    );

    const saved = db
      .prepare("SELECT * FROM cash_closings WHERE date = ?")
      .get(date);
    return NextResponse.json(saved);
  } catch (error) {
    console.error("POST /api/cash-closing error:", error);
    return NextResponse.json(
      { error: "Error al guardar cierre de caja" },
      { status: 500 }
    );
  }
}
