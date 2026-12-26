"use client";

import React, { useEffect, useState } from "react";
import {
  Target,
  AlertTriangle,
  CheckCircle2,
  Plus,
  Trash2,
  Save,
} from "lucide-react";
import type { AppSettings, Category, DashboardStats } from "@/lib/types";
import { formatCurrency, formatMonthLabel, getCurrentMonth } from "@/lib/format";

interface BudgetsViewProps {
  selectedMonth: string;
  stats: DashboardStats | null;
  categories: Category[];
  settings: AppSettings;
  onRefresh: () => void;
}

const PRESET_COLORS = [
  "#10b981",
  "#06b6d4",
  "#3b82f6",
  "#6366f1",
  "#8b5cf6",
  "#ec4899",
  "#f43f5e",
  "#f97316",
  "#eab308",
  "#64748b",
];

export function BudgetsView({
  selectedMonth,
  stats,
  categories,
  settings,
  onRefresh,
}: BudgetsViewProps) {
  const activeMonth = selectedMonth === "all" ? getCurrentMonth() : selectedMonth;
  const fmt = (n: number) => formatCurrency(n, settings.currency, settings.locale);

  const [initialBudget, setInitialBudget] = useState("");
  const [incomeTarget, setIncomeTarget] = useState("");
  const [expenseLimit, setExpenseLimit] = useState("");
  const [savingsTarget, setSavingsTarget] = useState("");
  const [goalNotes, setGoalNotes] = useState("");
  const [savingGoal, setSavingGoal] = useState(false);
  const [goalSavedMsg, setGoalSavedMsg] = useState("");

  // Category budgets local edits
  const [budgetEdits, setBudgetEdits] = useState<Record<number, string>>({});
  const [newCatName, setNewCatName] = useState("");
  const [newCatType, setNewCatType] = useState<"income" | "expense">("expense");
  const [newCatColor, setNewCatColor] = useState("#6366f1");
  const [newCatBudget, setNewCatBudget] = useState("");

  useEffect(() => {
    if (stats?.goal) {
      setInitialBudget(String(stats.goal.initial_budget || ""));
      setIncomeTarget(String(stats.goal.income_target || ""));
      setExpenseLimit(String(stats.goal.expense_limit || ""));
      setSavingsTarget(String(stats.goal.savings_target || ""));
      setGoalNotes(stats.goal.notes || "");
    } else {
      setInitialBudget("");
      setIncomeTarget("");
      setExpenseLimit("");
      setSavingsTarget("");
      setGoalNotes("");
    }
  }, [stats?.goal, activeMonth]);

  useEffect(() => {
    const map: Record<number, string> = {};
    for (const c of categories) {
      map[c.id] = String(c.monthly_budget || 0);
    }
    setBudgetEdits(map);
  }, [categories]);

  const handleSaveGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingGoal(true);
    setGoalSavedMsg("");
    try {
      await fetch("/api/goals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          month: activeMonth,
          initial_budget: Number(initialBudget || 0),
          income_target: Number(incomeTarget || 0),
          expense_limit: Number(expenseLimit || 0),
          savings_target: Number(savingsTarget || 0),
          notes: goalNotes,
        }),
      });
      setGoalSavedMsg("Meta guardada correctamente");
      onRefresh();
      setTimeout(() => setGoalSavedMsg(""), 3000);
    } finally {
      setSavingGoal(false);
    }
  };

  const handleSaveCategoryBudget = async (catId: number) => {
    const val = Number(budgetEdits[catId] || 0);
    await fetch(`/api/categories/${catId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ monthly_budget: val }),
    });
    onRefresh();
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    await fetch("/api/categories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: newCatName.trim(),
        type: newCatType,
        color: newCatColor,
        monthly_budget: newCatType === "expense" ? Number(newCatBudget || 0) : 0,
      }),
    });
    setNewCatName("");
    setNewCatBudget("");
    onRefresh();
  };

  const handleDeleteCategory = async (id: number) => {
    if (!confirm("¿Eliminar esta categoría? Los movimientos existentes se conservarán sin categoría."))
      return;
    await fetch(`/api/categories/${id}`, { method: "DELETE" });
    onRefresh();
  };

  const expenseCategories = categories.filter((c) => c.type === "expense");
  const incomeCategories = categories.filter((c) => c.type === "income");

  const spentByCat = new Map<number | null, number>();
  for (const item of stats?.expenseByCategory || []) {
    spentByCat.set(item.category_id, item.amount);
  }

  return (
    <div className="space-y-6">
      {/* Monthly Goal Form */}
      <div className="rounded-2xl glass-surface p-6 border border-slate-200/80 shadow-xs">
        <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <div className="rounded-xl bg-indigo-50 p-2 text-indigo-600">
              <Target className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Metas Mensuales — {formatMonthLabel(activeMonth)}
              </h2>
              <p className="text-xs text-slate-500">
                Define tus objetivos de ingresos, tope de gastos y ahorro neto
              </p>
            </div>
          </div>
          {goalSavedMsg && (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 bg-emerald-50 px-3 py-1 rounded-full">
              <CheckCircle2 className="h-3.5 w-3.5" />
              {goalSavedMsg}
            </span>
          )}
        </div>

        <form onSubmit={handleSaveGoal} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Capital / Presupuesto Inicial
              </label>
              <input
                type="number"
                min="0"
                placeholder="Ej: 500000"
                value={initialBudget}
                onChange={(e) => setInitialBudget(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Meta de Ingresos
              </label>
              <input
                type="number"
                min="0"
                placeholder="Ej: 2200000"
                value={incomeTarget}
                onChange={(e) => setIncomeTarget(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Tope Máximo de Gastos
              </label>
              <input
                type="number"
                min="0"
                placeholder="Ej: 1200000"
                value={expenseLimit}
                onChange={(e) => setExpenseLimit(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Meta de Ahorro / Utilidad Neta
              </label>
              <input
                type="number"
                min="0"
                placeholder="Ej: 800000"
                value={savingsTarget}
                onChange={(e) => setSavingsTarget(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-end">
            <div className="flex-1">
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Notas del mes
              </label>
              <input
                type="text"
                placeholder="Ej: Priorizar campaña de redes y reducir costos de envío"
                value={goalNotes}
                onChange={(e) => setGoalNotes(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={savingGoal}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-700 transition disabled:opacity-60"
            >
              <Save className="h-4 w-4" />
              {savingGoal ? "Guardando..." : "Guardar meta"}
            </button>
          </div>
        </form>
      </div>

      {/* Category Budgets with Alerts */}
      <div className="rounded-2xl glass-surface p-6 border border-slate-200/80 shadow-xs space-y-4">
        <div>
          <h3 className="text-base font-semibold text-slate-900">
            Presupuestos por Categoría de Gasto
          </h3>
          <p className="text-xs text-slate-500">
            Recibirás una alerta automática en el Dashboard al superar el 80% o el 100% del tope mensual
          </p>
        </div>

        <div className="space-y-3">
          {expenseCategories.map((cat) => {
            const spent = spentByCat.get(cat.id) || 0;
            const budget = cat.monthly_budget || 0;
            const pct = budget > 0 ? Math.round((spent / budget) * 100) : 0;
            const isDanger = budget > 0 && pct >= 100;
            const isWarning = budget > 0 && pct >= 80 && pct < 100;

            return (
              <div
                key={cat.id}
                className="rounded-xl border border-slate-100 bg-slate-50/60 p-4 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <span
                      className="h-3 w-3 rounded-full"
                      style={{ backgroundColor: cat.color }}
                    />
                    <span className="text-sm font-semibold text-slate-900">
                      {cat.name}
                    </span>
                    {isDanger && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-semibold text-rose-700">
                        <AlertTriangle className="h-3 w-3" /> Excedido ({pct}%)
                      </span>
                    )}
                    {isWarning && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                        <AlertTriangle className="h-3 w-3" /> Alerta ({pct}%)
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="text-xs text-slate-500">Tope mensual:</span>
                    <input
                      type="number"
                      min="0"
                      value={budgetEdits[cat.id] ?? "0"}
                      onChange={(e) =>
                        setBudgetEdits((prev) => ({
                          ...prev,
                          [cat.id]: e.target.value,
                        }))
                      }
                      className="w-28 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold focus:border-indigo-500 focus:outline-none"
                    />
                    <button
                      onClick={() => handleSaveCategoryBudget(cat.id)}
                      className="rounded-lg bg-slate-900 px-2.5 py-1 text-xs font-medium text-white hover:bg-slate-800"
                    >
                      Guardar
                    </button>
                    <button
                      onClick={() => handleDeleteCategory(cat.id)}
                      className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      title="Eliminar categoría"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {budget > 0 && (
                  <div>
                    <div className="h-2 rounded-full bg-slate-200/80 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          isDanger
                            ? "bg-rose-500"
                            : isWarning
                            ? "bg-amber-500"
                            : "bg-emerald-500"
                        }`}
                        style={{ width: `${Math.min(100, pct)}%` }}
                      />
                    </div>
                    <div className="mt-1 flex justify-between text-[11px] text-slate-500">
                      <span>Gastado: {fmt(spent)}</span>
                      <span>
                        Disponible: {fmt(Math.max(0, budget - spent))}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Add Category & Income Categories */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl glass-surface p-6 border border-slate-200/80 shadow-xs">
          <h3 className="text-sm font-semibold text-slate-900 mb-3">
            Nueva Categoría
          </h3>
          <form onSubmit={handleCreateCategory} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                required
                placeholder="Nombre de categoría"
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
              <select
                value={newCatType}
                onChange={(e) =>
                  setNewCatType(e.target.value as "income" | "expense")
                }
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              >
                <option value="expense">Gasto</option>
                <option value="income">Ingreso</option>
              </select>
            </div>
            {newCatType === "expense" && (
              <input
                type="number"
                min="0"
                placeholder="Presupuesto mensual (opcional)"
                value={newCatBudget}
                onChange={(e) => setNewCatBudget(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            )}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 flex-wrap">
                {PRESET_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setNewCatColor(c)}
                    className={`h-6 w-6 rounded-full transition ${
                      newCatColor === c ? "ring-2 ring-offset-2 ring-slate-900" : ""
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                <Plus className="h-3.5 w-3.5" />
                Crear
              </button>
            </div>
          </form>
        </div>

        <div className="rounded-2xl glass-surface p-6 border border-slate-200/80 shadow-xs">
          <h3 className="text-sm font-semibold text-slate-900 mb-3">
            Categorías de Ingresos ({incomeCategories.length})
          </h3>
          <div className="space-y-2">
            {incomeCategories.map((cat) => (
              <div
                key={cat.id}
                className="flex items-center justify-between rounded-xl border border-slate-100 px-3.5 py-2.5"
              >
                <div className="flex items-center gap-2.5">
                  <span
                    className="h-3 w-3 rounded-full"
                    style={{ backgroundColor: cat.color }}
                  />
                  <span className="text-sm font-medium text-slate-800">
                    {cat.name}
                  </span>
                </div>
                <button
                  onClick={() => handleDeleteCategory(cat.id)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  title="Eliminar"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
