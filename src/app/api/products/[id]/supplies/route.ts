import { NextRequest, NextResponse } from "next/server";
import { requireTenant } from "@/lib/tenant";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const tenant = await requireTenant();
    if (!tenant.ok) return tenant.response;
    const { db } = tenant;
    const rows = db
      .prepare(
        `SELECT ps.*, s.name as supply_name, s.unit as supply_unit,
                s.unit_cost as supply_unit_cost, s.stock as supply_stock
         FROM product_supplies ps
         INNER JOIN supplies s ON s.id = ps.supply_id
         WHERE ps.product_id = ?
         ORDER BY s.name ASC`
      )
      .all(Number(id));
    return NextResponse.json(rows);
  } catch (error) {
    console.error("GET /api/products/[id]/supplies error:", error);
    return NextResponse.json(
      { error: "Error al cargar receta de insumos" },
      { status: 500 }
    );
  }
}

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const productId = Number(id);
    const tenant = await requireTenant();
    if (!tenant.ok) return tenant.response;
    const { db } = tenant;
    const body = await req.json();
    const items: { supply_id: number; quantity: number }[] = Array.isArray(
      body.items
    )
      ? body.items
      : [];

    db.prepare("DELETE FROM product_supplies WHERE product_id = ?").run(
      productId
    );

    const insert = db.prepare(
      "INSERT INTO product_supplies (product_id, supply_id, quantity) VALUES (?, ?, ?)"
    );
    for (const item of items) {
      const supplyId = Number(item.supply_id);
      const qty = Number(item.quantity);
      if (supplyId > 0 && qty > 0) {
        insert.run(productId, supplyId, qty);
      }
    }

    // Optionally sync product cost with recipe cost
    if (body.sync_cost) {
      const costRow = db
        .prepare(
          `SELECT COALESCE(SUM(ps.quantity * s.unit_cost), 0) as total
           FROM product_supplies ps
           INNER JOIN supplies s ON s.id = ps.supply_id
           WHERE ps.product_id = ?`
        )
        .get(productId) as { total: number };
      db.prepare("UPDATE products SET cost = ? WHERE id = ?").run(
        Math.round(Number(costRow.total || 0)),
        productId
      );
    }

    const rows = db
      .prepare(
        `SELECT ps.*, s.name as supply_name, s.unit as supply_unit,
                s.unit_cost as supply_unit_cost, s.stock as supply_stock
         FROM product_supplies ps
         INNER JOIN supplies s ON s.id = ps.supply_id
         WHERE ps.product_id = ?
         ORDER BY s.name ASC`
      )
      .all(productId);

    return NextResponse.json(rows);
  } catch (error) {
    console.error("PUT /api/products/[id]/supplies error:", error);
    return NextResponse.json(
      { error: "Error al guardar receta de insumos" },
      { status: 500 }
    );
  }
}
