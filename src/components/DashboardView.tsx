"use client";

import React, { useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  TrendingUp,
  TrendingDown,
  Wallet,
  Percent,
  AlertTriangle,
  Target,
  ArrowRight,
  Users,
  Package,
  CreditCard,
  CalendarRange,
  PiggyBank,
  Pencil,
  Check,
  X,
  Clock,
  Receipt,
  Sparkles,
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import type { AppSettings, DashboardStats, PeriodBreakdownRow } from "@/lib/types";
import { formatCompactCurrency, formatCurrency, formatMonthLabel } from "@/lib/format";
import {
  DockIcon,
  SPRING_DOCK,
  StaggerContainer,
  StaggerItem,
} from "./MotionPrimitives";

interface DashboardViewProps {
  stats: DashboardStats | null;
  loading: boolean;
  settings: AppSettings;
  onNavigate: (tab: string) => void;
  onQuickAdd: (type: "income" | "expense") => void;
  onRefresh: () => void;
}

function deltaPercent(current: number, previous: number): number | null {
  if (previous === 0) return current > 0 ? 100 : null;
  return Math.round(((current - previous) / Math.abs(previous)) * 100);
}

export function DashboardView({
  stats,
  loading,
  settings,
  onNavigate,
  onQuickAdd,
  onRefresh,
}: DashboardViewProps) {
  const [monthViewMode, setMonthViewMode] = useState<"weeks" | "days" | "6m">("weeks");
  const [hideZeroDays, setHideZeroDays] = useState(true);

  // Quick Budget Card state (Step 1 at top of Dashboard)
  const [editingBudget, setEditingBudget] = useState(false);
  const [initialBudgetInput, setInitialBudgetInput] = useState("");
  const [expenseLimitInput, setExpenseLimitInput] = useState("");
  const [savingBudget, setSavingBudget] = useState(false);
  const [budgetMsg, setBudgetMsg] = useState("");

  useEffect(() => {
    const ib = stats?.goal?.initial_budget || 0;
    const el = stats?.goal?.expense_limit || 0;
    setInitialBudgetInput(ib > 0 ? String(ib) : "");
    setExpenseLimitInput(el > 0 ? String(el) : "");
  }, [stats?.goal?.initial_budget, stats?.goal?.expense_limit, stats?.referenceMonth]);

  const handleSaveTopBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stats?.referenceMonth) return;
    setSavingBudget(true);
    setBudgetMsg("");
    try {
      const res = await fetch("/api/goals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          month: stats.referenceMonth,
          initial_budget: Number(initialBudgetInput || 0),
          expense_limit: Number(expenseLimitInput || 0),
        }),
      });
      if (res.ok) {
        setEditingBudget(false);
        setBudgetMsg("Presupuesto guardado");
        onRefresh();
        setTimeout(() => setBudgetMsg(""), 3000);
      }
    } finally {
      setSavingBudget(false);
    }
  };

  const fmt = (n: number) => formatCurrency(n, settings.currency, settings.locale);
  const fmtCompact = (n: number) =>
    formatCompactCurrency(n, settings.currency, settings.locale);
  const primaryColor = settings.primary_color || "#4f46e5";

  if (loading || !stats) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 rounded-2xl glass-surface border border-slate-200" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 h-80 rounded-2xl glass-surface border border-slate-200" />
          <div className="h-80 rounded-2xl glass-surface border border-slate-200" />
        </div>
      </div>
    );
  }

  const isAll = stats.granularity === "all";
  const incDelta = isAll ? null : deltaPercent(stats.totalIncome, stats.prevIncome);
  const expDelta = isAll ? null : deltaPercent(stats.totalExpense, stats.prevExpense);
  const balDelta = isAll ? null : deltaPercent(stats.netBalance, stats.prevBalance);

  const incomeGoalPct =
    stats.goal && stats.goal.income_target > 0
      ? Math.min(100, Math.round((stats.totalIncome / stats.goal.income_target) * 100))
      : 0;
  const expenseLimitPct =
    stats.goal && stats.goal.expense_limit > 0
      ? Math.round((stats.totalExpense / stats.goal.expense_limit) * 100)
      : 0;

  // Determine chart data & title according to granularity
  let chartTitle = "Flujo de Caja";
  let chartSubtitle = stats.rangeLabel;
  let chartData: { label: string; income: number; expense: number; balance: number }[] =
    stats.monthlySeries;

  if (stats.granularity === "day") {
    chartTitle = "Comparativa Diaria (Últimos 7 días)";
    chartSubtitle = `Incluyendo ${stats.rangeLabel}`;
    chartData = stats.breakdownSeries;
  } else if (stats.granularity === "week") {
    chartTitle = "Flujo Diario de la Semana";
    chartSubtitle = stats.rangeLabel;
    chartData = stats.breakdownSeries;
  } else if (stats.granularity === "month") {
    if (monthViewMode === "weeks") {
      chartTitle = "Flujo por Semana del Mes";
      chartSubtitle = stats.rangeLabel;
      chartData = stats.weeklyBreakdownInMonth || [];
    } else if (monthViewMode === "days") {
      chartTitle = "Flujo Día por Día del Mes";
      chartSubtitle = stats.rangeLabel;
      chartData = stats.breakdownSeries;
    } else {
      chartTitle = "Flujo de Caja (Últimos 6 meses)";
      chartSubtitle = "Comparativa mensual";
      chartData = stats.monthlySeries;
    }
  } else {
    chartTitle = "Flujo Mensual Histórico";
    chartSubtitle = "Todos los meses registrados";
    chartData = stats.breakdownSeries;
  }

  // Exact Breakdown Table rows
  const rawTableRows: PeriodBreakdownRow[] =
    stats.granularity === "month" && monthViewMode === "weeks"
      ? stats.weeklyBreakdownInMonth || []
      : stats.breakdownSeries;

  const tableRows =
    stats.granularity === "month" && monthViewMode === "days" && hideZeroDays
      ? rawTableRows.filter((r) => r.count > 0)
      : rawTableRows;

  const tableTitle =
    stats.granularity === "day"
      ? "Cuadre Exacto — Últimos 7 Días"
      : stats.granularity === "week"
      ? `Cuadre Exacto Día por Día — ${stats.rangeLabel}`
      : stats.granularity === "month"
      ? monthViewMode === "days"
        ? `Cuadre Exacto por Día — ${stats.rangeLabel}`
        : `Cuadre Exacto por Semana — ${stats.rangeLabel}`
      : "Cuadre Exacto por Mes — Histórico";

  const tableTotals = tableRows.reduce(
    (acc, r) => ({
      income: acc.income + r.income,
      expense: acc.expense + r.expense,
      balance: acc.balance + r.balance,
      count: acc.count + r.count,
    }),
    { income: 0, expense: 0, balance: 0, count: 0 }
  );

  const initialBudget = Number(stats.goal?.initial_budget || 0);
  const expenseLimit = Number(stats.goal?.expense_limit || 0);
  const hasBudgetConfigured = initialBudget > 0 || expenseLimit > 0;
  const showBudgetForm = !hasBudgetConfigured || editingBudget;
  const availableCash = initialBudget + stats.monthIncome - stats.monthExpense;
  const remainingExpenseLimit = expenseLimit - stats.monthExpense;
  const monthlyExpenseLimitPct =
    expenseLimit > 0 ? Math.round((stats.monthExpense / expenseLimit) * 100) : 0;

  return (
    <StaggerContainer className="space-y-6">
      {/* Step 1: Featured Initial Budget & Expense Limit Card (Top of Dashboard) */}
      <StaggerItem>
      <div className="rounded-2xl glass-surface border border-white/80 shadow-md overflow-hidden">
        <div
          className="px-5 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2"
          style={{
            background: `linear-gradient(90deg, ${primaryColor}12 0%, rgba(255,255,255,0) 70%)`,
          }}
        >
          <div className="flex items-center gap-2.5">
            <div
              className="flex h-8 w-8 items-center justify-center rounded-xl text-white shadow-xs shrink-0"
              style={{ backgroundColor: primaryColor }}
            >
              <PiggyBank className="h-4 w-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-bold text-slate-900">
                  Presupuesto Inicial y Tope de Gastos — {formatMonthLabel(stats.referenceMonth)}
                </h2>
                {!hasBudgetConfigured && (
                  <span
                    className="rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white"
                    style={{ backgroundColor: primaryColor }}
                  >
                    Paso 1
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500">
                Define con cuánto dinero partes y tu límite máximo de gastos antes de registrar movimientos
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {budgetMsg && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                <Check className="h-3.5 w-3.5" />
                {budgetMsg}
              </span>
            )}
            {hasBudgetConfigured && !editingBudget && (
              <button
                type="button"
                onClick={() => setEditingBudget(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
              >
                <Pencil className="h-3.5 w-3.5" />
                Editar presupuesto
              </button>
            )}
            {hasBudgetConfigured && editingBudget && (
              <button
                type="button"
                onClick={() => setEditingBudget(false)}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-500 hover:bg-slate-50"
              >
                <X className="h-3.5 w-3.5" />
                Cancelar
              </button>
            )}
          </div>
        </div>

        <div className="p-5">
          {showBudgetForm ? (
            <form
              onSubmit={handleSaveTopBudget}
              className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end"
            >
              <div className="md:col-span-5">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Capital / Presupuesto inicial ({settings.currency})
                </label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  placeholder="Ej: 500000 (dinero con el que partes)"
                  value={initialBudgetInput}
                  onChange={(e) => setInitialBudgetInput(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm font-semibold text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none"
                />
              </div>

              <div className="md:col-span-5">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Límite máximo de gastos del mes ({settings.currency})
                </label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  placeholder="Ej: 300000 (tope para alertas)"
                  value={expenseLimitInput}
                  onChange={(e) => setExpenseLimitInput(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm font-semibold text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none"
                />
              </div>

              <div className="md:col-span-2">
                <button
                  type="submit"
                  disabled={savingBudget}
                  style={{ backgroundColor: primaryColor }}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50 transition shadow-xs"
                >
                  <Check className="h-4 w-4" />
                  {savingBudget ? "Guardando..." : "Guardar"}
                </button>
              </div>
            </form>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Capital Inicial */}
              <div className="rounded-xl bg-slate-50 border border-slate-200/70 p-4">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Capital / Presupuesto Inicial
                </span>
                <p className="mt-1.5 text-xl font-bold text-slate-900">
                  {fmt(initialBudget)}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Base inicial de {formatMonthLabel(stats.referenceMonth)}
                </p>
              </div>

              {/* Saldo Disponible en Caja */}
              <div className="rounded-xl bg-slate-50 border border-slate-200/70 p-4">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Saldo Disponible en Caja
                </span>
                <p
                  className={`mt-1.5 text-xl font-bold ${
                    availableCash >= 0 ? "text-emerald-600" : "text-rose-600"
                  }`}
                >
                  {fmt(availableCash)}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Inicial + Ingresos ({fmt(stats.monthIncome)}) − Gastos ({fmt(stats.monthExpense)})
                </p>
              </div>

              {/* Control de Límite de Gastos */}
              <div className="rounded-xl bg-slate-50 border border-slate-200/70 p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Límite de Gastos
                  </span>
                  {expenseLimit > 0 && (
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                        monthlyExpenseLimitPct >= 100
                          ? "bg-rose-100 text-rose-700"
                          : monthlyExpenseLimitPct >= 80
                          ? "bg-amber-100 text-amber-800"
                          : "bg-emerald-100 text-emerald-700"
                      }`}
                    >
                      {monthlyExpenseLimitPct}% usado
                    </span>
                  )}
                </div>

                {expenseLimit > 0 ? (
                  <>
                    <div className="mt-1.5 flex items-baseline justify-between gap-2">
                      <p
                        className={`text-xl font-bold ${
                          remainingExpenseLimit >= 0
                            ? "text-slate-900"
                            : "text-rose-600"
                        }`}
                      >
                        {remainingExpenseLimit >= 0
                          ? fmt(remainingExpenseLimit)
                          : `-${fmt(Math.abs(remainingExpenseLimit))}`}
                      </p>
                      <span className="text-xs text-slate-500">
                        de {fmt(expenseLimit)}
                      </span>
                    </div>
                    <div className="mt-2 h-2 w-full rounded-full bg-slate-200 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          monthlyExpenseLimitPct >= 100
                            ? "bg-rose-500"
                            : monthlyExpenseLimitPct >= 80
                            ? "bg-amber-500"
                            : "bg-emerald-500"
                        }`}
                        style={{
                          width: `${Math.min(100, monthlyExpenseLimitPct)}%`,
                        }}
                      />
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      {remainingExpenseLimit >= 0
                        ? "Disponible para gastar este mes"
                        : "¡Superaste tu límite mensual!"}
                    </p>
                  </>
                ) : (
                  <p className="mt-2 text-xs text-slate-400">
                    Sin límite definido. Haz clic en &quot;Editar presupuesto&quot; para fijar un tope.
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
      </StaggerItem>

      {/* Period Indicator Banner */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-2 rounded-xl bg-white border border-slate-200/80 px-3.5 py-1.5 text-xs font-medium text-slate-600 shadow-xs">
          <CalendarRange className="h-3.5 w-3.5 text-slate-400" />
          <span>Período activo:</span>
          <strong className="text-slate-900">{stats.rangeLabel}</strong>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-xs text-slate-500">
            {stats.transactionCount} movimiento{stats.transactionCount === 1 ? "" : "s"} en este período
          </span>
          <button
            type="button"
            onClick={() => onNavigate("ai")}
            style={{ backgroundColor: primaryColor }}
            className="inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90 transition shadow-xs"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Analizar con Gemini IA
          </button>
        </div>
      </div>

      {/* Budget Alerts Banner */}
      {stats.budgetAlerts.length > 0 && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50/80 p-4">
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div className="flex items-start gap-3">
              <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-semibold text-amber-900">
                  Alertas de presupuesto del mes ({stats.budgetAlerts.length})
                </h3>
                <div className="mt-1 flex flex-wrap gap-2">
                  {stats.budgetAlerts.map((alert) => (
                    <span
                      key={alert.category}
                      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        alert.level === "danger"
                          ? "bg-rose-100 text-rose-800 border border-rose-200"
                          : "bg-amber-100 text-amber-800 border border-amber-200"
                      }`}
                    >
                      {alert.category}: {alert.percent}% ({fmt(alert.spent)} / {fmt(alert.budget)})
                    </span>
                  ))}
                </div>
              </div>
            </div>
            <button
              onClick={() => onNavigate("budgets")}
              className="text-xs font-semibold text-amber-900 hover:underline flex items-center gap-1"
            >
              Ver presupuestos <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Pending Accounts & IVA Summary Strip */}
      {(stats.pendingCount > 0 || stats.ivaDebit > 0 || stats.ivaCredit > 0) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {stats.pendingCount > 0 && (
            <div className="rounded-2xl glass-surface p-4 border border-amber-200/90 shadow-xs flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="rounded-xl bg-amber-50 p-2.5 text-amber-600">
                  <Clock className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-amber-800">
                    Cuentas Pendientes ({stats.pendingCount})
                  </p>
                  <div className="mt-0.5 flex flex-wrap items-center gap-3 text-xs">
                    <span className="text-emerald-700 font-semibold">
                      Por cobrar: {fmt(stats.pendingReceivable)}
                    </span>
                    <span className="text-rose-700 font-semibold">
                      Por pagar: {fmt(stats.pendingPayable)}
                    </span>
                  </div>
                </div>
              </div>
              <button
                onClick={() => onNavigate("transactions")}
                className="text-xs font-semibold text-amber-800 hover:underline inline-flex items-center gap-1"
              >
                Gestionar <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {(stats.ivaDebit > 0 || stats.ivaCredit > 0) && (
            <div className="rounded-2xl glass-surface p-4 border border-indigo-200/80 shadow-xs flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="rounded-xl bg-indigo-50 p-2.5 text-indigo-600">
                  <Receipt className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-indigo-800">
                    Estimación IVA 19% ({stats.rangeLabel})
                  </p>
                  <div className="mt-0.5 flex flex-wrap items-center gap-3 text-xs">
                    <span className="text-slate-600">
                      Débito: <strong>{fmt(stats.ivaDebit)}</strong>
                    </span>
                    <span className="text-slate-600">
                      Crédito: <strong>{fmt(stats.ivaCredit)}</strong>
                    </span>
                    <span
                      className={`font-bold ${
                        stats.ivaBalance > 0 ? "text-rose-700" : "text-emerald-700"
                      }`}
                    >
                      {stats.ivaBalance > 0
                        ? `A pagar: ${fmt(stats.ivaBalance)}`
                        : `Remanente: ${fmt(Math.abs(stats.ivaBalance))}`}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* KPI Cards (Expressive Glass + Stagger + Hover Lift + Dock Magnification) */}
      <StaggerItem>
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <motion.div
          whileHover={{ y: -4, scale: 1.015 }}
          transition={SPRING_DOCK}
          className="rounded-2xl glass-surface p-5 border border-white/80 shadow-sm hover:shadow-md transition-shadow"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Ingresos
            </span>
            <DockIcon scale={1.32}>
              <div className="rounded-xl bg-emerald-500/15 p-2.5 text-emerald-600 shadow-xs">
                <TrendingUp className="h-4 w-4" />
              </div>
            </DockIcon>
          </div>
          <p className="mt-3 text-2xl font-bold text-slate-900">
            {fmt(stats.totalIncome)}
          </p>
          <div className="mt-1 flex items-center justify-between text-xs">
            {incDelta !== null ? (
              <span
                className={`font-medium ${
                  incDelta >= 0 ? "text-emerald-600" : "text-rose-600"
                }`}
              >
                {incDelta >= 0 ? "+" : ""}
                {incDelta}% {stats.comparisonLabel}
              </span>
            ) : (
              <span className="text-slate-400">{stats.comparisonLabel}</span>
            )}
          </div>
        </motion.div>

        <motion.div
          whileHover={{ y: -4, scale: 1.015 }}
          transition={SPRING_DOCK}
          className="rounded-2xl glass-surface p-5 border border-white/80 shadow-sm hover:shadow-md transition-shadow"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Gastos
            </span>
            <DockIcon scale={1.32}>
              <div className="rounded-xl bg-rose-500/15 p-2.5 text-rose-600 shadow-xs">
                <TrendingDown className="h-4 w-4" />
              </div>
            </DockIcon>
          </div>
          <p className="mt-3 text-2xl font-bold text-slate-900">
            {fmt(stats.totalExpense)}
          </p>
          <div className="mt-1 flex items-center justify-between text-xs">
            {expDelta !== null ? (
              <span
                className={`font-medium ${
                  expDelta <= 0 ? "text-emerald-600" : "text-rose-600"
                }`}
              >
                {expDelta >= 0 ? "+" : ""}
                {expDelta}% {stats.comparisonLabel}
              </span>
            ) : (
              <span className="text-slate-400">{stats.comparisonLabel}</span>
            )}
          </div>
        </motion.div>

        <motion.div
          whileHover={{ y: -4, scale: 1.015 }}
          transition={SPRING_DOCK}
          className="rounded-2xl glass-surface p-5 border border-white/80 shadow-sm hover:shadow-md transition-shadow"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Balance Neto
            </span>
            <DockIcon scale={1.32}>
              <div className="rounded-xl bg-indigo-500/15 p-2.5 text-indigo-600 shadow-xs">
                <Wallet className="h-4 w-4" />
              </div>
            </DockIcon>
          </div>
          <p
            className={`mt-3 text-2xl font-bold ${
              stats.netBalance >= 0 ? "text-slate-900" : "text-rose-600"
            }`}
          >
            {fmt(stats.netBalance)}
          </p>
          <div className="mt-1 flex items-center justify-between text-xs">
            {balDelta !== null ? (
              <span
                className={`font-medium ${
                  balDelta >= 0 ? "text-emerald-600" : "text-rose-600"
                }`}
              >
                {balDelta >= 0 ? "+" : ""}
                {balDelta}% {stats.comparisonLabel}
              </span>
            ) : (
              <span className="text-slate-400">
                {stats.transactionCount} movimientos
              </span>
            )}
          </div>
        </motion.div>

        <motion.div
          whileHover={{ y: -4, scale: 1.015 }}
          transition={SPRING_DOCK}
          className="rounded-2xl glass-surface p-5 border border-white/80 shadow-sm hover:shadow-md transition-shadow"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Margen de Ganancia
            </span>
            <DockIcon scale={1.32}>
              <div className="rounded-xl bg-violet-500/15 p-2.5 text-violet-600 shadow-xs">
                <Percent className="h-4 w-4" />
              </div>
            </DockIcon>
          </div>
          <p
            className={`mt-3 text-2xl font-bold ${
              stats.profitMargin >= 20
                ? "text-emerald-600"
                : stats.profitMargin >= 0
                ? "text-amber-600"
                : "text-rose-600"
            }`}
          >
            {stats.profitMargin}%
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {stats.transactionCount} movimientos registrados
          </p>
        </motion.div>
      </div>
      </StaggerItem>

      {/* Main Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Dynamic Flow Bar Chart */}
        <div className="lg:col-span-2 rounded-2xl glass-surface p-5 border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between gap-3 flex-wrap mb-4">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                {chartTitle}
              </h3>
              <p className="text-xs text-slate-500">{chartSubtitle}</p>
            </div>
            {stats.granularity === "month" && (
              <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setMonthViewMode("weeks")}
                  className={`rounded-md px-2.5 py-1 font-medium transition ${
                    monthViewMode === "weeks"
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  Por semana
                </button>
                <button
                  type="button"
                  onClick={() => setMonthViewMode("days")}
                  className={`rounded-md px-2.5 py-1 font-medium transition ${
                    monthViewMode === "days"
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  Por día
                </button>
                <button
                  type="button"
                  onClick={() => setMonthViewMode("6m")}
                  className={`rounded-md px-2.5 py-1 font-medium transition ${
                    monthViewMode === "6m"
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  6 meses
                </button>
              </div>
            )}
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={chartData}
                margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: "#64748b" }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tickFormatter={fmtCompact}
                  tick={{ fontSize: 11, fill: "#64748b" }}
                  axisLine={false}
                  tickLine={false}
                  width={60}
                />
                <Tooltip
                  formatter={(value) => fmt(Number(value ?? 0))}
                  contentStyle={{
                    borderRadius: "12px",
                    border: "1px solid #e2e8f0",
                    boxShadow: "0 4px 12px rgba(15,23,42,0.08)",
                  }}
                />
                <Legend wrapperStyle={{ fontSize: "12px" }} />
                <Bar
                  dataKey="income"
                  name="Ingresos"
                  fill="#10b981"
                  radius={[5, 5, 0, 0]}
                  maxBarSize={32}
                />
                <Bar
                  dataKey="expense"
                  name="Gastos"
                  fill="#f43f5e"
                  radius={[5, 5, 0, 0]}
                  maxBarSize={32}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Expense Breakdown Donut */}
        <div className="rounded-2xl glass-surface p-5 border border-slate-200/80 shadow-xs flex flex-col">
          <div className="mb-3">
            <h3 className="text-base font-semibold text-slate-900">
              Gastos por Categoría
            </h3>
            <p className="text-xs text-slate-500">{stats.rangeLabel}</p>
          </div>
          {stats.expenseByCategory.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-10 text-slate-400">
              <p className="text-sm">Sin gastos en este período</p>
              <button
                onClick={() => onQuickAdd("expense")}
                className="mt-2 text-xs font-semibold text-indigo-600 hover:underline"
              >
                Registrar gasto
              </button>
            </div>
          ) : (
            <>
              <div className="h-48 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={stats.expenseByCategory}
                      dataKey="amount"
                      nameKey="name"
                      innerRadius={52}
                      outerRadius={78}
                      paddingAngle={3}
                    >
                      {stats.expenseByCategory.map((entry, idx) => (
                        <Cell key={idx} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(value) => fmt(Number(value ?? 0))} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-2 space-y-2 overflow-y-auto max-h-32 pr-1">
                {stats.expenseByCategory.map((cat) => {
                  const pct =
                    stats.totalExpense > 0
                      ? Math.round((cat.amount / stats.totalExpense) * 100)
                      : 0;
                  return (
                    <div
                      key={cat.name}
                      className="flex items-center justify-between text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="h-2.5 w-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: cat.color }}
                        />
                        <span className="truncate text-slate-700">{cat.name}</span>
                      </div>
                      <span className="font-semibold text-slate-900 shrink-0 ml-2">
                        {fmt(cat.amount)}{" "}
                        <span className="text-slate-400 font-normal">({pct}%)</span>
                      </span>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Exact Period Breakdown Table */}
      <div className="rounded-2xl glass-surface border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="flex items-center justify-between flex-wrap gap-2 px-5 py-4 border-b border-slate-100">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">{tableTitle}</h3>
            <p className="text-xs text-slate-500">
              Detalle exacto de ingresos, gastos y balance neto
            </p>
          </div>
          {stats.granularity === "month" && monthViewMode === "days" && (
            <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={hideZeroDays}
                onChange={(e) => setHideZeroDays(e.target.checked)}
                className="rounded"
              />
              Solo días con movimientos
            </label>
          )}
        </div>

        {tableRows.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-400">
            No hay movimientos registrados para desglosar en este período.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="bg-slate-50/80 text-xs uppercase text-slate-500 border-b border-slate-100">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">Período</th>
                  <th className="px-4 py-2.5 font-semibold text-center">Movs.</th>
                  <th className="px-4 py-2.5 font-semibold text-right">Ingresos</th>
                  <th className="px-4 py-2.5 font-semibold text-right">Gastos</th>
                  <th className="px-4 py-2.5 font-semibold text-right">Balance Neto</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {tableRows.map((row) => {
                  const isCurrentSelectedDay =
                    stats.granularity === "day" && row.key === stats.startDate;
                  return (
                    <tr
                      key={row.key}
                      className={`${
                        isCurrentSelectedDay
                          ? "bg-indigo-50/60 font-semibold"
                          : "hover:bg-slate-50/60"
                      }`}
                    >
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <span className="font-medium text-slate-900">
                          {row.sublabel ? `${row.label} · ${row.sublabel}` : row.label}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-center text-slate-500">
                        {row.count}
                      </td>
                      <td className="px-4 py-2.5 text-right text-emerald-600 font-medium whitespace-nowrap">
                        {fmt(row.income)}
                      </td>
                      <td className="px-4 py-2.5 text-right text-rose-600 font-medium whitespace-nowrap">
                        {fmt(row.expense)}
                      </td>
                      <td
                        className={`px-4 py-2.5 text-right font-semibold whitespace-nowrap ${
                          row.balance >= 0 ? "text-slate-900" : "text-rose-600"
                        }`}
                      >
                        {fmt(row.balance)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot className="bg-slate-50 border-t border-slate-200 font-bold text-slate-900">
                <tr>
                  <td className="px-4 py-3">TOTAL</td>
                  <td className="px-4 py-3 text-center">{tableTotals.count}</td>
                  <td className="px-4 py-3 text-right text-emerald-700 whitespace-nowrap">
                    {fmt(tableTotals.income)}
                  </td>
                  <td className="px-4 py-3 text-right text-rose-700 whitespace-nowrap">
                    {fmt(tableTotals.expense)}
                  </td>
                  <td
                    className={`px-4 py-3 text-right whitespace-nowrap ${
                      tableTotals.balance >= 0 ? "text-slate-900" : "text-rose-700"
                    }`}
                  >
                    {fmt(tableTotals.balance)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>

      {/* Goal Progress + Top Clients / Products / Payment Methods */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Monthly Goal Summary */}
        <div className="rounded-2xl glass-surface p-5 border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Target className="h-4 w-4 text-indigo-600" />
              <h3 className="text-sm font-semibold text-slate-900">
                Meta del Mes
              </h3>
            </div>
            <button
              onClick={() => onNavigate("budgets")}
              className="text-xs font-medium text-indigo-600 hover:underline"
            >
              Configurar
            </button>
          </div>

          {stats.goal ? (
            <div className="space-y-4">
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-600">Meta de ingresos</span>
                  <span className="font-semibold text-slate-900">
                    {incomeGoalPct}%
                  </span>
                </div>
                <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-emerald-500 transition-all"
                    style={{ width: `${Math.min(100, incomeGoalPct)}%` }}
                  />
                </div>
                <p className="mt-1 text-[11px] text-slate-500">
                  {fmt(stats.totalIncome)} de {fmt(stats.goal.income_target)}
                </p>
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-600">Tope de gastos</span>
                  <span
                    className={`font-semibold ${
                      expenseLimitPct >= 100
                        ? "text-rose-600"
                        : expenseLimitPct >= 80
                        ? "text-amber-600"
                        : "text-slate-900"
                    }`}
                  >
                    {expenseLimitPct}%
                  </span>
                </div>
                <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${
                      expenseLimitPct >= 100
                        ? "bg-rose-500"
                        : expenseLimitPct >= 80
                        ? "bg-amber-500"
                        : "bg-indigo-500"
                    }`}
                    style={{ width: `${Math.min(100, expenseLimitPct)}%` }}
                  />
                </div>
                <p className="mt-1 text-[11px] text-slate-500">
                  {fmt(stats.totalExpense)} de {fmt(stats.goal.expense_limit)}
                </p>
              </div>

              {stats.goal.notes && (
                <p className="rounded-xl bg-slate-50 p-2.5 text-xs text-slate-600 border border-slate-100">
                  {stats.goal.notes}
                </p>
              )}
            </div>
          ) : (
            <div className="py-6 text-center text-slate-400">
              <p className="text-xs">No has definido una meta para este mes.</p>
              <button
                onClick={() => onNavigate("budgets")}
                className="mt-2 rounded-lg bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
              >
                Crear meta mensual
              </button>
            </div>
          )}
        </div>

        {/* Top Clients & Products */}
        <div className="rounded-2xl glass-surface p-5 border border-slate-200/80 shadow-xs space-y-4">
          <div>
            <div className="flex items-center gap-2 mb-2.5">
              <Users className="h-4 w-4 text-emerald-600" />
              <h3 className="text-sm font-semibold text-slate-900">
                Mejores Clientes
              </h3>
            </div>
            {stats.topClients.length === 0 ? (
              <p className="text-xs text-slate-400">Sin clientes asociados aún.</p>
            ) : (
              <div className="space-y-2">
                {stats.topClients.map((c) => (
                  <div
                    key={c.name}
                    className="flex items-center justify-between text-xs"
                  >
                    <span className="text-slate-700 truncate">{c.name}</span>
                    <span className="font-semibold text-slate-900">
                      {fmt(c.amount)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="border-t border-slate-100 pt-3">
            <div className="flex items-center gap-2 mb-2.5">
              <Package className="h-4 w-4 text-indigo-600" />
              <h3 className="text-sm font-semibold text-slate-900">
                Top Productos / Servicios
              </h3>
            </div>
            {stats.topProducts.length === 0 ? (
              <p className="text-xs text-slate-400">Sin productos vendidos aún.</p>
            ) : (
              <div className="space-y-2">
                {stats.topProducts.map((p) => (
                  <div
                    key={p.name}
                    className="flex items-center justify-between text-xs"
                  >
                    <span className="text-slate-700 truncate">
                      {p.name}{" "}
                      <span className="text-slate-400">({p.quantity} u.)</span>
                    </span>
                    <span className="font-semibold text-slate-900">
                      {fmt(p.amount)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Payment Methods */}
        <div className="rounded-2xl glass-surface p-5 border border-slate-200/80 shadow-xs">
          <div className="flex items-center gap-2 mb-4">
            <CreditCard className="h-4 w-4 text-violet-600" />
            <h3 className="text-sm font-semibold text-slate-900">
              Métodos de Pago
            </h3>
          </div>
          {stats.paymentMethods.length === 0 ? (
            <p className="text-xs text-slate-400">Sin movimientos registrados.</p>
          ) : (
            <div className="space-y-3">
              {stats.paymentMethods.map((pm) => {
                const totalAll = stats.paymentMethods.reduce(
                  (acc, x) => acc + x.amount,
                  0
                );
                const pct =
                  totalAll > 0 ? Math.round((pm.amount / totalAll) * 100) : 0;
                return (
                  <div key={pm.method}>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="text-slate-700 font-medium">
                        {pm.method}{" "}
                        <span className="text-slate-400 font-normal">
                          ({pm.count})
                        </span>
                      </span>
                      <span className="font-semibold text-slate-900">
                        {fmt(pm.amount)}
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-violet-500"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Recent Transactions */}
      <div className="rounded-2xl glass-surface border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
          <h3 className="text-sm font-semibold text-slate-900">
            Movimientos del Período ({stats.rangeLabel})
          </h3>
          <button
            onClick={() => onNavigate("transactions")}
            className="text-xs font-semibold text-indigo-600 hover:underline flex items-center gap-1"
          >
            Ver todos <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
        {stats.recentTransactions.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-400">
            No hay movimientos en este período.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {stats.recentTransactions.map((tx) => (
              <div
                key={tx.id}
                className="flex items-center justify-between px-5 py-3 hover:bg-slate-50/70 transition"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className="h-2.5 w-2.5 rounded-full shrink-0"
                    style={{
                      backgroundColor:
                        tx.category_color ||
                        (tx.type === "income" ? "#10b981" : "#f43f5e"),
                    }}
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 truncate">
                      {tx.description || tx.category_name || "Movimiento"}
                    </p>
                    <p className="text-xs text-slate-500 truncate">
                      {tx.date} · {tx.category_name || "Sin categoría"} ·{" "}
                      {tx.payment_method}
                      {tx.client_name ? ` · ${tx.client_name}` : ""}
                    </p>
                  </div>
                </div>
                <span
                  className={`text-sm font-semibold shrink-0 ml-4 ${
                    tx.type === "income" ? "text-emerald-600" : "text-rose-600"
                  }`}
                >
                  {tx.type === "income" ? "+" : "-"}
                  {fmt(tx.amount)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </StaggerContainer>
  );
}
