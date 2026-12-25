import { NextRequest, NextResponse } from "next/server";
import { requireTenant } from "@/lib/tenant";

export async function GET() {
  try {
    const tenant = await requireTenant();
    if (!tenant.ok) return tenant.response;
    const { db } = tenant;
    const rows = db
      .prepare(
        `SELECT cl.*,
          COALESCE(SUM(CASE WHEN t.type = 'income' THEN t.amount ELSE 0 END), 0) as total_billed,
          COUNT(t.id) as tx_count
         FROM clients cl
         LEFT JOIN transactions t ON t.client_id = cl.id
         GROUP BY cl.id
         ORDER BY cl.name ASC`
      )
      .all();
    return NextResponse.json(rows);
  } catch (error) {
    console.error("GET /api/clients error:", error);
    return NextResponse.json(
      { error: "Error al cargar clientes" },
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
        { error: "El nombre del cliente es obligatorio" },
        { status: 400 }
      );
    }

    const res = db
      .prepare(
        "INSERT INTO clients (name, email, phone, notes) VALUES (?, ?, ?, ?)"
      )
      .run(
        name,
        String(body.email || ""),
        String(body.phone || ""),
        String(body.notes || "")
      );

    const created = db
      .prepare("SELECT * FROM clients WHERE id = ?")
      .get(Number(res.lastInsertRowid));
    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    console.error("POST /api/clients error:", error);
    return NextResponse.json(
      { error: "Error al crear cliente" },
      { status: 500 }
    );
  }
}
