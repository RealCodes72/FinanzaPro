import { NextRequest, NextResponse } from "next/server";
import { requireTenant } from "@/lib/tenant";

export async function GET() {
  try {
    const tenant = await requireTenant();
    if (!tenant.ok) return tenant.response;
    const { db } = tenant;
    const rows = db
      .prepare(
        `SELECT r.*, c.name as category_name
         FROM recurring_items r
         LEFT JOIN categories c ON c.id = r.category_id
         ORDER BY r.active DESC, r.type ASC, r.day_of_month ASC, r.name ASC`
      )
      .all();
    return NextResponse.json(rows);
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
    const { db } = tenant;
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

    const type = body.type === "income" ? "income" : "expense";
    const dayOfMonth = Math.min(31, Math.max(1, Number(body.day_of_month || 1)));
    const res = db
      .prepare(
        `INSERT INTO recurring_items
          (name, type, amount, category_id, payment_method, day_of_month, notes, active)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1)`
      )
      .run(
        name,
        type,
        amount,
        body.category_id ? Number(body.category_id) : null,
        String(body.payment_method || "Transferencia"),
        dayOfMonth,
        String(body.notes || "")
      );

    const created = db
      .prepare(
        `SELECT r.*, c.name as category_name
         FROM recurring_items r
         LEFT JOIN categories c ON c.id = r.category_id
         WHERE r.id = ?`
      )
      .get(Number(res.lastInsertRowid));

    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    console.error("POST /api/recurring error:", error);
    return NextResponse.json(
      { error: "Error al crear movimiento fijo" },
      { status: 500 }
    );
  }
}
