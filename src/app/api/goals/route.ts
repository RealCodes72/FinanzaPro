import { NextRequest, NextResponse } from "next/server";
import { requireTenant } from "@/lib/tenant";

export async function GET(req: NextRequest) {
  const month = req.nextUrl.searchParams.get("month");
  try {
    const tenant = await requireTenant();
    if (!tenant.ok) return tenant.response;
    const { db } = tenant;

    if (month) {
      const row = db
        .prepare("SELECT * FROM goals WHERE month = ?")
        .get(month);
      return NextResponse.json(row ?? null);
    }

    const rows = db.prepare("SELECT * FROM goals ORDER BY month DESC").all();
    return NextResponse.json(rows);
  } catch (error) {
    console.error("GET /api/goals error:", error);
    return NextResponse.json(
      { error: "Error al cargar metas" },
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
    const month = String(body.month || "").trim();
    if (!/^\d{4}-\d{2}$/.test(month)) {
      return NextResponse.json(
        { error: "Formato de mes inválido (YYYY-MM)" },
        { status: 400 }
      );
    }

    const existing = db
      .prepare("SELECT * FROM goals WHERE month = ?")
      .get(month) as
      | {
          initial_budget: number;
          income_target: number;
          expense_limit: number;
          savings_target: number;
          notes: string;
        }
      | undefined;

    const initialBudget =
      body.initial_budget !== undefined
        ? Math.max(0, Number(body.initial_budget || 0))
        : Number(existing?.initial_budget || 0);
    const incomeTarget =
      body.income_target !== undefined
        ? Math.max(0, Number(body.income_target || 0))
        : Number(existing?.income_target || 0);
    const expenseLimit =
      body.expense_limit !== undefined
        ? Math.max(0, Number(body.expense_limit || 0))
        : Number(existing?.expense_limit || 0);
    const savingsTarget =
      body.savings_target !== undefined
        ? Math.max(0, Number(body.savings_target || 0))
        : Number(existing?.savings_target || 0);
    const notes =
      body.notes !== undefined
        ? String(body.notes || "")
        : String(existing?.notes || "");

    db.prepare(
      `INSERT INTO goals (month, initial_budget, income_target, expense_limit, savings_target, notes)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(month) DO UPDATE SET
         initial_budget = excluded.initial_budget,
         income_target = excluded.income_target,
         expense_limit = excluded.expense_limit,
         savings_target = excluded.savings_target,
         notes = excluded.notes`
    ).run(month, initialBudget, incomeTarget, expenseLimit, savingsTarget, notes);

    const saved = db.prepare("SELECT * FROM goals WHERE month = ?").get(month);
    return NextResponse.json(saved);
  } catch (error) {
    console.error("POST /api/goals error:", error);
    return NextResponse.json(
      { error: "Error al guardar presupuesto y meta mensual" },
      { status: 500 }
    );
  }
}
