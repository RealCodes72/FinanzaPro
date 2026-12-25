import { NextRequest, NextResponse } from "next/server";
import { requireTenant } from "@/lib/tenant";

export async function GET() {
  try {
    const tenant = await requireTenant();
    if (!tenant.ok) return tenant.response;

    const { data, error } = await tenant.sb
      .from("payment_methods")
      .select("id, name")
      .eq("user_id", tenant.userId)
      .order("id", { ascending: true });

    if (error) throw error;
    return NextResponse.json(data || []);
  } catch (error) {
    console.error("GET /api/payment-methods error:", error);
    return NextResponse.json(
      { error: "Error al cargar métodos de pago" },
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
    if (!name) {
      return NextResponse.json(
        { error: "El nombre del método de pago es obligatorio" },
        { status: 400 }
      );
    }

    const { data: existing } = await tenant.sb
      .from("payment_methods")
      .select("id, name")
      .eq("user_id", tenant.userId)
      .ilike("name", name)
      .maybeSingle();

    if (existing) {
      return NextResponse.json(existing);
    }

    const { data: created, error } = await tenant.sb
      .from("payment_methods")
      .insert({ user_id: tenant.userId, name })
      .select("id, name")
      .single();

    if (error) throw error;
    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    console.error("POST /api/payment-methods error:", error);
    return NextResponse.json(
      { error: "Error al crear método de pago" },
      { status: 500 }
    );
  }
}
