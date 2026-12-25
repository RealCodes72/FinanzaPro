import { NextRequest, NextResponse } from "next/server";
import { requireTenant } from "@/lib/tenant";

export async function GET() {
  try {
    const tenant = await requireTenant();
    if (!tenant.ok) return tenant.response;
    const { db } = tenant;
    const rows = db
      .prepare("SELECT * FROM supplies ORDER BY (stock <= min_stock) DESC, name ASC")
      .all();
    return NextResponse.json(rows);
  } catch (error) {
    console.error("GET /api/supplies error:", error);
    return NextResponse.json(
      { error: "Error al cargar insumos" },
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
        { error: "El nombre del insumo es obligatorio" },
        { status: 400 }
      );
    }

    const unit = String(body.unit || "unidad").trim() || "unidad";
    const stock = Math.max(0, Number(body.stock || 0));
    const minStock = Math.max(0, Number(body.min_stock || 0));
    const unitCost = Math.max(0, Number(body.unit_cost || 0));
    const supplier = String(body.supplier || "").trim();
    const notes = String(body.notes || "").trim();

    const res = db
      .prepare(
        `INSERT INTO supplies (name, unit, stock, min_stock, unit_cost, supplier, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(name, unit, stock, minStock, unitCost, supplier, notes);

    const supplyId = Number(res.lastInsertRowid);

    if (stock > 0) {
      db.prepare(
        `INSERT INTO supply_history
          (supply_id, action, quantity, stock_before, stock_after, unit_cost, total_cost, notes, date)
         VALUES (?, 'initial', ?, 0, ?, ?, ?, ?, ?)`
      ).run(
        supplyId,
        stock,
        stock,
        unitCost,
        stock * unitCost,
        "Stock inicial",
        new Date().toISOString().slice(0, 10)
      );
    }

    const created = db
      .prepare("SELECT * FROM supplies WHERE id = ?")
      .get(supplyId);
    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    console.error("POST /api/supplies error:", error);
    return NextResponse.json(
      { error: "Error al crear insumo" },
      { status: 500 }
    );
  }
}
