import { NextRequest, NextResponse } from "next/server";
import { requireTenant } from "@/lib/tenant";

export async function GET() {
  try {
    const tenant = await requireTenant();
    if (!tenant.ok) return tenant.response;

    const [{ data: rows }, { data: cats }] = await Promise.all([
      tenant.sb
        .from("recurring_items")
        .select("*")
        .eq("user_id", tenant.userId)
        .order("active", { ascending: false })
        .order("type", { ascending: true })
        .order("day_of_month", { ascending: true })
        .order("name", { ascending: true }),
      tenant.sb
        .from("categories")
        .select("id, name")
        .eq("user_id", tenant.userId),
    ]);

    const catMap = new Map((cats || []).map((c) => [Number(c.id), c.name]));
    const enriched = (rows || []).map((r) => ({
      ...r,
      category_name: r.category_id ? catMap.get(Number(r.category_id)) ?? null : null,
    }));

    return NextResponse.json(enriched);
  } catch (error) {
    console.error("GET /api/recurring error:", error);
    return NextResponse.json(
      { error: "Error al cargar movimientos fijos" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const tenant = await requireTenant();
    if (!tenant.ok) return tenant.response;

    const body = await req.json();
    const name = String(body.name || "").trim();
    const amount = Number(body.amount);
    if (!name) {
      return NextResponse.json(
        { error: "El nombre es obligatorio" },
        { status: 400 }
      );
    }
    if (!amount || isNaN(amount) || amount <= 0) {
      return NextResponse.json(
        { error: "El monto debe ser mayor a 0" },
        { status: 400 }
      );
    }

    const { data: created, error } = await tenant.sb
      .from("recurring_items")
      .insert({
        user_id: tenant.userId,
        name,
        type: body.type === "income" ? "income" : "expense",
        amount,
        category_id: body.category_id ? Number(body.category_id) : null,
        payment_method: String(body.payment_method || "Transferencia"),
        day_of_month: Math.min(31, Math.max(1, Number(body.day_of_month || 1))),
        notes: String(body.notes || ""),
        active: 1,
      })
      .select("*")
      .single();

    if (error) throw error;
    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    console.error("POST /api/recurring error:", error);
    return NextResponse.json(
      { error: "Error al crear movimiento fijo" },
      { status: 500 }
    );
  }
}
