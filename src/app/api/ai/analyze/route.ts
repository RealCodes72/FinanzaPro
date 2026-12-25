import { NextRequest, NextResponse } from "next/server";
import { requireTenant } from "@/lib/tenant";
import { getPeriodBounds, getTodayISO } from "@/lib/format";
import type { PeriodGranularity } from "@/lib/types";

interface ChatTurn {
  role: "user" | "model";
  text: string;
}

export async function POST(req: NextRequest) {
  try {
    const tenant = await requireTenant();
    if (!tenant.ok) return tenant.response;
    const { db } = tenant;

    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      return NextResponse.json(
        {
          error:
            "GEMINI_API_KEY no está configurada en el servidor. Agrégala en .env.local o en Railway Variables.",
        },
        { status: 503 }
      );
    }

    const body = await req.json();
    const mode: "summary" | "chat" = body.mode === "chat" ? "chat" : "summary";
    const question = String(body.question || "").trim();
    const history: ChatTurn[] = Array.isArray(body.history)
      ? body.history.slice(-8)
      : [];

    const rawGran = body.granularity;
    const granularity: PeriodGranularity =
      rawGran === "day" || rawGran === "week" || rawGran === "month" || rawGran === "all"
        ? rawGran
        : "month";
    const anchorDate =
      typeof body.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.date)
        ? body.date
        : getTodayISO();

    const bounds = getPeriodBounds(granularity, anchorDate);
    const isAll = granularity === "all";
    const whereClause = isAll ? "1=1" : "t.date >= ? AND t.date <= ?";
    const whereParams = isAll ? [] : [bounds.startDate!, bounds.endDate!];

    // Gather financial snapshot for the logged-in user
    const settingsRows = db
      .prepare("SELECT key, value FROM settings")
      .all() as { key: string; value: string }[];
    const settings = Object.fromEntries(settingsRows.map((r) => [r.key, r.value]));
    const businessName = settings.business_name || "Mi Emprendimiento";
    const currency = settings.currency || "CLP";

    const periodTotals = db
      .prepare(
        `SELECT
          COALESCE(SUM(CASE WHEN t.type = 'income' THEN t.amount ELSE 0 END), 0) as income,
          COALESCE(SUM(CASE WHEN t.type = 'expense' THEN t.amount ELSE 0 END), 0) as expense,
          COUNT(*) as count
         FROM transactions t
         WHERE ${whereClause}`
      )
      .get(...whereParams) as { income: number; expense: number; count: number };

    const monthTotals = db
      .prepare(
        `SELECT
          COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END), 0) as income,
          COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0) as expense
         FROM transactions
         WHERE substr(date, 1, 7) = ?`
      )
      .get(bounds.referenceMonth) as { income: number; expense: number };

    const goal = db
      .prepare("SELECT * FROM goals WHERE month = ?")
      .get(bounds.referenceMonth) as
      | {
          initial_budget: number;
          income_target: number;
          expense_limit: number;
          savings_target: number;
        }
      | undefined;

    const pending = db
      .prepare(
        `SELECT
          COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END), 0) as receivable,
          COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0) as payable,
          COUNT(*) as count
         FROM transactions
         WHERE status = 'pending'`
      )
      .get() as { receivable: number; payable: number; count: number };

    const iva = db
      .prepare(
        `SELECT
          COALESCE(SUM(CASE WHEN t.type = 'income' AND t.has_iva = 1 THEN t.iva_amount ELSE 0 END), 0) as debit,
          COALESCE(SUM(CASE WHEN t.type = 'expense' AND t.has_iva = 1 THEN t.iva_amount ELSE 0 END), 0) as credit
         FROM transactions t
         WHERE ${whereClause}`
      )
      .get(...whereParams) as { debit: number; credit: number };

    const topExpenses = db
      .prepare(
        `SELECT COALESCE(c.name, 'Sin categoría') as category,
                COALESCE(c.monthly_budget, 0) as budget,
                COALESCE(SUM(t.amount), 0) as amount
         FROM transactions t
         LEFT JOIN categories c ON c.id = t.category_id
         WHERE t.type = 'expense' AND ${whereClause}
         GROUP BY c.id, c.name, c.monthly_budget
         ORDER BY amount DESC
         LIMIT 8`
      )
      .all(...whereParams);

    const products = db
      .prepare(
        `SELECT p.name, p.type, p.price, p.cost,
                COALESCE(rc.recipe_cost, 0) as recipe_cost,
                COALESCE(tx.units_sold, 0) as units_sold,
                COALESCE(tx.revenue, 0) as revenue
         FROM products p
         LEFT JOIN (
           SELECT ps.product_id, SUM(ps.quantity * s.unit_cost) as recipe_cost
           FROM product_supplies ps
           INNER JOIN supplies s ON s.id = ps.supply_id
           GROUP BY ps.product_id
         ) rc ON rc.product_id = p.id
         LEFT JOIN (
           SELECT product_id, SUM(quantity) as units_sold, SUM(amount) as revenue
           FROM transactions WHERE type = 'income' AND product_id IS NOT NULL
           GROUP BY product_id
         ) tx ON tx.product_id = p.id
         ORDER BY revenue DESC
         LIMIT 12`
      )
      .all();

    const lowSupplies = db
      .prepare(
        `SELECT name, unit, stock, min_stock, unit_cost, supplier
         FROM supplies
         WHERE stock <= min_stock
         ORDER BY stock ASC
         LIMIT 10`
      )
      .all();

    const recurring = db
      .prepare(
        `SELECT name, type, amount, day_of_month
         FROM recurring_items
         WHERE active = 1
         ORDER BY amount DESC
         LIMIT 12`
      )
      .all();

    const recentTx = db
      .prepare(
        `SELECT t.date, t.type, t.amount, t.description, t.status, t.payment_method,
                COALESCE(c.name, 'Sin categoría') as category
         FROM transactions t
         LEFT JOIN categories c ON c.id = t.category_id
         WHERE ${whereClause}
         ORDER BY t.date DESC, t.id DESC
         LIMIT 12`
      )
      .all(...whereParams);

    const snapshot = {
      businessName,
      currency,
      activePeriod: {
        granularity,
        rangeLabel: bounds.rangeLabel,
        referenceMonth: bounds.referenceMonth,
      },
      periodTotals: {
        income: Number(periodTotals.income || 0),
        expense: Number(periodTotals.expense || 0),
        netBalance: Number(periodTotals.income || 0) - Number(periodTotals.expense || 0),
        transactionCount: Number(periodTotals.count || 0),
      },
      monthlyBudget: {
        initialBudget: Number(goal?.initial_budget || 0),
        expenseLimit: Number(goal?.expense_limit || 0),
        incomeTarget: Number(goal?.income_target || 0),
        savingsTarget: Number(goal?.savings_target || 0),
        monthIncome: Number(monthTotals.income || 0),
        monthExpense: Number(monthTotals.expense || 0),
        availableCash:
          Number(goal?.initial_budget || 0) +
          Number(monthTotals.income || 0) -
          Number(monthTotals.expense || 0),
      },
      pendingAccounts: pending,
      ivaSummary: {
        debit: Number(iva.debit || 0),
        credit: Number(iva.credit || 0),
        balanceToPay: Number(iva.debit || 0) - Number(iva.credit || 0),
      },
      topExpensesByCategory: topExpenses,
      products,
      lowStockSupplies: lowSupplies,
      activeRecurringItems: recurring,
      recentTransactions: recentTx,
    };

    const systemInstruction = `Eres el asesor financiero IA de FinanzaPro para el emprendimiento "${businessName}" (moneda: ${currency}).
Responde siempre en español claro, directo y accionable, usando los números reales del JSON entregado.
Reglas:
- Formatea los montos en ${currency} de forma legible (ej: $250.000).
- Nunca inventes datos que no estén en el resumen; si falta información (por ejemplo, sin productos o sin presupuesto definido), dilo brevemente y sugiere registrarlo.
- Usa viñetas cortas y negritas para facilitar la lectura rápida de un emprendedor.

DATOS ACTUALES DEL EMPRENDIMIENTO (JSON):
${JSON.stringify(snapshot)}`;

    const contents: { role: "user" | "model"; parts: { text: string }[] }[] = [];

    if (mode === "summary") {
      contents.push({
        role: "user",
        parts: [
          {
            text: `Genera un diagnóstico financiero ejecutivo para el período "${bounds.rangeLabel}" con estas 4 secciones breves:
1. **Salud de Caja y Presupuesto** (evalúa capital inicial, saldo disponible y tope de gastos).
2. **Puntos de Atención / Fugas** (mayores gastos, cuentas pendientes, stock bajo o IVA si aplica).
3. **Rentabilidad y Punto de Equilibrio** (productos/márgenes y gastos fijos si existen).
4. **3 Acciones Concretas** recomendadas para mejorar los resultados esta semana/mes.`,
          },
        ],
      });
    } else {
      if (!question) {
        return NextResponse.json(
          { error: "Escribe una pregunta para analizar." },
          { status: 400 }
        );
      }
      for (const turn of history) {
        if (turn.text?.trim()) {
          contents.push({
            role: turn.role === "model" ? "model" : "user",
            parts: [{ text: turn.text.trim() }],
          });
        }
      }
      contents.push({
        role: "user",
        parts: [{ text: question }],
      });
    }

    const model = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const aiRes = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: systemInstruction }] },
        contents,
        generationConfig: {
          temperature: 0.4,
          maxOutputTokens: 1200,
        },
      }),
    });

    if (!aiRes.ok) {
      const errText = await aiRes.text().catch(() => "");
      console.error("Gemini API error:", aiRes.status, errText);
      return NextResponse.json(
        {
          error: `Error al consultar Gemini (${aiRes.status}). Verifica tu API Key o cuota.`,
        },
        { status: 502 }
      );
    }

    const aiData = await aiRes.json();
    const reply =
      aiData?.candidates?.[0]?.content?.parts
        ?.map((p: { text?: string }) => p.text || "")
        .join("")
        .trim() || "No se pudo generar una respuesta en este momento.";

    return NextResponse.json({
      reply,
      model,
      periodLabel: bounds.rangeLabel,
    });
  } catch (error) {
    console.error("POST /api/ai/analyze error:", error);
    return NextResponse.json(
      { error: "Error interno al generar análisis con IA" },
      { status: 500 }
    );
  }
}
