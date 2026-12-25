import { NextRequest, NextResponse } from "next/server";
import { requireTenant } from "@/lib/tenant";

export async function GET() {
  try {
    const tenant = await requireTenant();
    if (!tenant.ok) return tenant.response;
    const { db } = tenant;
    const rows = db
      .prepare("SELECT * FROM payment_methods ORDER BY id ASC")
      .all();
    return NextResponse.json(rows);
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
    const { db } = tenant;
    const body = await req.json();
    const name = String(body.name || "").trim();
    if (!name) {
      return NextResponse.json(
        { error: "El nombre del método de pago es obligatorio" },
        { status: 400 }
      );
    }

    const existing = db
      .prepare("SELECT * FROM payment_methods WHERE LOWER(name) = LOWER(?)")
      .get(name);
    if (existing) {
      return NextResponse.json(existing);
    }

    const res = db
      .prepare("INSERT INTO payment_methods (name) VALUES (?)")
      .run(name);
    const created = db
      .prepare("SELECT * FROM payment_methods WHERE id = ?")
      .get(Number(res.lastInsertRowid));
    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    console.error("POST /api/payment-methods error:", error);
    return NextResponse.json(
      { error: "Error al crear método de pago" },
      { status: 500 }
    );
  }
}
