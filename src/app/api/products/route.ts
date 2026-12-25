import { NextRequest, NextResponse } from "next/server";
import { requireTenant } from "@/lib/tenant";

export async function GET() {
  try {
    const tenant = await requireTenant();
    if (!tenant.ok) return tenant.response;

    const [{ data: products }, { data: txs }, { data: recipes }, { data: supplies }] =
      await Promise.all([
        tenant.sb
          .from("products")
          .select("*")
          .eq("user_id", tenant.userId)
          .order("active", { ascending: false })
          .order("name", { ascending: true }),
        tenant.sb
          .from("transactions")
          .select("product_id, quantity, amount")
          .eq("user_id", tenant.userId)
          .eq("type", "income")
          .not("product_id", "is", null),
        tenant.sb
          .from("product_supplies")
          .select("product_id, supply_id, quantity")
          .eq("user_id", tenant.userId),
        tenant.sb
          .from("supplies")
          .select("id, unit_cost")
          .eq("user_id", tenant.userId),
      ]);

    const txMap = new Map<number, { units_sold: number; total_revenue: number }>();
    for (const t of txs || []) {
      const pid = Number(t.product_id);
      const cur = txMap.get(pid) || { units_sold: 0, total_revenue: 0 };
      cur.units_sold += Number(t.quantity || 0);
      cur.total_revenue += Number(t.amount || 0);
      txMap.set(pid, cur);
    }

    const supCostMap = new Map<number, number>(
      (supplies || []).map((s) => [Number(s.id), Number(s.unit_cost || 0)])
    );

    const recipeMap = new Map<number, { recipe_cost: number; recipe_count: number }>();
    for (const r of recipes || []) {
      const pid = Number(r.product_id);
      const cur = recipeMap.get(pid) || { recipe_cost: 0, recipe_count: 0 };
      cur.recipe_count += 1;
      cur.recipe_cost += Number(r.quantity || 0) * (supCostMap.get(Number(r.supply_id)) || 0);
      recipeMap.set(pid, cur);
    }

    const result = (products || []).map((p) => {
      const pid = Number(p.id);
      const tx = txMap.get(pid) || { units_sold: 0, total_revenue: 0 };
      const rc = recipeMap.get(pid) || { recipe_cost: 0, recipe_count: 0 };
      return { ...p, ...tx, ...rc };
    });

    return NextResponse.json(result);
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

    const body = await req.json();
    const name = String(body.name || "").trim();
    if (!name) {
      return NextResponse.json(
        { error: "El nombre es obligatorio" },
        { status: 400 }
      );
    }

    const { data: created, error } = await tenant.sb
      .from("products")
      .insert({
        user_id: tenant.userId,
        name,
        type: body.type === "service" ? "service" : "product",
        price: Math.max(0, Number(body.price || 0)),
        cost: Math.max(0, Number(body.cost || 0)),
        sku: String(body.sku || ""),
      })
      .select("*")
      .single();

    if (error) throw error;
    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    console.error("POST /api/products error:", error);
    return NextResponse.json(
      { error: "Error al crear producto/servicio" },
      { status: 500 }
    );
  }
}
