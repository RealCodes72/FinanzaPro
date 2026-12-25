import { createClient, type SupabaseClient } from "@supabase/supabase-js";

declare global {
  // eslint-disable-next-line no-var
  var __finanzaproSupabase: SupabaseClient | undefined;
}

export function getSupabase(): SupabaseClient {
  if (!global.__finanzaproSupabase) {
    const url =
      process.env.SUPABASE_URL?.trim() ||
      process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

    if (!url || !key) {
      throw new Error(
        "Faltan SUPABASE_URL y/o SUPABASE_SERVICE_ROLE_KEY en las variables de entorno."
      );
    }

    global.__finanzaproSupabase = createClient(url, key, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
  }
  return global.__finanzaproSupabase;
}

export const DEFAULT_PAYMENT_METHODS = [
  "Transferencia",
  "Efectivo",
  "Tarjeta de Débito",
  "Tarjeta de Crédito",
  "Webpay / Link de Pago",
  "Mercado Pago",
  "Otro",
];

export const DEFAULT_CATEGORIES: {
  name: string;
  type: "income" | "expense";
  color: string;
  monthly_budget: number;
}[] = [
  { name: "Ventas de Productos", type: "income", color: "#10b981", monthly_budget: 0 },
  { name: "Servicios / Asesorías", type: "income", color: "#06b6d4", monthly_budget: 0 },
  { name: "Suscripciones / Mensualidades", type: "income", color: "#3b82f6", monthly_budget: 0 },
  { name: "Otros Ingresos", type: "income", color: "#8b5cf6", monthly_budget: 0 },
  { name: "Insumos e Inventario", type: "expense", color: "#f43f5e", monthly_budget: 0 },
  { name: "Marketing y Publicidad", type: "expense", color: "#f97316", monthly_budget: 0 },
  { name: "Arriendo y Servicios Básicos", type: "expense", color: "#eab308", monthly_budget: 0 },
  { name: "Envíos y Logística", type: "expense", color: "#ec4899", monthly_budget: 0 },
  { name: "Software y Herramientas", type: "expense", color: "#6366f1", monthly_budget: 0 },
  { name: "Impuestos y Contabilidad", type: "expense", color: "#64748b", monthly_budget: 0 },
  { name: "Otros Gastos", type: "expense", color: "#94a3b8", monthly_budget: 0 },
];

export async function seedUserDefaults(userId: number, businessName?: string) {
  const sb = getSupabase();

  const defaultSettings = [
    { user_id: userId, key: "business_name", value: businessName?.trim() || "Mi Emprendimiento" },
    { user_id: userId, key: "currency", value: "CLP" },
    { user_id: userId, key: "locale", value: "es-CL" },
    { user_id: userId, key: "logo_url", value: "" },
    { user_id: userId, key: "primary_color", value: "#4f46e5" },
    { user_id: userId, key: "sidebar_color", value: "#020617" },
    { user_id: userId, key: "bg_color", value: "#f8fafc" },
  ];

  await sb
    .from("settings")
    .upsert(defaultSettings, { onConflict: "user_id,key", ignoreDuplicates: true });

  const { count: pmCount } = await sb
    .from("payment_methods")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId);

  if (!pmCount) {
    await sb.from("payment_methods").insert(
      DEFAULT_PAYMENT_METHODS.map((name) => ({ user_id: userId, name }))
    );
  }

  const { count: catCount } = await sb
    .from("categories")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId);

  if (!catCount) {
    await sb.from("categories").insert(
      DEFAULT_CATEGORIES.map((c) => ({ user_id: userId, ...c }))
    );
  }
}

export async function seedUserDemoData(userId: number) {
  const sb = getSupabase();

  // Ensure default categories exist
  const { data: cats } = await sb
    .from("categories")
    .select("id, name, type")
    .eq("user_id", userId);

  let catList = cats || [];
  if (catList.length === 0) {
    const { data: inserted } = await sb
      .from("categories")
      .insert(DEFAULT_CATEGORIES.map((c) => ({ user_id: userId, ...c })))
      .select("id, name, type");
    catList = inserted || [];
  }

  const findCat = (name: string) =>
    catList.find((c) => c.name === name)?.id ?? null;

  const { data: clients } = await sb
    .from("clients")
    .insert([
      { user_id: userId, name: "Café Central", email: "contacto@cafecentral.cl", phone: "+56 9 8111 2222", notes: "Cliente frecuente" },
      { user_id: userId, name: "Tienda Norte", email: "compras@tiendanorte.cl", phone: "+56 9 8333 4444", notes: "Pedidos semanales" },
    ])
    .select("id, name");

  const { data: products } = await sb
    .from("products")
    .insert([
      { user_id: userId, name: "Pack Emprendedor", type: "product", price: 35000, cost: 14000, sku: "PK-01" },
      { user_id: userId, name: "Asesoría Personalizada", type: "service", price: 55000, cost: 8000, sku: "AS-01" },
    ])
    .select("id, name");

  const now = new Date();
  const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const day = (d: number) => `${ym}-${String(Math.min(28, d)).padStart(2, "0")}`;

  await sb.from("goals").upsert(
    {
      user_id: userId,
      month: ym,
      initial_budget: 500000,
      income_target: 1500000,
      expense_limit: 700000,
      savings_target: 600000,
      notes: "Meta de ejemplo",
    },
    { onConflict: "user_id,month" }
  );

  await sb.from("transactions").insert([
    {
      user_id: userId,
      type: "income",
      amount: 140000,
      date: day(3),
      category_id: findCat("Ventas de Productos"),
      payment_method: "Transferencia",
      description: "Pedido Pack Emprendedor x4",
      client_id: clients?.[0]?.id ?? null,
      product_id: products?.[0]?.id ?? null,
      quantity: 4,
      status: "paid",
      has_iva: 1,
      iva_amount: Math.round(140000 - 140000 / 1.19),
    },
    {
      user_id: userId,
      type: "income",
      amount: 110000,
      date: day(8),
      category_id: findCat("Servicios / Asesorías"),
      payment_method: "Webpay / Link de Pago",
      description: "Asesoría Personalizada x2",
      client_id: clients?.[1]?.id ?? null,
      product_id: products?.[1]?.id ?? null,
      quantity: 2,
      status: "paid",
      has_iva: 1,
      iva_amount: Math.round(110000 - 110000 / 1.19),
    },
    {
      user_id: userId,
      type: "expense",
      amount: 95000,
      date: day(5),
      category_id: findCat("Insumos e Inventario"),
      payment_method: "Transferencia",
      description: "Compra de insumos principales",
      status: "paid",
      has_iva: 1,
      iva_amount: Math.round(95000 - 95000 / 1.19),
    },
    {
      user_id: userId,
      type: "expense",
      amount: 45000,
      date: day(10),
      category_id: findCat("Marketing y Publicidad"),
      payment_method: "Tarjeta de Crédito",
      description: "Campaña Instagram / Meta Ads",
      status: "paid",
      has_iva: 0,
      iva_amount: 0,
    },
  ]);
}
