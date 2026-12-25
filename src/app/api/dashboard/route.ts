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
    const { db } = tenant;
    const bounds = getPeriodBounds(granularity, anchorDate);
    const isAll = granularity === "all";

    const whereClause = isAll ? "1=1" : "t.date >= ? AND t.date <= ?";
    const whereParams = isAll ? [] : [bounds.startDate!, bounds.endDate!];

    // Totals for selected period
    const totals = db
      .prepare(
        `SELECT
          COALESCE(SUM(CASE WHEN t.type = 'income' THEN t.amount ELSE 0 END), 0) as totalIncome,
          COALESCE(SUM(CASE WHEN t.type = 'expense' THEN t.amount ELSE 0 END), 0) as totalExpense,
          COUNT(*) as transactionCount
        FROM transactions t
        WHERE ${whereClause}`
      )
      .get(...whereParams) as {
      totalIncome: number;
      totalExpense: number;
      transactionCount: number;
    };

    // Previous period totals (day, week, or month)
    let prevIncome = 0;
    let prevExpense = 0;
    if (!isAll && bounds.prevStartDate && bounds.prevEndDate) {
      const prevRow = db
        .prepare(
          `SELECT
            COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END), 0) as prevIncome,
            COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0) as prevExpense
          FROM transactions
          WHERE date >= ? AND date <= ?`
        )
        .get(bounds.prevStartDate, bounds.prevEndDate) as {
        prevIncome: number;
        prevExpense: number;
      };
      prevIncome = Number(prevRow.prevIncome || 0);
      prevExpense = Number(prevRow.prevExpense || 0);
    }

    const totalIncome = Number(totals.totalIncome || 0);
    const totalExpense = Number(totals.totalExpense || 0);
    const netBalance = totalIncome - totalExpense;
    const profitMargin =
      totalIncome > 0 ? Math.round((netBalance / totalIncome) * 1000) / 10 : 0;

    // 6-month series ending in referenceMonth
    const months = getLastNMonths(bounds.referenceMonth, 6);
    const monthlyRows = db
      .prepare(
        `SELECT
          substr(date, 1, 7) as month,
          COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END), 0) as income,
          COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0) as expense,
          COUNT(*) as count
        FROM transactions
        WHERE substr(date, 1, 7) IN (${months.map(() => "?").join(",")})
        GROUP BY substr(date, 1, 7)`
      )
      .all(...months) as {
      month: string;
      income: number;
      expense: number;
      count: number;
    }[];

    const monthlyMap = new Map(monthlyRows.map((r) => [r.month, r]));
    const monthlySeries = months.map((m) => {
      const row = monthlyMap.get(m);
      const income = Number(row?.income || 0);
      const expense = Number(row?.expense || 0);
      return {
        month: m,
        label: formatMonthLabel(m),
        income,
        expense,
        balance: income - expense,
      };
    });

    // Detailed Breakdown Series based on granularity
    let breakdownSeries: PeriodBreakdownRow[] = [];
    let weeklyBreakdownInMonth: PeriodBreakdownRow[] | undefined = undefined;

    if (granularity === "day") {
      // Last 7 days ending on anchorDate so user sees exact daily comparison
      const endD = parseISODate(bounds.endDate!);
      const start7 = toISODate(
        new Date(endD.getFullYear(), endD.getMonth(), endD.getDate() - 6)
      );
      const dayRows = db
        .prepare(
          `SELECT
            date,
            COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END), 0) as income,
            COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0) as expense,
            COUNT(*) as count
          FROM transactions
          WHERE date >= ? AND date <= ?
          GROUP BY date`
        )
        .all(start7, bounds.endDate!) as {
        date: string;
        income: number;
        expense: number;
        count: number;
      }[];
      const map = new Map(dayRows.map((r) => [r.date, r]));
      for (let i = 6; i >= 0; i--) {
        const d = new Date(
          endD.getFullYear(),
          endD.getMonth(),
          endD.getDate() - i
        );
        const iso = toISODate(d);
        const row = map.get(iso);
        const inc = Number(row?.income || 0);
        const exp = Number(row?.expense || 0);
        const { label, sublabel } = formatShortDay(iso);
        breakdownSeries.push({
          key: iso,
          label: `${label} ${d.getDate()}`,
          sublabel,
          income: inc,
          expense: exp,
          balance: inc - exp,
          count: Number(row?.count || 0),
        });
      }
    } else if (granularity === "week") {
      // Exact 7 days of the selected week (Mon..Sun)
      const startD = parseISODate(bounds.startDate!);
      const dayRows = db
        .prepare(
          `SELECT
            date,
            COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END), 0) as income,
            COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0) as expense,
            COUNT(*) as count
          FROM transactions
          WHERE date >= ? AND date <= ?
          GROUP BY date`
        )
        .all(bounds.startDate!, bounds.endDate!) as {
        date: string;
        income: number;
        expense: number;
        count: number;
      }[];
      const map = new Map(dayRows.map((r) => [r.date, r]));
      for (let i = 0; i < 7; i++) {
        const d = new Date(
          startD.getFullYear(),
          startD.getMonth(),
          startD.getDate() + i
        );
        const iso = toISODate(d);
        const row = map.get(iso);
        const inc = Number(row?.income || 0);
        const exp = Number(row?.expense || 0);
        const { label, sublabel } = formatShortDay(iso);
        breakdownSeries.push({
          key: iso,
          label: `${label} ${d.getDate()}`,
          sublabel,
          income: inc,
          expense: exp,
          balance: inc - exp,
          count: Number(row?.count || 0),
        });
      }
    } else if (granularity === "month") {
      // Exact day-by-day for the selected month + weekly buckets inside the month
      const startD = parseISODate(bounds.startDate!);
      const endD = parseISODate(bounds.endDate!);
      const daysInMonth = endD.getDate();

      const dayRows = db
        .prepare(
          `SELECT
            date,
            COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END), 0) as income,
            COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0) as expense,
            COUNT(*) as count
          FROM transactions
          WHERE date >= ? AND date <= ?
          GROUP BY date`
        )
        .all(bounds.startDate!, bounds.endDate!) as {
        date: string;
        income: number;
        expense: number;
        count: number;
      }[];
      const map = new Map(dayRows.map((r) => [r.date, r]));

      const weeks: PeriodBreakdownRow[] = [];
      let currentWeekIdx = 0;

      for (let dayNum = 1; dayNum <= daysInMonth; dayNum++) {
        const d = new Date(startD.getFullYear(), startD.getMonth(), dayNum);
        const iso = toISODate(d);
        const row = map.get(iso);
        const inc = Number(row?.income || 0);
        const exp = Number(row?.expense || 0);
        const cnt = Number(row?.count || 0);
        const { label, sublabel } = formatShortDay(iso);

        breakdownSeries.push({
          key: iso,
          label: `${dayNum}`,
          sublabel: `${label} ${sublabel}`,
          income: inc,
          expense: exp,
          balance: inc - exp,
          count: cnt,
        });

        const weekBucket = Math.floor((dayNum - 1) / 7);
        if (!weeks[weekBucket]) {
          currentWeekIdx = weekBucket + 1;
          const wStart = weekBucket * 7 + 1;
          const wEnd = Math.min(daysInMonth, (weekBucket + 1) * 7);
          weeks[weekBucket] = {
            key: `W${currentWeekIdx}`,
            label: `Semana ${currentWeekIdx}`,
            sublabel: `Días ${wStart} al ${wEnd}`,
            income: 0,
            expense: 0,
            balance: 0,
            count: 0,
          };
        }
        weeks[weekBucket].income += inc;
        weeks[weekBucket].expense += exp;
        weeks[weekBucket].balance =
          weeks[weekBucket].income - weeks[weekBucket].expense;
        weeks[weekBucket].count += cnt;
      }
      weeklyBreakdownInMonth = weeks;
    } else {
      // All history: month-by-month
      const allMonths = db
        .prepare(
          `SELECT
            substr(date, 1, 7) as month,
            COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END), 0) as income,
            COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0) as expense,
            COUNT(*) as count
          FROM transactions
          GROUP BY substr(date, 1, 7)
          ORDER BY month ASC`
        )
        .all() as {
        month: string;
        income: number;
        expense: number;
        count: number;
      }[];
      breakdownSeries = allMonths.map((r) => {
        const inc = Number(r.income || 0);
        const exp = Number(r.expense || 0);
        return {
          key: r.month,
          label: formatMonthLabel(r.month),
          sublabel: r.month,
          income: inc,
          expense: exp,
          balance: inc - exp,
          count: Number(r.count || 0),
        };
      });
    }

    // Expense by category (with budgets)
    const expenseByCategory = db
      .prepare(
        `SELECT
          c.id as category_id,
          COALESCE(c.name, 'Sin categoría') as name,
          COALESCE(c.color, '#94a3b8') as color,
          COALESCE(c.monthly_budget, 0) as budget,
          COALESCE(SUM(t.amount), 0) as amount
        FROM transactions t
        LEFT JOIN categories c ON t.category_id = c.id
        WHERE t.type = 'expense' AND ${whereClause}
        GROUP BY c.id, c.name, c.color, c.monthly_budget
        ORDER BY amount DESC`
      )
      .all(...whereParams) as {
      category_id: number | null;
      name: string;
      color: string;
      budget: number;
      amount: number;
    }[];

    // Income by category
    const incomeByCategory = db
      .prepare(
        `SELECT
          c.id as category_id,
          COALESCE(c.name, 'Sin categoría') as name,
          COALESCE(c.color, '#10b981') as color,
          COALESCE(SUM(t.amount), 0) as amount
        FROM transactions t
        LEFT JOIN categories c ON t.category_id = c.id
        WHERE t.type = 'income' AND ${whereClause}
        GROUP BY c.id, c.name, c.color
        ORDER BY amount DESC`
      )
      .all(...whereParams) as {
      category_id: number | null;
      name: string;
      color: string;
      amount: number;
    }[];

    // Payment methods breakdown
    const paymentMethods = db
      .prepare(
        `SELECT
          t.payment_method as method,
          COALESCE(SUM(t.amount), 0) as amount,
          COUNT(*) as count
        FROM transactions t
        WHERE ${whereClause}
        GROUP BY t.payment_method
        ORDER BY amount DESC`
      )
      .all(...whereParams) as { method: string; amount: number; count: number }[];

    // Top clients
    const topClients = db
      .prepare(
        `SELECT
          cl.name as name,
          COALESCE(SUM(t.amount), 0) as amount,
          COUNT(*) as count
        FROM transactions t
        INNER JOIN clients cl ON t.client_id = cl.id
        WHERE t.type = 'income' AND ${whereClause}
        GROUP BY cl.id, cl.name
        ORDER BY amount DESC
        LIMIT 5`
      )
      .all(...whereParams) as { name: string; amount: number; count: number }[];

    // Top products/services
    const topProducts = db
      .prepare(
        `SELECT
          p.name as name,
          COALESCE(SUM(t.amount), 0) as amount,
          COALESCE(SUM(t.quantity), 0) as quantity
        FROM transactions t
        INNER JOIN products p ON t.product_id = p.id
        WHERE t.type = 'income' AND ${whereClause}
        GROUP BY p.id, p.name
        ORDER BY amount DESC
        LIMIT 5`
      )
      .all(...whereParams) as {
      name: string;
      amount: number;
      quantity: number;
    }[];

    // Goal for referenceMonth
    const goal =
      (db
        .prepare("SELECT * FROM goals WHERE month = ?")
        .get(bounds.referenceMonth) as MonthlyGoal | undefined) ?? null;

    // Month totals for referenceMonth (for accurate monthly budget tracking even in day/week view)
    const monthTotalsRow = db
      .prepare(
        `SELECT
          COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END), 0) as monthIncome,
          COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0) as monthExpense
        FROM transactions
        WHERE substr(date, 1, 7) = ?`
      )
      .get(bounds.referenceMonth) as {
      monthIncome: number;
      monthExpense: number;
    };
    const monthIncome = Number(monthTotalsRow.monthIncome || 0);
    const monthExpense = Number(monthTotalsRow.monthExpense || 0);

    // Budget alerts always evaluated against the referenceMonth
    const monthExpForAlerts = db
      .prepare(
        `SELECT
          COALESCE(c.name, 'Sin categoría') as name,
          COALESCE(c.monthly_budget, 0) as budget,
          COALESCE(SUM(t.amount), 0) as amount
        FROM transactions t
        LEFT JOIN categories c ON t.category_id = c.id
        WHERE t.type = 'expense' AND substr(t.date, 1, 7) = ?
        GROUP BY c.id, c.name, c.monthly_budget`
      )
      .all(bounds.referenceMonth) as {
      name: string;
      budget: number;
      amount: number;
    }[];

    const budgetAlerts = monthExpForAlerts
      .filter((item) => item.budget > 0 && item.amount / item.budget >= 0.8)
      .map((item) => {
        const percent = Math.round((item.amount / item.budget) * 100);
        return {
          category: item.name,
          spent: Number(item.amount),
          budget: Number(item.budget),
          percent,
          level: (percent >= 100 ? "danger" : "warning") as "warning" | "danger",
        };
      })
      .sort((a, b) => b.percent - a.percent);

    // Recent transactions for selected period
    const recentTransactions = db
      .prepare(
        `SELECT
          t.*,
          c.name as category_name,
          c.color as category_color,
          cl.name as client_name,
          p.name as product_name
        FROM transactions t
        LEFT JOIN categories c ON t.category_id = c.id
        LEFT JOIN clients cl ON t.client_id = cl.id
        LEFT JOIN products p ON t.product_id = p.id
        WHERE ${whereClause}
        ORDER BY t.date DESC, t.id DESC
        LIMIT 12`
      )
      .all(...whereParams) as unknown as Transaction[];

    // Pending receivables & payables (global across all dates so nothing is missed)
    const pendingRow = db
      .prepare(
        `SELECT
          COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END), 0) as pendingReceivable,
          COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0) as pendingPayable,
          COUNT(*) as pendingCount
        FROM transactions
        WHERE status = 'pending'`
      )
      .get() as {
      pendingReceivable: number;
      pendingPayable: number;
      pendingCount: number;
    };

    // IVA summary for selected period (19% Chile)
    const ivaRow = db
      .prepare(
        `SELECT
          COALESCE(SUM(CASE WHEN t.type = 'income' AND t.has_iva = 1 THEN t.iva_amount ELSE 0 END), 0) as ivaDebit,
          COALESCE(SUM(CASE WHEN t.type = 'expense' AND t.has_iva = 1 THEN t.iva_amount ELSE 0 END), 0) as ivaCredit
        FROM transactions t
        WHERE ${whereClause}`
      )
      .get(...whereParams) as {
      ivaDebit: number;
      ivaCredit: number;
    };
    const ivaDebit = Number(ivaRow.ivaDebit || 0);
    const ivaCredit = Number(ivaRow.ivaCredit || 0);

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
      transactionCount: Number(totals.transactionCount || 0),
      pendingReceivable: Number(pendingRow.pendingReceivable || 0),
      pendingPayable: Number(pendingRow.pendingPayable || 0),
      pendingCount: Number(pendingRow.pendingCount || 0),
      ivaDebit,
      ivaCredit,
      ivaBalance: ivaDebit - ivaCredit,
      prevIncome,
      prevExpense,
      prevBalance: prevIncome - prevExpense,
      monthlySeries,
      breakdownSeries,
      weeklyBreakdownInMonth,
      expenseByCategory,
      incomeByCategory,
      paymentMethods,
      topClients,
      topProducts,
      goal,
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
