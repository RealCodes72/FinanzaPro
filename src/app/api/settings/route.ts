import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getUserDb, seedDefaultCategories, seedDemoData } from "@/lib/db";
import { requireTenant } from "@/lib/tenant";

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
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(DEFAULT_MAP);
    }

    const db = getUserDb(user.id);
    const rows = db.prepare("SELECT key, value FROM settings").all() as {
      key: string;
      value: string;
    }[];
    const map: Record<string, string> = { ...DEFAULT_MAP };
    for (const r of rows) {
      map[r.key] = r.value;
    }
    return NextResponse.json(map);
  } catch (error) {
    console.error("GET /api/settings error:", error);
    return NextResponse.json(
      { error: "Error al cargar configuración" },
      { status: 500 }
    );
  }
}

export async function PUT(req: NextRequest) {
  try {
    const tenant = await requireTenant();
    if (!tenant.ok) return tenant.response;
    const { db } = tenant;

    const body = await req.json();
    const upsert = db.prepare(
      "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
    );

    if (typeof body.business_name === "string") {
      upsert.run("business_name", body.business_name.trim() || "Mi Emprendimiento");
    }
    if (typeof body.currency === "string") {
      upsert.run("currency", body.currency);
    }
    if (typeof body.locale === "string") {
      upsert.run("locale", body.locale);
    }
    if (
      typeof body.primary_color === "string" &&
      /^#[0-9a-fA-F]{6}$/.test(body.primary_color)
    ) {
      upsert.run("primary_color", body.primary_color);
    }
    if (
      typeof body.sidebar_color === "string" &&
      /^#[0-9a-fA-F]{6}$/.test(body.sidebar_color)
    ) {
      upsert.run("sidebar_color", body.sidebar_color);
    }
    if (
      typeof body.bg_color === "string" &&
      /^#[0-9a-fA-F]{6}$/.test(body.bg_color)
    ) {
      upsert.run("bg_color", body.bg_color);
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
    const { db } = tenant;

    const body = await req.json();

    if (body.action === "clear_data") {
      db.exec(`
        DELETE FROM transactions;
        DELETE FROM goals;
        DELETE FROM clients;
        DELETE FROM products;
        DELETE FROM supplies;
        DELETE FROM recurring_items;
        DELETE FROM cash_closings;
      `);
      return NextResponse.json({ ok: true, message: "Datos eliminados" });
    }

    if (body.action === "load_demo") {
      db.exec(`
        DELETE FROM transactions;
        DELETE FROM goals;
        DELETE FROM clients;
        DELETE FROM products;
        DELETE FROM categories;
      `);
      seedDefaultCategories(db);
      seedDemoData(db);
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
