import { NextRequest, NextResponse } from "next/server";
import { requireTenant } from "@/lib/tenant";

export async function GET() {
  try {
    const tenant = await requireTenant();
    if (!tenant.ok) return tenant.response;

    const { data, error } = await tenant.sb
      .from("categories")
      .select("*")
      .eq("user_id", tenant.userId)
      .order("type", { ascending: false })
      .order("name", { ascending: true });

    if (error) throw error;
    return NextResponse.json(data || []);
  } catch (error) {
    console.error("GET /api/categories error:", error);
    return NextResponse.json(
      { error: "Error al cargar categorías" },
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
    const type = body.type === "income" ? "income" : "expense";
    const color = String(body.color || "#3b82f6");
    const monthlyBudget = Math.max(0, Number(body.monthly_budget || 0));

    if (!name) {
      return NextResponse.json(
        { error: "El nombre de la categoría es obligatorio" },
        { status: 400 }
      );
    }

    const { data: created, error } = await tenant.sb
      .from("categories")
      .insert({
        user_id: tenant.userId,
        name,
        type,
        color,
        monthly_budget: monthlyBudget,
      })
      .select("*")
      .single();

    if (error) throw error;
    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    console.error("POST /api/categories error:", error);
    return NextResponse.json(
      { error: "Error al crear categoría" },
      { status: 500 }
    );
  }
}
