import { NextRequest, NextResponse } from "next/server";
import { requireTenant } from "@/lib/tenant";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const tenant = await requireTenant();
    if (!tenant.ok) return tenant.response;

    const { id } = await context.params;
    const [{ data: rows }, { data: supplies }] = await Promise.all([
      tenant.sb
        .from("product_supplies")
        .select("*")
        .eq("product_id", Number(id))
        .eq("user_id", tenant.userId),
      tenant.sb
        .from("supplies")
        .select("id, name, unit, unit_cost, stock")
        .eq("user_id", tenant.userId),
    ]);

    const supMap = new Map((supplies || []).map((s) => [Number(s.id), s]));
    const enriched = (rows || []).map((r) => {
      const s = supMap.get(Number(r.supply_id));
      return {
        ...r,
        supply_name: s?.name || "",
        supply_unit: s?.unit || "",
        supply_unit_cost: Number(s?.unit_cost || 0),
        supply_stock: Number(s?.stock || 0),
      };
    });

    return NextResponse.json(enriched);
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
    const tenant = await requireTenant();
    if (!tenant.ok) return tenant.response;

    const { id } = await context.params;
    const productId = Number(id);
    const body = await req.json();
    const items: { supply_id: number; quantity: number }[] = Array.isArray(
      body.items
    )
      ? body.items
      : [];

    await tenant.sb
      .from("product_supplies")
      .delete()
      .eq("product_id", productId)
      .eq("user_id", tenant.userId);

    const validItems = items
      .map((item) => ({
        user_id: tenant.userId,
        product_id: productId,
        supply_id: Number(item.supply_id),
        quantity: Number(item.quantity),
      }))
      .filter((i) => i.supply_id > 0 && i.quantity > 0);

    if (validItems.length > 0) {
      await tenant.sb.from("product_supplies").insert(validItems);
    }

    if (body.sync_cost) {
      const { data: supplies } = await tenant.sb
        .from("supplies")
        .select("id, unit_cost")
        .eq("user_id", tenant.userId);
      const supMap = new Map(
        (supplies || []).map((s) => [Number(s.id), Number(s.unit_cost || 0)])
      );
      const totalCost = validItems.reduce(
        (acc, item) => acc + item.quantity * (supMap.get(item.supply_id) || 0),
        0
      );
      await tenant.sb
        .from("products")
        .update({ cost: Math.round(totalCost) })
        .eq("id", productId)
        .eq("user_id", tenant.userId);
    }

    return GET(req, context);
  } catch (error) {
    console.error("PUT /api/products/[id]/supplies error:", error);
    return NextResponse.json(
      { error: "Error al guardar receta de insumos" },
      { status: 500 }
    );
  }
}
