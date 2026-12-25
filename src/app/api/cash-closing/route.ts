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

    const [{ data: txRows }, { data: existing }, { data: history }] =
      await Promise.all([
        tenant.sb
          .from("transactions")
          .select("type, amount, payment_method")
          .eq("user_id", tenant.userId)
          .eq("date", date)
          .eq("status", "paid"),
        tenant.sb
          .from("cash_closings")
          .select("*")
          .eq("user_id", tenant.userId)
          .eq("date", date)
          .maybeSingle(),
        tenant.sb
          .from("cash_closings")
          .select("*")
          .eq("user_id", tenant.userId)
          .order("date", { ascending: false })
          .limit(30),
      ]);

    let cashIncome = 0;
    let cashExpense = 0;
    let bankIncome = 0;
    let bankExpense = 0;

    for (const t of txRows || []) {
      const isCash = String(t.payment_method || "")
        .toLowerCase()
        .includes("efectivo");
      const amt = Number(t.amount || 0);
      if (isCash) {
        if (t.type === "income") cashIncome += amt;
        else cashExpense += amt;
      } else {
        if (t.type === "income") bankIncome += amt;
        else bankExpense += amt;
      }
    }

    return NextResponse.json({
      date,
      summary: {
        cashIncome,
        cashExpense,
        expectedCash: cashIncome - cashExpense,
        bankIncome,
        bankExpense,
        expectedBank: bankIncome - bankExpense,
        txCount: (txRows || []).length,
      },
      existing: existing ?? null,
      history: history || [],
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

    const { data: saved, error } = await tenant.sb
      .from("cash_closings")
      .upsert(
        {
          user_id: tenant.userId,
          date,
          expected_cash: expectedCash,
          actual_cash: actualCash,
          expected_bank: expectedBank,
          actual_bank: actualBank,
          difference,
          notes,
        },
        { onConflict: "user_id,date" }
      )
      .select("*")
      .single();

    if (error) throw error;
    return NextResponse.json(saved);
  } catch (error) {
    console.error("POST /api/cash-closing error:", error);
    return NextResponse.json(
      { error: "Error al guardar cierre de caja" },
      { status: 500 }
    );
  }
}
