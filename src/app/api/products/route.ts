import { NextRequest, NextResponse } from "next/server";
import { requireTenant } from "@/lib/tenant";

export async function GET() {
  try {
    const tenant = await requireTenant();
    if (!tenant.ok) return tenant.response;
    const { db } = tenant;
    const rows = db
      .prepare(
        `SELECT p.*,
          COALESCE(tx.units_sold, 0) as units_sold,
          COALESCE(tx.total_revenue, 0) as total_revenue,
          COALESCE(rc.recipe_cost, 0) as recipe_cost,
          COALESCE(rc.recipe_count, 0) as recipe_count
         FROM products p
         LEFT JOIN (
           SELECT product_id,
             SUM(CASE WHEN type = 'income' THEN quantity ELSE 0 END) as units_sold,
             SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END) as total_revenue
           FROM transactions
           WHERE product_id IS NOT NULL
           GROUP BY product_id
         ) tx ON tx.product_id = p.id
         LEFT JOIN (
           SELECT ps.product_id,
             COUNT(*) as recipe_count,
             SUM(ps.quantity * s.unit_cost) as recipe_cost
           FROM product_supplies ps
           INNER JOIN supplies s ON s.id = ps.supply_id
           GROUP BY ps.product_id
         ) rc ON rc.product_id = p.id
         ORDER BY p.active DESC, p.name ASC`
      )
      .all();
    return NextResponse.json(rows);
  } catch (error) {
    console.error("GET /api/products error:", error);
    return NextResponse.json(
      { error: "Error al cargar productos y servicios" },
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
        { error: "El nombre es obligatorio" },
        { status: 400 }
      );
    }

    const type = body.type === "service" ? "service" : "product";
    const price = Math.max(0, Number(body.price || 0));
    const cost = Math.max(0, Number(body.cost || 0));
    const sku = String(body.sku || "");

    const res = db
      .prepare(
        "INSERT INTO products (name, type, price, cost, sku) VALUES (?, ?, ?, ?, ?)"
      )
      .run(name, type, price, cost, sku);

    const created = db
      .prepare("SELECT * FROM products WHERE id = ?")
      .get(Number(res.lastInsertRowid));
    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    console.error("POST /api/products error:", error);
    return NextResponse.json(
      { error: "Error al crear producto/servicio" },
      { status: 500 }
    );
  }
}
