import { NextRequest, NextResponse } from "next/server";
import { requireTenant } from "@/lib/tenant";

export async function GET(req: NextRequest) {
  const supplyId = req.nextUrl.searchParams.get("supply_id");
  try {
    const tenant = await requireTenant();
    if (!tenant.ok) return tenant.response;
    const { db } = tenant;

    if (supplyId) {
      const rows = db
        .prepare(
          `SELECT h.*, s.name as supply_name, s.unit as supply_unit
           FROM supply_history h
           INNER JOIN supplies s ON s.id = h.supply_id
           WHERE h.supply_id = ?
           ORDER BY h.date DESC, h.id DESC`
        )
        .all(Number(supplyId));
      return NextResponse.json(rows);
    }

    const rows = db
      .prepare(
        `SELECT h.*, s.name as supply_name, s.unit as supply_unit
         FROM supply_history h
         INNER JOIN supplies s ON s.id = h.supply_id
         ORDER BY h.date DESC, h.id DESC
         LIMIT 200`
      )
      .all();
    return NextResponse.json(rows);
  } catch (error) {
    console.error("GET /api/supplies/history error:", error);
    return NextResponse.json(
      { error: "Error al cargar historial de insumos" },
      { status: 500 }
    );
  }
}
