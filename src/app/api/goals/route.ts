import { NextRequest, NextResponse } from "next/server";
import { requireTenant } from "@/lib/tenant";

export async function GET(req: NextRequest) {
  const month = req.nextUrl.searchParams.get("month");
  try {
    const tenant = await requireTenant();
    if (!tenant.ok) return tenant.response;

    if (month) {
      const { data } = await tenant.sb
        .from("goals")
        .select("*")
        .eq("user_id", tenant.userId)
        .eq("month", month)
        .maybeSingle();
      return NextResponse.json(data ?? null);
    }

    const { data } = await tenant.sb
      .from("goals")
      .select("*")
      .eq("user_id", tenant.userId)
      .order("month", { ascending: false });
    return NextResponse.json(data || []);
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

    const body = await req.json();
    const month = String(body.month || "").trim();
    if (!/^\d{4}-\d{2}$/.test(month)) {
      return NextResponse.json(
        { error: "Formato de mes inválido (YYYY-MM)" },
        { status: 400 }
      );
    }

    const { data: existing } = await tenant.sb
      .from("goals")
      .select("*")
      .eq("user_id", tenant.userId)
      .eq("month", month)
      .maybeSingle();

    const payload = {
      user_id: tenant.userId,
      month,
      initial_budget:
        body.initial_budget !== undefined
          ? Math.max(0, Number(body.initial_budget || 0))
          : Number(existing?.initial_budget || 0),
      income_target:
        body.income_target !== undefined
          ? Math.max(0, Number(body.income_target || 0))
          : Number(existing?.income_target || 0),
      expense_limit:
        body.expense_limit !== undefined
          ? Math.max(0, Number(body.expense_limit || 0))
          : Number(existing?.expense_limit || 0),
      savings_target:
        body.savings_target !== undefined
          ? Math.max(0, Number(body.savings_target || 0))
          : Number(existing?.savings_target || 0),
      notes:
        body.notes !== undefined
          ? String(body.notes || "")
          : String(existing?.notes || ""),
    };

    const { data: saved, error } = await tenant.sb
      .from("goals")
      .upsert(payload, { onConflict: "user_id,month" })
      .select("*")
      .single();

    if (error) throw error;
    return NextResponse.json(saved);
  } catch (error) {
    console.error("POST /api/goals error:", error);
    return NextResponse.json(
      { error: "Error al guardar presupuesto y meta mensual" },
      { status: 500 }
    );
  }
}
