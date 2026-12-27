import { connection, NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getSupabase, seedUserDefaults, seedUserDemoData } from "@/lib/supabase";
import { requireTenant } from "@/lib/tenant";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
};

const DEFAULT_MAP: Record<string, string> = {
  business_name: "Mi Emprendimiento",
  currency: "CLP",
  locale: "es-CL",
  logo_url: "",
  primary_color: "#4f46e5",
  sidebar_color: "#020617",
  bg_color: "#f8fafc",
};

export async function GET() {
  await connection();
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(DEFAULT_MAP, { headers: NO_STORE_HEADERS });
    }

    const sb = getSupabase();
    const { data: rows } = await sb
      .from("settings")
      .select("key, value")
      .eq("user_id", user.id);

    const map: Record<string, string> = { ...DEFAULT_MAP };
    for (const r of rows || []) {
      if (r.key !== "logo_data") {
        map[r.key] = r.value;
      }
    }
    return NextResponse.json(map, { headers: NO_STORE_HEADERS });
  } catch (error) {
    console.error("GET /api/settings error:", error);
    return NextResponse.json(
      { error: "Error al cargar configuración" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function PUT(req: NextRequest) {
  try {
    const tenant = await requireTenant();
    if (!tenant.ok) return tenant.response;
    const { sb, userId } = tenant;

    const body = await req.json();
    const updates: { user_id: number; key: string; value: string }[] = [];

    if (typeof body.business_name === "string") {
      updates.push({
        user_id: userId,
        key: "business_name",
        value: body.business_name.trim() || "Mi Emprendimiento",
      });
    }
    if (typeof body.currency === "string") {
      updates.push({ user_id: userId, key: "currency", value: body.currency });
    }
    if (typeof body.locale === "string") {
      updates.push({ user_id: userId, key: "locale", value: body.locale });
    }
    if (
      typeof body.primary_color === "string" &&
      /^#[0-9a-fA-F]{6}$/.test(body.primary_color)
    ) {
      updates.push({
        user_id: userId,
        key: "primary_color",
        value: body.primary_color,
      });
    }
    if (
      typeof body.sidebar_color === "string" &&
      /^#[0-9a-fA-F]{6}$/.test(body.sidebar_color)
    ) {
      updates.push({
        user_id: userId,
        key: "sidebar_color",
        value: body.sidebar_color,
      });
    }
    if (
      typeof body.bg_color === "string" &&
      /^#[0-9a-fA-F]{6}$/.test(body.bg_color)
    ) {
      updates.push({ user_id: userId, key: "bg_color", value: body.bg_color });
    }

    if (updates.length > 0) {
      await sb.from("settings").upsert(updates, { onConflict: "user_id,key" });
    }

    return GET();
  } catch (error) {
    console.error("PUT /api/settings error:", error);
    return NextResponse.json(
      { error: "Error al guardar configuración" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const tenant = await requireTenant();
    if (!tenant.ok) return tenant.response;
    const { sb, userId } = tenant;

    const body = await req.json();

    if (body.action === "clear_data") {
      await Promise.all([
        sb.from("transactions").delete().eq("user_id", userId),
        sb.from("goals").delete().eq("user_id", userId),
        sb.from("clients").delete().eq("user_id", userId),
        sb.from("products").delete().eq("user_id", userId),
        sb.from("supplies").delete().eq("user_id", userId),
        sb.from("recurring_items").delete().eq("user_id", userId),
        sb.from("cash_closings").delete().eq("user_id", userId),
      ]);
      return NextResponse.json({ ok: true, message: "Datos eliminados" });
    }

    if (body.action === "load_demo") {
      await Promise.all([
        sb.from("transactions").delete().eq("user_id", userId),
        sb.from("goals").delete().eq("user_id", userId),
        sb.from("clients").delete().eq("user_id", userId),
        sb.from("products").delete().eq("user_id", userId),
        sb.from("categories").delete().eq("user_id", userId),
      ]);
      await seedUserDefaults(userId);
      await seedUserDemoData(userId);
      return NextResponse.json({ ok: true, message: "Datos de ejemplo cargados" });
    }

    return NextResponse.json({ error: "Acción inválida" }, { status: 400 });
  } catch (error) {
    console.error("POST /api/settings error:", error);
    return NextResponse.json(
      { error: "Error al ejecutar acción" },
      { status: 500 }
    );
  }
}
