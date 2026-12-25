import { NextRequest, NextResponse } from "next/server";
import { requireTenant } from "@/lib/tenant";

export async function GET() {
  try {
    const tenant = await requireTenant();
    if (!tenant.ok) return tenant.response;

    const [{ data: clients }, { data: txs }] = await Promise.all([
      tenant.sb
        .from("clients")
        .select("*")
        .eq("user_id", tenant.userId)
        .order("name", { ascending: true }),
      tenant.sb
        .from("transactions")
        .select("client_id, amount, type")
        .eq("user_id", tenant.userId)
        .eq("type", "income")
        .not("client_id", "is", null),
    ]);

    const statsMap = new Map<number, { total_billed: number; tx_count: number }>();
    for (const t of txs || []) {
      const cid = Number(t.client_id);
      const cur = statsMap.get(cid) || { total_billed: 0, tx_count: 0 };
      cur.total_billed += Number(t.amount || 0);
      cur.tx_count += 1;
      statsMap.set(cid, cur);
    }

    const result = (clients || []).map((c) => {
      const st = statsMap.get(Number(c.id)) || { total_billed: 0, tx_count: 0 };
      return { ...c, ...st };
    });

    return NextResponse.json(result);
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

    const body = await req.json();
    const name = String(body.name || "").trim();
    if (!name) {
      return NextResponse.json(
        { error: "El nombre del cliente es obligatorio" },
        { status: 400 }
      );
    }

    const { data: created, error } = await tenant.sb
      .from("clients")
      .insert({
        user_id: tenant.userId,
        name,
        email: String(body.email || ""),
        phone: String(body.phone || ""),
        notes: String(body.notes || ""),
      })
      .select("*")
      .single();

    if (error) throw error;
    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    console.error("POST /api/clients error:", error);
    return NextResponse.json(
      { error: "Error al crear cliente" },
      { status: 500 }
    );
  }
}
