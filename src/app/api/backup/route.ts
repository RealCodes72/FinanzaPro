import { NextRequest, NextResponse } from "next/server";
import { requireTenant } from "@/lib/tenant";

export async function GET() {
  try {
    const tenant = await requireTenant();
    if (!tenant.ok) return tenant.response;
    const { sb, userId, user } = tenant;

    const [
      settings,
      payment_methods,
      categories,
      clients,
      products,
      supplies,
      product_supplies,
      transactions,
      supply_history,
      goals,
      recurring_items,
      cash_closings,
    ] = await Promise.all([
      sb.from("settings").select("key, value").eq("user_id", userId),
      sb.from("payment_methods").select("*").eq("user_id", userId),
      sb.from("categories").select("*").eq("user_id", userId),
      sb.from("clients").select("*").eq("user_id", userId),
      sb.from("products").select("*").eq("user_id", userId),
      sb.from("supplies").select("*").eq("user_id", userId),
      sb.from("product_supplies").select("*").eq("user_id", userId),
      sb.from("transactions").select("*").eq("user_id", userId),
      sb.from("supply_history").select("*").eq("user_id", userId),
      sb.from("goals").select("*").eq("user_id", userId),
      sb.from("recurring_items").select("*").eq("user_id", userId),
      sb.from("cash_closings").select("*").eq("user_id", userId),
    ]);

    const payload = {
      app: "FinanzaPro",
      version: 2,
      exported_at: new Date().toISOString(),
      username: user.username,
      data: {
        settings: settings.data || [],
        payment_methods: payment_methods.data || [],
        categories: categories.data || [],
        clients: clients.data || [],
        products: products.data || [],
        supplies: supplies.data || [],
        product_supplies: product_supplies.data || [],
        transactions: transactions.data || [],
        supply_history: supply_history.data || [],
        goals: goals.data || [],
        recurring_items: recurring_items.data || [],
        cash_closings: cash_closings.data || [],
      },
    };

    const stamp = new Date().toISOString().slice(0, 10);
    return new NextResponse(JSON.stringify(payload, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="finanzapro-${user.username}-${stamp}.json"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("GET /api/backup error:", error);
    return NextResponse.json(
      { error: "Error al generar respaldo" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const tenant = await requireTenant();
    if (!tenant.ok) return tenant.response;
    const { sb, userId } = tenant;

    const formData = await req.formData();
    const file = formData.get("file");
    if (!file || !(file instanceof File)) {
      return NextResponse.json(
        { error: "Debes seleccionar un archivo de respaldo (.json)" },
        { status: 400 }
      );
    }

    const text = await file.text();
    let parsed: { app?: string; data?: Record<string, Record<string, unknown>[]> };
    try {
      parsed = JSON.parse(text);
    } catch {
      return NextResponse.json(
        { error: "El archivo no es un respaldo JSON válido de FinanzaPro." },
        { status: 400 }
      );
    }

    if (parsed.app !== "FinanzaPro" || !parsed.data) {
      return NextResponse.json(
        { error: "Formato de respaldo inválido." },
        { status: 400 }
      );
    }

    const d = parsed.data;

    // Clear existing user data cleanly
    await Promise.all([
      sb.from("transactions").delete().eq("user_id", userId),
      sb.from("supply_history").delete().eq("user_id", userId),
      sb.from("product_supplies").delete().eq("user_id", userId),
      sb.from("recurring_items").delete().eq("user_id", userId),
      sb.from("cash_closings").delete().eq("user_id", userId),
      sb.from("goals").delete().eq("user_id", userId),
    ]);
    await Promise.all([
      sb.from("categories").delete().eq("user_id", userId),
      sb.from("clients").delete().eq("user_id", userId),
      sb.from("products").delete().eq("user_id", userId),
      sb.from("supplies").delete().eq("user_id", userId),
      sb.from("payment_methods").delete().eq("user_id", userId),
    ]);

    if (Array.isArray(d.settings) && d.settings.length > 0) {
      await sb.from("settings").upsert(
        d.settings.map((s) => ({
          user_id: userId,
          key: String(s.key),
          value: String(s.value ?? ""),
        })),
        { onConflict: "user_id,key" }
      );
    }

    if (Array.isArray(d.payment_methods) && d.payment_methods.length > 0) {
      await sb.from("payment_methods").insert(
        d.payment_methods.map((p) => ({ user_id: userId, name: String(p.name) }))
      );
    }

    // Re-insert parent tables and map old IDs -> new IDs
    const catIdMap = new Map<number, number>();
    for (const c of d.categories || []) {
      const { data: row } = await sb
        .from("categories")
        .insert({
          user_id: userId,
          name: String(c.name),
          type: c.type === "income" ? "income" : "expense",
          color: String(c.color || "#3b82f6"),
          monthly_budget: Number(c.monthly_budget || 0),
        })
        .select("id")
        .single();
      if (row) catIdMap.set(Number(c.id), Number(row.id));
    }

    const clientIdMap = new Map<number, number>();
    for (const cl of d.clients || []) {
      const { data: row } = await sb
        .from("clients")
        .insert({
          user_id: userId,
          name: String(cl.name),
          email: String(cl.email || ""),
          phone: String(cl.phone || ""),
          notes: String(cl.notes || ""),
        })
        .select("id")
        .single();
      if (row) clientIdMap.set(Number(cl.id), Number(row.id));
    }

    const prodIdMap = new Map<number, number>();
    for (const p of d.products || []) {
      const { data: row } = await sb
        .from("products")
        .insert({
          user_id: userId,
          name: String(p.name),
          type: p.type === "service" ? "service" : "product",
          price: Number(p.price || 0),
          cost: Number(p.cost || 0),
          sku: String(p.sku || ""),
          active: Number(p.active ?? 1),
        })
        .select("id")
        .single();
      if (row) prodIdMap.set(Number(p.id), Number(row.id));
    }

    const supIdMap = new Map<number, number>();
    for (const s of d.supplies || []) {
      const { data: row } = await sb
        .from("supplies")
        .insert({
          user_id: userId,
          name: String(s.name),
          unit: String(s.unit || "unidad"),
          stock: Number(s.stock || 0),
          min_stock: Number(s.min_stock || 0),
          unit_cost: Number(s.unit_cost || 0),
          supplier: String(s.supplier || ""),
          notes: String(s.notes || ""),
        })
        .select("id")
        .single();
      if (row) supIdMap.set(Number(s.id), Number(row.id));
    }

    if (Array.isArray(d.goals) && d.goals.length > 0) {
      await sb.from("goals").insert(
        d.goals.map((g) => ({
          user_id: userId,
          month: String(g.month),
          initial_budget: Number(g.initial_budget || 0),
          income_target: Number(g.income_target || 0),
          expense_limit: Number(g.expense_limit || 0),
          savings_target: Number(g.savings_target || 0),
          notes: String(g.notes || ""),
        }))
      );
    }

    if (Array.isArray(d.transactions) && d.transactions.length > 0) {
      await sb.from("transactions").insert(
        d.transactions.map((t) => ({
          user_id: userId,
          type: t.type === "income" ? "income" : "expense",
          amount: Number(t.amount || 0),
          date: String(t.date),
          category_id: t.category_id ? catIdMap.get(Number(t.category_id)) ?? null : null,
          payment_method: String(t.payment_method || "Transferencia"),
          description: String(t.description || ""),
          notes: String(t.notes || ""),
          client_id: t.client_id ? clientIdMap.get(Number(t.client_id)) ?? null : null,
          product_id: t.product_id ? prodIdMap.get(Number(t.product_id)) ?? null : null,
          quantity: Math.max(1, Number(t.quantity || 1)),
          status: t.status === "pending" ? "pending" : "paid",
          due_date: String(t.due_date || ""),
          has_iva: Number(t.has_iva || 0),
          iva_amount: Number(t.iva_amount || 0),
        }))
      );
    }

    if (Array.isArray(d.cash_closings) && d.cash_closings.length > 0) {
      await sb.from("cash_closings").insert(
        d.cash_closings.map((c) => ({
          user_id: userId,
          date: String(c.date),
          expected_cash: Number(c.expected_cash || 0),
          actual_cash: Number(c.actual_cash || 0),
          expected_bank: Number(c.expected_bank || 0),
          actual_bank: Number(c.actual_bank || 0),
          difference: Number(c.difference || 0),
          notes: String(c.notes || ""),
        }))
      );
    }

    return NextResponse.json({
      ok: true,
      message: "Respaldo restaurado correctamente en Supabase",
    });
  } catch (error) {
    console.error("POST /api/backup error:", error);
    return NextResponse.json(
      { error: "Error al restaurar respaldo" },
      { status: 500 }
    );
  }
}
