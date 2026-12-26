"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Boxes,
  AlertTriangle,
  Plus,
  Minus,
  Trash2,
  Pencil,
  Search,
  ShoppingCart,
  X,
  Wallet,
  History,
  ArrowRight,
} from "lucide-react";
import {
  SUPPLY_UNITS,
  type AppSettings,
  type PaymentMethodItem,
  type Supply,
  type SupplyHistoryItem,
} from "@/lib/types";
import { formatCurrency, getTodayISO } from "@/lib/format";

interface SuppliesViewProps {
  supplies: Supply[];
  paymentMethods: PaymentMethodItem[];
  settings: AppSettings;
  onRefresh: () => void;
}

const ACTION_LABELS: Record<
  SupplyHistoryItem["action"],
  { label: string; className: string }
> = {
  purchase: {
    label: "Compra",
    className: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  use: {
    label: "Uso",
    className: "bg-rose-50 text-rose-700 border-rose-200",
  },
  adjustment: {
    label: "Ajuste",
    className: "bg-amber-50 text-amber-800 border-amber-200",
  },
  initial: {
    label: "Inicial",
    className: "bg-indigo-50 text-indigo-700 border-indigo-200",
  },
};

export function SuppliesView({
  supplies,
  paymentMethods,
  settings,
  onRefresh,
}: SuppliesViewProps) {
  const fmt = (n: number) => formatCurrency(n, settings.currency, settings.locale);
  const primaryColor = settings.primary_color || "#4f46e5";

  const [subTab, setSubTab] = useState<"inventory" | "history">("inventory");
  const [search, setSearch] = useState("");
  const [onlyLowStock, setOnlyLowStock] = useState(false);

  // Global history state
  const [history, setHistory] = useState<SupplyHistoryItem[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historySupplyFilter, setHistorySupplyFilter] = useState("all");
  const [historyActionFilter, setHistoryActionFilter] = useState("all");

  // Single supply history modal
  const [historyModalSupply, setHistoryModalSupply] = useState<Supply | null>(null);
  const [supplyHistoryItems, setSupplyHistoryItems] = useState<SupplyHistoryItem[]>([]);
  const [supplyHistoryLoading, setSupplyHistoryLoading] = useState(false);

  // Create / Edit modal state
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Supply | null>(null);
  const [name, setName] = useState("");
  const [unit, setUnit] = useState("unidad");
  const [customUnit, setCustomUnit] = useState("");
  const [stock, setStock] = useState("");
  const [minStock, setMinStock] = useState("");
  const [unitCost, setUnitCost] = useState("");
  const [supplier, setSupplier] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  // Stock adjust modal (purchase / use)
  const [adjustTarget, setAdjustTarget] = useState<{
    supply: Supply;
    action: "purchase" | "use";
  } | null>(null);
  const [adjustQty, setAdjustQty] = useState("1");
  const [adjustUnitCost, setAdjustUnitCost] = useState("");
  const [recordExpense, setRecordExpense] = useState(true);
  const [adjustPaymentMethod, setAdjustPaymentMethod] = useState(
    paymentMethods[0]?.name || "Transferencia"
  );
  const [adjustDate, setAdjustDate] = useState("");
  const [adjustNotes, setAdjustNotes] = useState("");
  const [adjusting, setAdjusting] = useState(false);

  const loadGlobalHistory = useCallback(async () => {
    setHistoryLoading(true);
    try {
      const res = await fetch("/api/supplies/history");
      if (res.ok) setHistory(await res.json());
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  useEffect(() => {
    if (subTab === "history") {
      loadGlobalHistory();
    }
  }, [subTab, loadGlobalHistory, supplies]);

  const openSupplyHistory = async (supply: Supply) => {
    setHistoryModalSupply(supply);
    setSupplyHistoryLoading(true);
    try {
      const res = await fetch(`/api/supplies/history?supply_id=${supply.id}`);
      if (res.ok) setSupplyHistoryItems(await res.json());
    } finally {
      setSupplyHistoryLoading(false);
    }
  };

  const openCreate = () => {
    setEditing(null);
    setName("");
    setUnit("unidad");
    setCustomUnit("");
    setStock("0");
    setMinStock("0");
    setUnitCost("0");
    setSupplier("");
    setNotes("");
    setFormOpen(true);
  };

  const openEdit = (s: Supply) => {
    setEditing(s);
    setName(s.name);
    const isPreset = (SUPPLY_UNITS as readonly string[]).includes(s.unit);
    setUnit(isPreset ? s.unit : "__custom__");
    setCustomUnit(isPreset ? "" : s.unit);
    setStock(String(s.stock));
    setMinStock(String(s.min_stock));
    setUnitCost(String(s.unit_cost));
    setSupplier(s.supplier || "");
    setNotes(s.notes || "");
    setFormOpen(true);
  };

  const openAdjust = (supply: Supply, action: "purchase" | "use") => {
    setAdjustTarget({ supply, action });
    setAdjustQty("1");
    setAdjustUnitCost(String(supply.unit_cost || 0));
    setRecordExpense(true);
    setAdjustPaymentMethod(paymentMethods[0]?.name || "Transferencia");
    setAdjustDate(getTodayISO());
    setAdjustNotes("");
  };

  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      const finalUnit =
        unit === "__custom__" ? customUnit.trim() || "unidad" : unit;
      const payload = {
        name: name.trim(),
        unit: finalUnit,
        stock: Number(stock || 0),
        min_stock: Number(minStock || 0),
        unit_cost: Number(unitCost || 0),
        supplier: supplier.trim(),
        notes: notes.trim(),
      };
      const url = editing ? `/api/supplies/${editing.id}` : "/api/supplies";
      const method = editing ? "PUT" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        setFormOpen(false);
        onRefresh();
      }
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustTarget) return;
    const qty = Number(adjustQty || 0);
    if (qty <= 0) return;
    setAdjusting(true);
    try {
      const costNum = Number(adjustUnitCost || 0);
      const res = await fetch(`/api/supplies/${adjustTarget.supply.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: adjustTarget.action,
          quantity: qty,
          unit_cost: costNum,
          total_cost: qty * costNum,
          record_expense: adjustTarget.action === "purchase" && recordExpense,
          payment_method: adjustPaymentMethod,
          date: adjustDate,
          notes: adjustNotes.trim(),
        }),
      });
      if (res.ok) {
        setAdjustTarget(null);
        onRefresh();
      }
    } finally {
      setAdjusting(false);
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm("¿Eliminar este insumo y su historial?")) return;
    await fetch(`/api/supplies/${id}`, { method: "DELETE" });
    onRefresh();
  };

  const metrics = useMemo(() => {
    let totalValue = 0;
    let lowCount = 0;
    for (const s of supplies) {
      totalValue += s.stock * s.unit_cost;
      if (s.min_stock > 0 && s.stock <= s.min_stock) lowCount++;
    }
    return { totalItems: supplies.length, totalValue, lowCount };
  }, [supplies]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return supplies.filter((s) => {
      if (onlyLowStock && !(s.min_stock > 0 && s.stock <= s.min_stock)) {
        return false;
      }
      if (q) {
        const hay = [s.name, s.supplier, s.unit, s.notes]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [supplies, search, onlyLowStock]);

  const filteredHistory = useMemo(() => {
    return history.filter((item) => {
      if (
        historySupplyFilter !== "all" &&
        String(item.supply_id) !== historySupplyFilter
      ) {
        return false;
      }
      if (
        historyActionFilter !== "all" &&
        item.action !== historyActionFilter
      ) {
        return false;
      }
      return true;
    });
  }, [history, historySupplyFilter, historyActionFilter]);

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl glass-surface p-5 border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Total Insumos
            </span>
            <div className="rounded-xl bg-indigo-50 p-2 text-indigo-600">
              <Boxes className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 text-2xl font-bold text-slate-900">
            {metrics.totalItems}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Insumos registrados en inventario
          </p>
        </div>

        <div className="rounded-2xl glass-surface p-5 border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Valor en Stock
            </span>
            <div className="rounded-xl bg-emerald-50 p-2 text-emerald-600">
              <Wallet className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 text-2xl font-bold text-slate-900">
            {fmt(metrics.totalValue)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Stock actual × costo unitario
          </p>
        </div>

        <div className="rounded-2xl glass-surface p-5 border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Stock Bajo
            </span>
            <div
              className={`rounded-xl p-2 ${
                metrics.lowCount > 0
                  ? "bg-amber-50 text-amber-600"
                  : "bg-slate-100 text-slate-400"
              }`}
            >
              <AlertTriangle className="h-4 w-4" />
            </div>
          </div>
          <p
            className={`mt-3 text-2xl font-bold ${
              metrics.lowCount > 0 ? "text-amber-600" : "text-slate-900"
            }`}
          >
            {metrics.lowCount}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {metrics.lowCount > 0
              ? "Insumos por reponer pronto"
              : "Todo tu stock está saludable"}
          </p>
        </div>
      </div>

      {/* Sub-tabs: Inventario / Historial */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl bg-white p-1 border border-slate-200 shadow-xs">
          <button
            onClick={() => setSubTab("inventory")}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs sm:text-sm font-semibold transition ${
              subTab === "inventory"
                ? "bg-slate-900 text-white"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Boxes className="h-4 w-4" />
            Inventario ({supplies.length})
          </button>
          <button
            onClick={() => setSubTab("history")}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs sm:text-sm font-semibold transition ${
              subTab === "history"
                ? "bg-slate-900 text-white"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <History className="h-4 w-4" />
            Historial
          </button>
        </div>

        <button
          type="button"
          onClick={openCreate}
          style={{ backgroundColor: primaryColor }}
          className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-white hover:opacity-90 transition"
        >
          <Plus className="h-4 w-4" />
          Nuevo insumo
        </button>
      </div>

      {subTab === "inventory" ? (
        <>
          {/* Search + Low Stock Filter */}
          <div className="rounded-2xl glass-surface p-4 border border-slate-200/80 shadow-xs flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                placeholder="Buscar insumo, proveedor o notas..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full rounded-xl border border-slate-200 pl-9 pr-3 py-2 text-sm focus:border-slate-400 focus:outline-none"
              />
            </div>

            <button
              type="button"
              onClick={() => setOnlyLowStock((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                onlyLowStock
                  ? "border-amber-300 bg-amber-50 text-amber-800"
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              Solo stock bajo ({metrics.lowCount})
            </button>
          </div>

          {/* Supplies List */}
          {filtered.length === 0 ? (
            <div className="rounded-2xl glass-surface border border-slate-200/80 p-12 text-center shadow-xs">
              <Boxes className="mx-auto h-10 w-10 text-slate-300" />
              <p className="mt-3 text-sm font-medium text-slate-700">
                {supplies.length === 0
                  ? "Aún no has registrado insumos"
                  : "No hay insumos que coincidan con la búsqueda"}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Agrega tus materias primas, envases o materiales para controlar su stock, costos e historial.
              </p>
              {supplies.length === 0 && (
                <button
                  type="button"
                  onClick={openCreate}
                  style={{ backgroundColor: primaryColor }}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-white hover:opacity-90"
                >
                  <Plus className="h-4 w-4" />
                  Agregar primer insumo
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {filtered.map((s) => {
                const isLow = s.min_stock > 0 && s.stock <= s.min_stock;
                const totalVal = s.stock * s.unit_cost;

                return (
                  <div
                    key={s.id}
                    className={`rounded-2xl glass-surface p-5 border shadow-xs flex flex-col justify-between gap-4 ${
                      isLow ? "border-amber-300" : "border-slate-200/80"
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="text-sm font-semibold text-slate-900 truncate">
                              {s.name}
                            </h3>
                            {isLow && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                                <AlertTriangle className="h-3 w-3" /> Stock bajo
                              </span>
                            )}
                          </div>
                          {s.supplier && (
                            <p className="text-xs text-slate-500 mt-0.5 truncate">
                              Proveedor: {s.supplier}
                            </p>
                          )}
                        </div>
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            onClick={() => openSupplyHistory(s)}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-indigo-50 hover:text-indigo-600"
                            title="Ver historial de este insumo"
                          >
                            <History className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => openEdit(s)}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                            title="Editar"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => handleDelete(s.id)}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                            title="Eliminar"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="mt-3 grid grid-cols-3 gap-2 text-xs">
                        <div
                          className={`rounded-xl p-2.5 ${
                            isLow ? "bg-amber-50" : "bg-slate-50"
                          }`}
                        >
                          <p className="text-slate-500">Stock</p>
                          <p
                            className={`font-bold mt-0.5 ${
                              isLow ? "text-amber-800" : "text-slate-900"
                            }`}
                          >
                            {s.stock} {s.unit}
                          </p>
                        </div>
                        <div className="rounded-xl bg-slate-50 p-2.5">
                          <p className="text-slate-500">Costo unit.</p>
                          <p className="font-semibold text-slate-800 mt-0.5">
                            {fmt(s.unit_cost)}
                          </p>
                        </div>
                        <div className="rounded-xl bg-slate-50 p-2.5">
                          <p className="text-slate-500">Valorizado</p>
                          <p className="font-semibold text-slate-800 mt-0.5">
                            {fmt(totalVal)}
                          </p>
                        </div>
                      </div>

                      {s.min_stock > 0 && (
                        <p className="mt-2 text-[11px] text-slate-500">
                          Stock mínimo de alerta: {s.min_stock} {s.unit}
                        </p>
                      )}
                      {s.notes && (
                        <p className="mt-1 text-xs text-slate-500 line-clamp-2">
                          {s.notes}
                        </p>
                      )}
                    </div>

                    {/* Quick Purchase / Use Actions */}
                    <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => openAdjust(s, "purchase")}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 transition"
                      >
                        <ShoppingCart className="h-3.5 w-3.5" />
                        Comprar (+)
                      </button>
                      <button
                        type="button"
                        onClick={() => openAdjust(s, "use")}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-100 border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200/70 transition"
                      >
                        <Minus className="h-3.5 w-3.5" />
                        Usar (-)
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      ) : (
        /* Global History Tab */
        <div className="space-y-4">
          <div className="rounded-2xl glass-surface p-4 border border-slate-200/80 shadow-xs flex flex-wrap items-center gap-3">
            <select
              value={historySupplyFilter}
              onChange={(e) => setHistorySupplyFilter(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm focus:border-slate-400 focus:outline-none"
            >
              <option value="all">Todos los insumos</option>
              {supplies.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>

            <select
              value={historyActionFilter}
              onChange={(e) => setHistoryActionFilter(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm focus:border-slate-400 focus:outline-none"
            >
              <option value="all">Todos los movimientos</option>
              <option value="purchase">Compras (+)</option>
              <option value="use">Usos (-)</option>
              <option value="adjustment">Ajustes manuales</option>
              <option value="initial">Stock inicial</option>
            </select>

            <span className="text-xs text-slate-500 ml-auto">
              {filteredHistory.length} registros
            </span>
          </div>

          <div className="rounded-2xl glass-surface border border-slate-200/80 shadow-xs overflow-hidden">
            {historyLoading ? (
              <div className="p-10 text-center text-sm text-slate-400">
                Cargando historial...
              </div>
            ) : filteredHistory.length === 0 ? (
              <div className="p-12 text-center text-sm text-slate-400">
                Aún no hay movimientos registrados en el historial de insumos.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50/80 text-xs uppercase text-slate-500 border-b border-slate-100">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Fecha</th>
                      <th className="px-4 py-3 font-semibold">Insumo</th>
                      <th className="px-4 py-3 font-semibold">Tipo</th>
                      <th className="px-4 py-3 font-semibold">Cantidad</th>
                      <th className="px-4 py-3 font-semibold">Stock</th>
                      <th className="px-4 py-3 font-semibold text-right">Costo</th>
                      <th className="px-4 py-3 font-semibold hidden md:table-cell">
                        Nota
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredHistory.map((item) => {
                      const badge = ACTION_LABELS[item.action];
                      return (
                        <tr key={item.id} className="hover:bg-slate-50/60">
                          <td className="px-4 py-3 whitespace-nowrap text-xs font-mono text-slate-600">
                            {item.date}
                          </td>
                          <td className="px-4 py-3 font-medium text-slate-900">
                            {item.supply_name}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <span
                              className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${badge.className}`}
                            >
                              {badge.label}
                            </span>
                          </td>
                          <td
                            className={`px-4 py-3 whitespace-nowrap font-semibold ${
                              item.quantity >= 0
                                ? "text-emerald-600"
                                : "text-rose-600"
                            }`}
                          >
                            {item.quantity > 0 ? "+" : ""}
                            {item.quantity} {item.supply_unit}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap text-xs text-slate-600">
                            <span className="inline-flex items-center gap-1">
                              {item.stock_before}{" "}
                              <ArrowRight className="h-3 w-3 text-slate-400" />{" "}
                              <strong className="text-slate-900">
                                {item.stock_after}
                              </strong>
                            </span>
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap text-right text-xs font-semibold text-slate-800">
                            {item.total_cost > 0 ? fmt(item.total_cost) : "—"}
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-500 hidden md:table-cell">
                            {item.notes || "—"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Single Supply History Modal */}
      {historyModalSupply && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl glass-surface shadow-xl border border-slate-200 max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Historial — {historyModalSupply.name}
                </h2>
                <p className="text-xs text-slate-500">
                  Stock actual: {historyModalSupply.stock}{" "}
                  {historyModalSupply.unit}
                </p>
              </div>
              <button
                onClick={() => setHistoryModalSupply(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5">
              {supplyHistoryLoading ? (
                <p className="py-8 text-center text-sm text-slate-400">
                  Cargando historial...
                </p>
              ) : supplyHistoryItems.length === 0 ? (
                <p className="py-8 text-center text-sm text-slate-400">
                  Este insumo aún no tiene movimientos registrados.
                </p>
              ) : (
                <div className="space-y-3">
                  {supplyHistoryItems.map((item) => {
                    const badge = ACTION_LABELS[item.action];
                    return (
                      <div
                        key={item.id}
                        className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span
                              className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold ${badge.className}`}
                            >
                              {badge.label}
                            </span>
                            <span className="text-xs font-mono text-slate-500">
                              {item.date}
                            </span>
                          </div>
                          <span
                            className={`text-sm font-bold ${
                              item.quantity >= 0
                                ? "text-emerald-600"
                                : "text-rose-600"
                            }`}
                          >
                            {item.quantity > 0 ? "+" : ""}
                            {item.quantity} {historyModalSupply.unit}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-xs text-slate-600">
                          <span className="inline-flex items-center gap-1">
                            Stock: {item.stock_before}{" "}
                            <ArrowRight className="h-3 w-3 text-slate-400" />{" "}
                            <strong className="text-slate-900">
                              {item.stock_after} {historyModalSupply.unit}
                            </strong>
                          </span>
                          {item.total_cost > 0 && (
                            <span className="font-semibold text-slate-800">
                              {fmt(item.total_cost)}
                            </span>
                          )}
                        </div>
                        {item.notes && (
                          <p className="text-xs text-slate-500 pt-0.5">
                            {item.notes}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Create / Edit Supply Modal */}
      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl glass-surface shadow-xl border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <h2 className="text-base font-semibold text-slate-900">
                {editing ? "Editar insumo" : "Nuevo insumo"}
              </h2>
              <button
                onClick={() => setFormOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveForm} className="space-y-3.5 p-6">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Nombre del insumo *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ej: Cajas kraft, Harina, Etiquetas..."
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-slate-400 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Unidad de medida
                  </label>
                  <select
                    value={unit}
                    onChange={(e) => setUnit(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm focus:border-slate-400 focus:outline-none"
                  >
                    {SUPPLY_UNITS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                    <option value="__custom__">Otra unidad...</option>
                  </select>
                </div>
                {unit === "__custom__" ? (
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Especificar unidad
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="Ej: saco, bolsa"
                      value={customUnit}
                      onChange={(e) => setCustomUnit(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-slate-400 focus:outline-none"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Costo unitario
                    </label>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      value={unitCost}
                      onChange={(e) => setUnitCost(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-slate-400 focus:outline-none"
                    />
                  </div>
                )}
              </div>

              {unit === "__custom__" && (
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Costo unitario
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={unitCost}
                    onChange={(e) => setUnitCost(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-slate-400 focus:outline-none"
                  />
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Stock actual
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={stock}
                    onChange={(e) => setStock(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-slate-400 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Stock mínimo (alerta)
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={minStock}
                    onChange={(e) => setMinStock(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-slate-400 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Proveedor (opcional)
                </label>
                <input
                  type="text"
                  placeholder="Ej: Distribuidora Central"
                  value={supplier}
                  onChange={(e) => setSupplier(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-slate-400 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Notas (opcional)
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-slate-400 focus:outline-none resize-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  style={{ backgroundColor: primaryColor }}
                  className="rounded-xl px-5 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-60"
                >
                  {saving ? "Guardando..." : editing ? "Guardar cambios" : "Crear insumo"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Quick Purchase / Use Modal */}
      {adjustTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-2xl glass-surface shadow-xl border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <h2 className="text-base font-semibold text-slate-900">
                {adjustTarget.action === "purchase"
                  ? "Registrar compra de insumo"
                  : "Registrar uso de insumo"}
              </h2>
              <button
                onClick={() => setAdjustTarget(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmAdjust} className="space-y-3.5 p-5">
              <p className="text-xs text-slate-600">
                <strong className="text-slate-900">
                  {adjustTarget.supply.name}
                </strong>{" "}
                — Stock actual: {adjustTarget.supply.stock}{" "}
                {adjustTarget.supply.unit}
              </p>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Cantidad ({adjustTarget.supply.unit}) *
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0.01"
                    required
                    value={adjustQty}
                    onChange={(e) => setAdjustQty(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold focus:border-slate-400 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Fecha
                  </label>
                  <input
                    type="date"
                    value={adjustDate}
                    onChange={(e) => setAdjustDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-slate-400 focus:outline-none"
                  />
                </div>
              </div>

              {adjustTarget.action === "purchase" && (
                <>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Costo unitario
                    </label>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      value={adjustUnitCost}
                      onChange={(e) => setAdjustUnitCost(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-slate-400 focus:outline-none"
                    />
                  </div>

                  <label className="flex items-start gap-2 rounded-xl bg-slate-50 border border-slate-200 p-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={recordExpense}
                      onChange={(e) => setRecordExpense(e.target.checked)}
                      className="mt-0.5 rounded"
                    />
                    <span className="text-xs text-slate-700">
                      Registrar automáticamente como <strong>Gasto</strong> en Movimientos (Total:{" "}
                      <strong>
                        {fmt(
                          Math.max(0, Number(adjustQty || 0)) *
                            Math.max(0, Number(adjustUnitCost || 0))
                        )}
                      </strong>
                      )
                    </span>
                  </label>

                  {recordExpense && (
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        Método de pago
                      </label>
                      <select
                        value={adjustPaymentMethod}
                        onChange={(e) => setAdjustPaymentMethod(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm focus:border-slate-400 focus:outline-none"
                      >
                        {paymentMethods.map((pm) => (
                          <option key={pm.id} value={pm.name}>
                            {pm.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Nota / Motivo (opcional)
                </label>
                <input
                  type="text"
                  placeholder={
                    adjustTarget.action === "purchase"
                      ? "Ej: Factura #123 o proveedor"
                      : "Ej: Producción pedido lunes"
                  }
                  value={adjustNotes}
                  onChange={(e) => setAdjustNotes(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-slate-400 focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAdjustTarget(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={adjusting}
                  className={`rounded-xl px-4 py-2 text-xs font-semibold text-white transition disabled:opacity-60 ${
                    adjustTarget.action === "purchase"
                      ? "bg-emerald-600 hover:bg-emerald-700"
                      : "bg-slate-900 hover:bg-slate-800"
                  }`}
                >
                  {adjusting
                    ? "Aplicando..."
                    : adjustTarget.action === "purchase"
                    ? "Confirmar compra"
                    : "Descontar stock"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
