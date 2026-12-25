import { NextRequest, NextResponse } from "next/server";
import { requireTenant } from "@/lib/tenant";

export async function GET() {
  try {
    const tenant = await requireTenant();
    if (!tenant.ok) return tenant.response;

    const { data, error } = await tenant.sb
      .from("supplies")
      .select("*")
      .eq("user_id", tenant.userId)
      .order("name", { ascending: true });

    if (error) throw error;
    const sorted = (data || []).sort((a, b) => {
      const aLow = Number(a.stock) <= Number(a.min_stock) ? 1 : 0;
      const bLow = Number(b.stock) <= Number(b.min_stock) ? 1 : 0;
      if (aLow !== bLow) return bLow - aLow;
      return String(a.name).localeCompare(String(b.name));
    });

    return NextResponse.json(sorted);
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

    const { data: created, error } = await tenant.sb
      .from("supplies")
      .insert({
        user_id: tenant.userId,
        name,
        unit,
        stock,
        min_stock: minStock,
        unit_cost: unitCost,
        supplier,
        notes,
      })
      .select("*")
      .single();

    if (error || !created) throw error || new Error("No se pudo crear insumo");

    if (stock > 0) {
      await tenant.sb.from("supply_history").insert({
        user_id: tenant.userId,
        supply_id: created.id,
        action: "initial",
        quantity: stock,
        stock_before: 0,
        stock_after: stock,
        unit_cost: unitCost,
        total_cost: stock * unitCost,
        notes: "Stock inicial",
        date: new Date().toISOString().slice(0, 10),
      });
    }

    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    console.error("POST /api/supplies error:", error);
    return NextResponse.json(
      { error: "Error al crear insumo" },
      { status: 500 }
    );
  }
}
