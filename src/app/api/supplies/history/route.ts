import { NextRequest, NextResponse } from "next/server";
import { requireTenant } from "@/lib/tenant";

export async function GET(req: NextRequest) {
  const supplyId = req.nextUrl.searchParams.get("supply_id");
  try {
    const tenant = await requireTenant();
    if (!tenant.ok) return tenant.response;

    let query = tenant.sb
      .from("supply_history")
      .select("*")
      .eq("user_id", tenant.userId)
      .order("date", { ascending: false })
      .order("id", { ascending: false })
      .limit(200);

    if (supplyId) {
      query = query.eq("supply_id", Number(supplyId));
    }

    const [{ data: rows }, { data: supplies }] = await Promise.all([
      query,
      tenant.sb
        .from("supplies")
        .select("id, name, unit")
        .eq("user_id", tenant.userId),
    ]);

    const supMap = new Map((supplies || []).map((s) => [Number(s.id), s]));
    const enriched = (rows || []).map((r) => {
      const s = supMap.get(Number(r.supply_id));
      return {
        ...r,
        supply_name: s?.name || "",
        supply_unit: s?.unit || "",
      };
    });

    return NextResponse.json(enriched);
  } catch (error) {
    console.error("GET /api/supplies/history error:", error);
    return NextResponse.json(
      { error: "Error al cargar historial de insumos" },
      { status: 500 }
    );
  }
}
