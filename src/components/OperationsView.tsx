"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Calculator,
  Repeat,
  CheckCircle2,
  AlertTriangle,
  Plus,
  Trash2,
  Play,
  Pause,
  CalendarCheck,
  Banknote,
  Landmark,
} from "lucide-react";
import type {
  AppSettings,
  CashClosing,
  Category,
  PaymentMethodItem,
  RecurringItem,
  TransactionType,
} from "@/lib/types";
import { formatCurrency, formatMonthLabel, getTodayISO } from "@/lib/format";
import { DockIcon, SPRING_SNAPPY } from "./MotionPrimitives";

interface OperationsViewProps {
  activeMonth: string;
  anchorDate: string;
  categories: Category[];
  paymentMethods: PaymentMethodItem[];
  settings: AppSettings;
  onRefresh: () => void;
}

interface ClosingPayload {
  date: string;
  summary: {
    cashIncome: number;
    cashExpense: number;
    expectedCash: number;
    bankIncome: number;
    bankExpense: number;
    expectedBank: number;
    txCount: number;
  };
  existing: CashClosing | null;
  history: CashClosing[];
}

export function OperationsView({
  activeMonth,
  anchorDate,
  categories,
  paymentMethods,
  settings,
  onRefresh,
}: OperationsViewProps) {
  const fmt = (n: number) => formatCurrency(n, settings.currency, settings.locale);
  const primaryColor = settings.primary_color || "#4f46e5";

  const [subTab, setSubTab] = useState<"closing" | "recurring">("closing");

  // --- Cash Closing State ---
  const [closingDate, setClosingDate] = useState(anchorDate || getTodayISO());
  const [closingData, setClosingData] = useState<ClosingPayload | null>(null);
  const [actualCash, setActualCash] = useState("");
  const [actualBank, setActualBank] = useState("");
  const [closingNotes, setClosingNotes] = useState("");
  const [savingClosing, setSavingClosing] = useState(false);
  const [closingMsg, setClosingMsg] = useState("");

  // --- Recurring Items State ---
  const [recurring, setRecurring] = useState<RecurringItem[]>([]);
  const [recName, setRecName] = useState("");
  const [recType, setRecType] = useState<TransactionType>("expense");
  const [recAmount, setRecAmount] = useState("");
  const [recCategoryId, setRecCategoryId] = useState("");
  const [recPaymentMethod, setRecPaymentMethod] = useState(
    paymentMethods[0]?.name || "Transferencia"
  );
  const [recDay, setRecDay] = useState("1");
  const [recNotes, setRecNotes] = useState("");
  const [savingRec, setSavingRec] = useState(false);
  const [applyingRec, setApplyingRec] = useState(false);
  const [recMsg, setRecMsg] = useState("");

  const loadClosing = useCallback(async (dateStr: string) => {
    const res = await fetch(`/api/cash-closing?date=${encodeURIComponent(dateStr)}`);
    if (res.ok) {
      const data: ClosingPayload = await res.json();
      setClosingData(data);
      if (data.existing) {
        setActualCash(String(data.existing.actual_cash));
        setActualBank(String(data.existing.actual_bank));
        setClosingNotes(data.existing.notes || "");
      } else {
        setActualCash(String(data.summary.expectedCash));
        setActualBank(String(data.summary.expectedBank));
        setClosingNotes("");
      }
    }
  }, []);

  const loadRecurring = useCallback(async () => {
    const res = await fetch("/api/recurring");
    if (res.ok) {
      setRecurring(await res.json());
    }
  }, []);

  useEffect(() => {
    loadClosing(closingDate);
  }, [closingDate, loadClosing]);

  useEffect(() => {
    loadRecurring();
  }, [loadRecurring]);

  const handleSaveClosing = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!closingData) return;
    setSavingClosing(true);
    setClosingMsg("");
    try {
      const res = await fetch("/api/cash-closing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date: closingDate,
          expected_cash: closingData.summary.expectedCash,
          actual_cash: Number(actualCash || 0),
          expected_bank: closingData.summary.expectedBank,
          actual_bank: Number(actualBank || 0),
          notes: closingNotes,
        }),
      });
      if (res.ok) {
        setClosingMsg("Cierre de caja guardado correctamente");
        await loadClosing(closingDate);
        setTimeout(() => setClosingMsg(""), 3000);
      }
    } finally {
      setSavingClosing(false);
    }
  };

  const handleAddRecurring = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recName.trim() || Number(recAmount) <= 0) return;
    setSavingRec(true);
    try {
      const res = await fetch("/api/recurring", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: recName.trim(),
          type: recType,
          amount: Number(recAmount),
          category_id: recCategoryId ? Number(recCategoryId) : null,
          payment_method: recPaymentMethod,
          day_of_month: Number(recDay || 1),
          notes: recNotes.trim(),
        }),
      });
      if (res.ok) {
        setRecName("");
        setRecAmount("");
        setRecNotes("");
        await loadRecurring();
      }
    } finally {
      setSavingRec(false);
    }
  };

  const handleToggleRecurring = async (item: RecurringItem) => {
    await fetch(`/api/recurring/${item.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ active: item.active ? 0 : 1 }),
    });
    await loadRecurring();
  };

  const handleDeleteRecurring = async (id: number) => {
    if (!confirm("¿Eliminar este movimiento fijo?")) return;
    await fetch(`/api/recurring/${id}`, { method: "DELETE" });
    await loadRecurring();
  };

  const handleApplyRecurring = async (status: "paid" | "pending") => {
    setApplyingRec(true);
    setRecMsg("");
    try {
      const res = await fetch("/api/recurring/apply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ month: activeMonth, status }),
      });
      if (res.ok) {
        const data = await res.json();
        setRecMsg(
          data.applied > 0
            ? `Se cargaron ${data.applied} movimiento(s) fijo(s) en ${formatMonthLabel(activeMonth)}.`
            : `Todos los movimientos fijos activos ya estaban cargados en ${formatMonthLabel(activeMonth)}.`
        );
        await loadRecurring();
        onRefresh();
        setTimeout(() => setRecMsg(""), 4000);
      }
    } finally {
      setApplyingRec(false);
    }
  };

  const expectedCash = closingData?.summary.expectedCash ?? 0;
  const expectedBank = closingData?.summary.expectedBank ?? 0;
  const cashDiff = Number(actualCash || 0) - expectedCash;
  const bankDiff = Number(actualBank || 0) - expectedBank;
  const totalDiff = cashDiff + bankDiff;

  const activeFixedExpenses = recurring
    .filter((r) => r.active && r.type === "expense")
    .reduce((acc, r) => acc + r.amount, 0);
  const activeFixedIncomes = recurring
    .filter((r) => r.active && r.type === "income")
    .reduce((acc, r) => acc + r.amount, 0);
  const pendingToApplyCount = recurring.filter(
    (r) => r.active && r.last_applied_month !== activeMonth
  ).length;

  const filteredCategories = categories.filter((c) => c.type === recType);

  return (
    <div className="space-y-6">
      {/* Sub-tab switcher (Shared Element + Glass Blur) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl glass-surface p-1 border border-white/80 shadow-xs">
          <button
            type="button"
            onClick={() => setSubTab("closing")}
            className={`relative inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
              subTab === "closing"
                ? "text-white"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            {subTab === "closing" && (
              <motion.span
                layoutId="ops-subtab-pill"
                transition={SPRING_SNAPPY}
                style={{
                  backgroundColor: primaryColor,
                  boxShadow: `0 4px 14px -2px ${primaryColor}70`,
                }}
                className="absolute inset-0 rounded-lg"
              />
            )}
            <DockIcon className="relative z-10" scale={1.25}>
              <Calculator className="h-4 w-4" />
            </DockIcon>
            <span className="relative z-10">Cierre de Caja Diario</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab("recurring")}
            className={`relative inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
              subTab === "recurring"
                ? "text-white"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            {subTab === "recurring" && (
              <motion.span
                layoutId="ops-subtab-pill"
                transition={SPRING_SNAPPY}
                style={{
                  backgroundColor: primaryColor,
                  boxShadow: `0 4px 14px -2px ${primaryColor}70`,
                }}
                className="absolute inset-0 rounded-lg"
              />
            )}
            <DockIcon className="relative z-10" scale={1.25}>
              <Repeat className="h-4 w-4" />
            </DockIcon>
            <span className="relative z-10">Gastos e Ingresos Fijos</span>
            {pendingToApplyCount > 0 && (
              <span className="relative z-10 rounded-full bg-amber-400 text-slate-950 px-1.5 py-0.5 text-[10px] font-bold">
                {pendingToApplyCount}
              </span>
            )}
          </button>
        </div>
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={subTab}
          initial={{ opacity: 0, y: 10, filter: "blur(5px)" }}
          animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
          exit={{ opacity: 0, y: -6, filter: "blur(3px)" }}
          transition={{ duration: 0.2 }}
        >

      {/* TAB 1: CASH CLOSING */}
      {subTab === "closing" && (
        <div className="space-y-6">
          <div className="rounded-2xl glass-surface p-6 border border-slate-200/80 shadow-xs space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Arqueo y Cierre de Caja
                </h2>
                <p className="text-xs text-slate-500">
                  Compara lo registrado en el sistema (solo movimientos pagados) contra el dinero real que contaste
                </p>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="date"
                  value={closingDate}
                  onChange={(e) => {
                    if (e.target.value) setClosingDate(e.target.value);
                  }}
                  className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 focus:border-indigo-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setClosingDate(getTodayISO())}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                >
                  Hoy
                </button>
              </div>
            </div>

            {closingMsg && (
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs font-semibold text-emerald-700 flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4" />
                {closingMsg}
              </div>
            )}

            <form onSubmit={handleSaveClosing} className="space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Efectivo */}
                <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Banknote className="h-4 w-4 text-emerald-600" />
                      <span className="text-sm font-bold text-slate-800">Efectivo</span>
                    </div>
                    <span className="text-xs text-slate-500">
                      Ing: {fmt(closingData?.summary.cashIncome ?? 0)} · Gas:{" "}
                      {fmt(closingData?.summary.cashExpense ?? 0)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-500">Esperado según sistema:</span>
                    <strong className="text-sm text-slate-900">
                      {fmt(expectedCash)}
                    </strong>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Efectivo real contado
                    </label>
                    <input
                      type="number"
                      step="any"
                      value={actualCash}
                      onChange={(e) => setActualCash(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                  <div className="flex items-center justify-between text-xs pt-1 border-t border-slate-200/70">
                    <span className="text-slate-500">Diferencia efectivo:</span>
                    <span
                      className={`font-bold ${
                        cashDiff === 0
                          ? "text-emerald-600"
                          : cashDiff > 0
                          ? "text-indigo-600"
                          : "text-rose-600"
                      }`}
                    >
                      {cashDiff === 0
                        ? "Cuadra exacto ($0)"
                        : `${cashDiff > 0 ? "+" : ""}${fmt(cashDiff)}`}
                    </span>
                  </div>
                </div>

                {/* Banco / Transferencias / Tarjetas */}
                <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Landmark className="h-4 w-4 text-indigo-600" />
                      <span className="text-sm font-bold text-slate-800">
                        Banco / Transferencias / Tarjetas
                      </span>
                    </div>
                    <span className="text-xs text-slate-500">
                      Ing: {fmt(closingData?.summary.bankIncome ?? 0)} · Gas:{" "}
                      {fmt(closingData?.summary.bankExpense ?? 0)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-500">Esperado según sistema:</span>
                    <strong className="text-sm text-slate-900">
                      {fmt(expectedBank)}
                    </strong>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Saldo real en banco / medios digitales
                    </label>
                    <input
                      type="number"
                      step="any"
                      value={actualBank}
                      onChange={(e) => setActualBank(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                  <div className="flex items-center justify-between text-xs pt-1 border-t border-slate-200/70">
                    <span className="text-slate-500">Diferencia banco:</span>
                    <span
                      className={`font-bold ${
                        bankDiff === 0
                          ? "text-emerald-600"
                          : bankDiff > 0
                          ? "text-indigo-600"
                          : "text-rose-600"
                      }`}
                    >
                      {bankDiff === 0
                        ? "Cuadra exacto ($0)"
                        : `${bankDiff > 0 ? "+" : ""}${fmt(bankDiff)}`}
                    </span>
                  </div>
                </div>
              </div>

              {/* Total diff banner + notes + submit */}
              <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-end">
                <div className="flex-1">
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Observaciones del cierre (opcional)
                  </label>
                  <input
                    type="text"
                    placeholder="Ej: Vuelto pendiente, propina, comisión bancaria..."
                    value={closingNotes}
                    onChange={(e) => setClosingNotes(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div
                  className={`rounded-xl px-4 py-2 text-xs font-bold border flex items-center gap-2 ${
                    totalDiff === 0
                      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                      : totalDiff > 0
                      ? "bg-indigo-50 text-indigo-700 border-indigo-200"
                      : "bg-rose-50 text-rose-700 border-rose-200"
                  }`}
                >
                  {totalDiff === 0 ? (
                    <CheckCircle2 className="h-4 w-4" />
                  ) : (
                    <AlertTriangle className="h-4 w-4" />
                  )}
                  Total:{" "}
                  {totalDiff === 0
                    ? "Cuadra exacto"
                    : `${totalDiff > 0 ? "Sobrante +" : "Faltante "}${fmt(totalDiff)}`}
                </div>
                <button
                  type="submit"
                  disabled={savingClosing}
                  style={{ backgroundColor: primaryColor }}
                  className="rounded-xl px-5 py-2.5 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50 transition"
                >
                  {savingClosing ? "Guardando..." : "Guardar cierre"}
                </button>
              </div>
            </form>
          </div>

          {/* Closing History */}
          <div className="rounded-2xl glass-surface border border-slate-200/80 shadow-xs overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-900">
                Historial de Cierres de Caja
              </h3>
            </div>
            {!closingData || closingData.history.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                Aún no has guardado cierres de caja.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 uppercase border-b border-slate-100">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Fecha</th>
                      <th className="px-4 py-3 font-semibold text-right">Efectivo Real</th>
                      <th className="px-4 py-3 font-semibold text-right">Banco Real</th>
                      <th className="px-4 py-3 font-semibold text-right">Diferencia</th>
                      <th className="px-4 py-3 font-semibold">Notas</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {closingData.history.map((c) => (
                      <tr key={c.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 font-mono font-semibold text-slate-800">
                          {c.date}
                        </td>
                        <td className="px-4 py-3 text-right">
                          {fmt(c.actual_cash)}
                          <span className="block text-[10px] text-slate-400">
                            Esp: {fmt(c.expected_cash)}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          {fmt(c.actual_bank)}
                          <span className="block text-[10px] text-slate-400">
                            Esp: {fmt(c.expected_bank)}
                          </span>
                        </td>
                        <td
                          className={`px-4 py-3 text-right font-bold ${
                            c.difference === 0
                              ? "text-emerald-600"
                              : c.difference > 0
                              ? "text-indigo-600"
                              : "text-rose-600"
                          }`}
                        >
                          {c.difference === 0
                            ? "Exacto ($0)"
                            : `${c.difference > 0 ? "+" : ""}${fmt(c.difference)}`}
                        </td>
                        <td className="px-4 py-3 text-slate-600">
                          {c.notes || "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: RECURRING ITEMS */}
      {subTab === "recurring" && (
        <div className="space-y-6">
          {/* Summary & 1-click Apply */}
          <div className="rounded-2xl glass-surface p-5 border border-slate-200/80 shadow-xs flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-6">
              <div>
                <p className="text-[11px] font-semibold uppercase text-slate-500">
                  Gastos Fijos / Mes
                </p>
                <p className="text-lg font-bold text-rose-600">
                  {fmt(activeFixedExpenses)}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase text-slate-500">
                  Ingresos Fijos / Mes
                </p>
                <p className="text-lg font-bold text-emerald-600">
                  {fmt(activeFixedIncomes)}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={applyingRec || pendingToApplyCount === 0}
                onClick={() => handleApplyRecurring("paid")}
                style={{ backgroundColor: primaryColor }}
                className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50 transition"
              >
                <CalendarCheck className="h-4 w-4" />
                Cargar {formatMonthLabel(activeMonth)} como Pagados ({pendingToApplyCount})
              </button>
              <button
                type="button"
                disabled={applyingRec || pendingToApplyCount === 0}
                onClick={() => handleApplyRecurring("pending")}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-50 transition"
              >
                Cargar como Pendientes
              </button>
            </div>
          </div>

          {recMsg && (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs font-semibold text-emerald-700 flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4" />
              {recMsg}
            </div>
          )}

          {/* Create Recurring Form */}
          <form
            onSubmit={handleAddRecurring}
            className="rounded-2xl glass-surface p-5 border border-slate-200/80 shadow-xs space-y-4"
          >
            <h3 className="text-sm font-bold text-slate-900">
              Agregar Gasto o Ingreso Fijo Mensual
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
              <div className="lg:col-span-2">
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Nombre *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ej: Arriendo local, Internet, Plan mensual"
                  value={recName}
                  onChange={(e) => setRecName(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Tipo
                </label>
                <select
                  value={recType}
                  onChange={(e) => {
                    setRecType(e.target.value as TransactionType);
                    setRecCategoryId("");
                  }}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                >
                  <option value="expense">Gasto Fijo</option>
                  <option value="income">Ingreso Fijo</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Monto *
                </label>
                <input
                  type="number"
                  min="1"
                  required
                  placeholder="Ej: 250000"
                  value={recAmount}
                  onChange={(e) => setRecAmount(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Categoría
                </label>
                <select
                  value={recCategoryId}
                  onChange={(e) => setRecCategoryId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                >
                  <option value="">Sin categoría</option>
                  {filteredCategories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Día del mes
                </label>
                <input
                  type="number"
                  min="1"
                  max="31"
                  value={recDay}
                  onChange={(e) => setRecDay(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-end">
              <div className="sm:w-52">
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Método de pago
                </label>
                <select
                  value={recPaymentMethod}
                  onChange={(e) => setRecPaymentMethod(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                >
                  {paymentMethods.map((pm) => (
                    <option key={pm.id} value={pm.name}>
                      {pm.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex-1">
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Notas (opcional)
                </label>
                <input
                  type="text"
                  placeholder="Ej: Pago automático los días 5"
                  value={recNotes}
                  onChange={(e) => setRecNotes(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={savingRec}
                style={{ backgroundColor: primaryColor }}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl px-5 py-2.5 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50"
              >
                <Plus className="h-4 w-4" />
                Agregar fijo
              </button>
            </div>
          </form>

          {/* Recurring List */}
          <div className="rounded-2xl glass-surface border border-slate-200/80 shadow-xs overflow-hidden">
            {recurring.length === 0 ? (
              <div className="p-10 text-center text-xs text-slate-500">
                No tienes movimientos fijos configurados todavía. Agrega tu arriendo, internet o suscripciones arriba.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {recurring.map((item) => {
                  const appliedThisMonth = item.last_applied_month === activeMonth;
                  return (
                    <div
                      key={item.id}
                      className={`p-4 flex flex-wrap items-center justify-between gap-3 ${
                        item.active ? "" : "opacity-55 bg-slate-50"
                      }`}
                    >
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-bold text-slate-900">
                            {item.name}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              item.type === "income"
                                ? "bg-emerald-50 text-emerald-700"
                                : "bg-rose-50 text-rose-700"
                            }`}
                          >
                            {item.type === "income" ? "Ingreso fijo" : "Gasto fijo"}
                          </span>
                          {appliedThisMonth && (
                            <span className="rounded-full bg-indigo-50 text-indigo-700 px-2 py-0.5 text-[10px] font-semibold">
                              Cargado en {formatMonthLabel(activeMonth)}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Día {item.day_of_month} · {item.category_name || "Sin categoría"} ·{" "}
                          {item.payment_method}
                          {item.notes ? ` · ${item.notes}` : ""}
                        </p>
                      </div>

                      <div className="flex items-center gap-3">
                        <span
                          className={`text-sm font-bold ${
                            item.type === "income"
                              ? "text-emerald-600"
                              : "text-rose-600"
                          }`}
                        >
                          {item.type === "income" ? "+" : "-"}
                          {fmt(item.amount)}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleToggleRecurring(item)}
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                          title={item.active ? "Pausar" : "Activar"}
                        >
                          {item.active ? (
                            <Pause className="h-4 w-4" />
                          ) : (
                            <Play className="h-4 w-4" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteRecurring(item.id)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          title="Eliminar"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
