import { NextRequest, NextResponse } from "next/server";
import { requireTenant } from "@/lib/tenant";
import {
  formatMonthLabel,
  formatShortDay,
  getLastNMonths,
  getPeriodBounds,
  getTodayISO,
  parseISODate,
  toISODate,
} from "@/lib/format";
import type {
  DashboardStats,
  MonthlyGoal,
  PeriodBreakdownRow,
  PeriodGranularity,
  Transaction,
} from "@/lib/types";

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const rawGranularity = sp.get("granularity");
  const rawDate = sp.get("date");
  const legacyMonth = sp.get("month");

  let granularity: PeriodGranularity = "month";
  let anchorDate = getTodayISO();

  if (
    rawGranularity === "day" ||
    rawGranularity === "week" ||
    rawGranularity === "month" ||
    rawGranularity === "all"
  ) {
    granularity = rawGranularity;
    if (rawDate && /^\d{4}-\d{2}-\d{2}$/.test(rawDate)) {
      anchorDate = rawDate;
    }
  } else if (legacyMonth) {
    if (legacyMonth === "all") {
      granularity = "all";
    } else if (/^\d{4}-\d{2}$/.test(legacyMonth)) {
      granularity = "month";
      anchorDate = `${legacyMonth}-01`;
    }
  }

  try {
    const tenant = await requireTenant();
    if (!tenant.ok) return tenant.response;

    const bounds = getPeriodBounds(granularity, anchorDate);
    const isAll = granularity === "all";

    const [{ data: allTxs }, { data: cats }, { data: clients }, { data: products }, { data: goalRow }] =
      await Promise.all([
        tenant.sb
          .from("transactions")
          .select("*")
          .eq("user_id", tenant.userId)
          .order("date", { ascending: false })
          .order("id", { ascending: false }),
        tenant.sb
          .from("categories")
          .select("id, name, color, monthly_budget")
          .eq("user_id", tenant.userId),
        tenant.sb.from("clients").select("id, name").eq("user_id", tenant.userId),
        tenant.sb.from("products").select("id, name").eq("user_id", tenant.userId),
        tenant.sb
          .from("goals")
          .select("*")
          .eq("user_id", tenant.userId)
          .eq("month", bounds.referenceMonth)
          .maybeSingle(),
      ]);

    const txs = allTxs || [];
    const catMap = new Map((cats || []).map((c) => [Number(c.id), c]));
    const clientMap = new Map((clients || []).map((c) => [Number(c.id), c.name]));
    const prodMap = new Map((products || []).map((p) => [Number(p.id), p.name]));

    const inPeriod = (d: string) =>
      isAll ? true : d >= bounds.startDate! && d <= bounds.endDate!;

    const periodTxs = txs.filter((t) => inPeriod(t.date));

    // Totals for selected period
    let totalIncome = 0;
    let totalExpense = 0;
    let ivaDebit = 0;
    let ivaCredit = 0;
    for (const t of periodTxs) {
      const amt = Number(t.amount || 0);
      if (t.type === "income") {
        totalIncome += amt;
        if (t.has_iva) ivaDebit += Number(t.iva_amount || 0);
      } else {
        totalExpense += amt;
        if (t.has_iva) ivaCredit += Number(t.iva_amount || 0);
      }
    }

    // Previous period totals
    let prevIncome = 0;
    let prevExpense = 0;
    if (!isAll && bounds.prevStartDate && bounds.prevEndDate) {
      for (const t of txs) {
        if (t.date >= bounds.prevStartDate && t.date <= bounds.prevEndDate) {
          const amt = Number(t.amount || 0);
          if (t.type === "income") prevIncome += amt;
          else prevExpense += amt;
        }
      }
    }

    // Month totals for referenceMonth
    let monthIncome = 0;
    let monthExpense = 0;
    let pendingReceivable = 0;
    let pendingPayable = 0;
    let pendingCount = 0;

    for (const t of txs) {
      const amt = Number(t.amount || 0);
      if (t.date.slice(0, 7) === bounds.referenceMonth) {
        if (t.type === "income") monthIncome += amt;
        else monthExpense += amt;
      }
      if (t.status === "pending") {
        pendingCount++;
        if (t.type === "income") pendingReceivable += amt;
        else pendingPayable += amt;
      }
    }

    const netBalance = totalIncome - totalExpense;
    const profitMargin =
      totalIncome > 0 ? Math.round((netBalance / totalIncome) * 1000) / 10 : 0;

    // 6-month series
    const months = getLastNMonths(bounds.referenceMonth, 6);
    const monthTotalsMap = new Map<string, { income: number; expense: number; count: number }>();
    const dayTotalsMap = new Map<string, { income: number; expense: number; count: number }>();

    for (const t of txs) {
      const amt = Number(t.amount || 0);
      const ym = t.date.slice(0, 7);
      const mCur = monthTotalsMap.get(ym) || { income: 0, expense: 0, count: 0 };
      if (t.type === "income") mCur.income += amt;
      else mCur.expense += amt;
      mCur.count++;
      monthTotalsMap.set(ym, mCur);

      const dCur = dayTotalsMap.get(t.date) || { income: 0, expense: 0, count: 0 };
      if (t.type === "income") dCur.income += amt;
      else dCur.expense += amt;
      dCur.count++;
      dayTotalsMap.set(t.date, dCur);
    }

    const monthlySeries = months.map((m) => {
      const row = monthTotalsMap.get(m);
      const income = row?.income || 0;
      const expense = row?.expense || 0;
      return {
        month: m,
        label: formatMonthLabel(m),
        income,
        expense,
        balance: income - expense,
      };
    });

    // Breakdown series
    const breakdownSeries: PeriodBreakdownRow[] = [];
    let weeklyBreakdownInMonth: PeriodBreakdownRow[] | undefined = undefined;

    if (granularity === "day") {
      const endD = parseISODate(bounds.endDate!);
      for (let i = 6; i >= 0; i--) {
        const d = new Date(endD.getFullYear(), endD.getMonth(), endD.getDate() - i);
        const iso = toISODate(d);
        const row = dayTotalsMap.get(iso);
        const inc = row?.income || 0;
        const exp = row?.expense || 0;
        const { label, sublabel } = formatShortDay(iso);
        breakdownSeries.push({
          key: iso,
          label: `${label} ${d.getDate()}`,
          sublabel,
          income: inc,
          expense: exp,
          balance: inc - exp,
          count: row?.count || 0,
        });
      }
    } else if (granularity === "week") {
      const startD = parseISODate(bounds.startDate!);
      for (let i = 0; i < 7; i++) {
        const d = new Date(startD.getFullYear(), startD.getMonth(), startD.getDate() + i);
        const iso = toISODate(d);
        const row = dayTotalsMap.get(iso);
        const inc = row?.income || 0;
        const exp = row?.expense || 0;
        const { label, sublabel } = formatShortDay(iso);
        breakdownSeries.push({
          key: iso,
          label: `${label} ${d.getDate()}`,
          sublabel,
          income: inc,
          expense: exp,
          balance: inc - exp,
          count: row?.count || 0,
        });
      }
    } else if (granularity === "month") {
      const startD = parseISODate(bounds.startDate!);
      const endD = parseISODate(bounds.endDate!);
      const daysInMonth = endD.getDate();
      const weeks: PeriodBreakdownRow[] = [];

      for (let dayNum = 1; dayNum <= daysInMonth; dayNum++) {
        const d = new Date(startD.getFullYear(), startD.getMonth(), dayNum);
        const iso = toISODate(d);
        const row = dayTotalsMap.get(iso);
        const inc = row?.income || 0;
        const exp = row?.expense || 0;
        const cnt = row?.count || 0;
        const { label, sublabel } = formatShortDay(iso);

        breakdownSeries.push({
          key: iso,
          label: `${dayNum} ${label}`,
          sublabel,
          income: inc,
          expense: exp,
          balance: inc - exp,
          count: cnt,
        });

        const weekNum = Math.floor((dayNum - 1) / 7) + 1;
        const weekStart = (weekNum - 1) * 7 + 1;
        const weekEnd = Math.min(daysInMonth, weekNum * 7);
        if (!weeks[weekNum - 1]) {
          weeks[weekNum - 1] = {
            key: `W${weekNum}`,
            label: `Sem ${weekNum}`,
            sublabel: `Días ${weekStart}–${weekEnd}`,
            income: 0,
            expense: 0,
            balance: 0,
            count: 0,
          };
        }
        weeks[weekNum - 1].income += inc;
        weeks[weekNum - 1].expense += exp;
        weeks[weekNum - 1].balance += inc - exp;
        weeks[weekNum - 1].count += cnt;
      }
      weeklyBreakdownInMonth = weeks;
    } else {
      const allMonths = Array.from(monthTotalsMap.keys()).sort();
      for (const m of allMonths) {
        const row = monthTotalsMap.get(m)!;
        breakdownSeries.push({
          key: m,
          label: formatMonthLabel(m),
          income: row.income,
          expense: row.expense,
          balance: row.income - row.expense,
          count: row.count,
        });
      }
    }

    // Expense & income by category
    const expCatMap = new Map<
      number | null,
      { category_id: number | null; name: string; color: string; amount: number; budget: number }
    >();
    const incCatMap = new Map<
      number | null,
      { category_id: number | null; name: string; color: string; amount: number }
    >();
    const pmMap = new Map<string, { method: string; amount: number; count: number }>();
    const topClientMap = new Map<string, { name: string; amount: number; count: number }>();
    const topProdMap = new Map<string, { name: string; amount: number; quantity: number }>();

    for (const t of periodTxs) {
      const amt = Number(t.amount || 0);
      const cid = t.category_id ? Number(t.category_id) : null;
      const cat = cid ? catMap.get(cid) : null;

      if (t.type === "expense") {
        const cur = expCatMap.get(cid) || {
          category_id: cid,
          name: cat?.name || "Sin categoría",
          color: cat?.color || "#94a3b8",
          amount: 0,
          budget: Number(cat?.monthly_budget || 0),
        };
        cur.amount += amt;
        expCatMap.set(cid, cur);
      } else {
        const cur = incCatMap.get(cid) || {
          category_id: cid,
          name: cat?.name || "Sin categoría",
          color: cat?.color || "#10b981",
          amount: 0,
        };
        cur.amount += amt;
        incCatMap.set(cid, cur);

        if (t.client_id) {
          const cName = clientMap.get(Number(t.client_id)) || "Cliente";
          const cCur = topClientMap.get(cName) || { name: cName, amount: 0, count: 0 };
          cCur.amount += amt;
          cCur.count++;
          topClientMap.set(cName, cCur);
        }
        if (t.product_id) {
          const pName = prodMap.get(Number(t.product_id)) || "Producto";
          const pCur = topProdMap.get(pName) || { name: pName, amount: 0, quantity: 0 };
          pCur.amount += amt;
          pCur.quantity += Number(t.quantity || 1);
          topProdMap.set(pName, pCur);
        }
      }

      const pm = t.payment_method || "Otro";
      const pmCur = pmMap.get(pm) || { method: pm, amount: 0, count: 0 };
      pmCur.amount += amt;
      pmCur.count++;
      pmMap.set(pm, pmCur);
    }

    // Budget alerts evaluated against referenceMonth
    const monthExpByCat = new Map<number | null, { name: string; budget: number; spent: number }>();
    for (const t of txs) {
      if (t.type !== "expense" || t.date.slice(0, 7) !== bounds.referenceMonth) continue;
      const cid = t.category_id ? Number(t.category_id) : null;
      const cat = cid ? catMap.get(cid) : null;
      const cur = monthExpByCat.get(cid) || {
        name: cat?.name || "Sin categoría",
        budget: Number(cat?.monthly_budget || 0),
        spent: 0,
      };
      cur.spent += Number(t.amount || 0);
      monthExpByCat.set(cid, cur);
    }

    const budgetAlerts = Array.from(monthExpByCat.values())
      .filter((item) => item.budget > 0 && item.spent / item.budget >= 0.8)
      .map((item) => {
        const percent = Math.round((item.spent / item.budget) * 100);
        return {
          category: item.name,
          spent: item.spent,
          budget: item.budget,
          percent,
          level: (percent >= 100 ? "danger" : "warning") as "warning" | "danger",
        };
      })
      .sort((a, b) => b.percent - a.percent);

    const recentTransactions = periodTxs.slice(0, 12).map((t) => {
      const cat = t.category_id ? catMap.get(Number(t.category_id)) : null;
      return {
        ...t,
        category_name: cat?.name ?? null,
        category_color: cat?.color ?? null,
        client_name: t.client_id ? clientMap.get(Number(t.client_id)) ?? null : null,
        product_name: t.product_id ? prodMap.get(Number(t.product_id)) ?? null : null,
      };
    }) as unknown as Transaction[];

    const stats: DashboardStats = {
      period: isAll ? "all" : bounds.referenceMonth,
      referenceMonth: bounds.referenceMonth,
      granularity,
      rangeLabel: bounds.rangeLabel,
      comparisonLabel: bounds.comparisonLabel,
      startDate: bounds.startDate,
      endDate: bounds.endDate,
      totalIncome,
      totalExpense,
      monthIncome,
      monthExpense,
      netBalance,
      profitMargin,
      transactionCount: periodTxs.length,
      pendingReceivable,
      pendingPayable,
      pendingCount,
      ivaDebit,
      ivaCredit,
      ivaBalance: ivaDebit - ivaCredit,
      prevIncome,
      prevExpense,
      prevBalance: prevIncome - prevExpense,
      monthlySeries,
      breakdownSeries,
      weeklyBreakdownInMonth,
      expenseByCategory: Array.from(expCatMap.values()).sort((a, b) => b.amount - a.amount),
      incomeByCategory: Array.from(incCatMap.values()).sort((a, b) => b.amount - a.amount),
      paymentMethods: Array.from(pmMap.values()).sort((a, b) => b.amount - a.amount),
      topClients: Array.from(topClientMap.values())
        .sort((a, b) => b.amount - a.amount)
        .slice(0, 5),
      topProducts: Array.from(topProdMap.values())
        .sort((a, b) => b.amount - a.amount)
        .slice(0, 5),
      goal: (goalRow as MonthlyGoal | null) ?? null,
      budgetAlerts,
      recentTransactions,
    };

    return NextResponse.json(stats);
  } catch (error) {
    console.error("GET /api/dashboard error:", error);
    return NextResponse.json(
      { error: "Error al cargar estadísticas del dashboard" },
      { status: 500 }
    );
  }
}
