"use client";

import React, { useMemo, useState } from "react";
import {
  Search,
  Plus,
  Pencil,
  Trash2,
  ArrowDownLeft,
  ArrowUpRight,
  Filter,
  CheckCircle2,
  Clock,
} from "lucide-react";
import {
  type AppSettings,
  type Category,
  type PaymentMethodItem,
  type Transaction,
} from "@/lib/types";
import { formatCurrency } from "@/lib/format";

interface TransactionsViewProps {
  transactions: Transaction[];
  categories: Category[];
  paymentMethods: PaymentMethodItem[];
  settings: AppSettings;
  onAdd: (type?: "income" | "expense") => void;
  onEdit: (tx: Transaction) => void;
  onDelete: (id: number) => void;
  onToggleStatus: (tx: Transaction) => void;
}

export function TransactionsView({
  transactions,
  categories,
  paymentMethods,
  settings,
  onAdd,
  onEdit,
  onDelete,
  onToggleStatus,
}: TransactionsViewProps) {
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<"all" | "income" | "expense">("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "paid" | "pending">("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [paymentFilter, setPaymentFilter] = useState("all");

  const fmt = (n: number) => formatCurrency(n, settings.currency, settings.locale);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (typeFilter !== "all" && tx.type !== typeFilter) return false;
      if (statusFilter !== "all" && (tx.status || "paid") !== statusFilter)
        return false;
      if (categoryFilter !== "all" && String(tx.category_id) !== categoryFilter)
        return false;
      if (paymentFilter !== "all" && tx.payment_method !== paymentFilter)
        return false;
      if (q) {
        const hay = [
          tx.description,
          tx.notes,
          tx.category_name,
          tx.client_name,
          tx.product_name,
          tx.payment_method,
          tx.date,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [transactions, search, typeFilter, statusFilter, categoryFilter, paymentFilter]);

  const totals = useMemo(() => {
    let inc = 0;
    let exp = 0;
    for (const tx of filtered) {
      if (tx.type === "income") inc += tx.amount;
      else exp += tx.amount;
    }
    return { inc, exp, net: inc - exp };
  }, [filtered]);

  return (
    <div className="space-y-5">
      {/* Filter Bar */}
      <div className="rounded-2xl glass-surface p-4 border border-slate-200/80 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              placeholder="Buscar por descripción, cliente, producto, notas..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full rounded-xl border border-slate-200 pl-9 pr-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <Filter className="h-4 w-4 text-slate-400 hidden sm:block" />
            <select
              value={typeFilter}
              onChange={(e) =>
                setTypeFilter(e.target.value as "all" | "income" | "expense")
              }
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            >
              <option value="all">Todos los tipos</option>
              <option value="income">Solo Ingresos</option>
              <option value="expense">Solo Gastos</option>
            </select>

            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as "all" | "paid" | "pending")
              }
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            >
              <option value="all">Todos los estados</option>
              <option value="paid">Pagados</option>
              <option value="pending">Pendientes</option>
            </select>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            >
              <option value="all">Todas las categorías</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.type === "income" ? "Ingreso" : "Gasto"})
                </option>
              ))}
            </select>

            <select
              value={paymentFilter}
              onChange={(e) => setPaymentFilter(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            >
              <option value="all">Todos los métodos</option>
              {paymentMethods.map((pm) => (
                <option key={pm.id} value={pm.name}>
                  {pm.name}
                </option>
              ))}
            </select>

            <button
              onClick={() => onAdd("income")}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-sm font-semibold text-white hover:bg-slate-800 transition"
            >
              <Plus className="h-4 w-4" />
              Nuevo
            </button>
          </div>
        </div>

        {/* Filtered Summary */}
        <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-slate-100 text-xs">
          <span className="text-slate-500">
            Mostrando <strong className="text-slate-800">{filtered.length}</strong>{" "}
            movimientos
          </span>
          <span className="text-emerald-600 font-semibold">
            Ingresos: {fmt(totals.inc)}
          </span>
          <span className="text-rose-600 font-semibold">
            Gastos: {fmt(totals.exp)}
          </span>
          <span
            className={`font-semibold ${
              totals.net >= 0 ? "text-indigo-700" : "text-rose-700"
            }`}
          >
            Neto: {fmt(totals.net)}
          </span>
        </div>
      </div>

      {/* Transactions Table */}
      <div className="rounded-2xl glass-surface border border-slate-200/80 shadow-xs overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-sm text-slate-500">
              No se encontraron movimientos con estos filtros.
            </p>
            <button
              onClick={() => onAdd("income")}
              className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
            >
              <Plus className="h-4 w-4" />
              Registrar movimiento
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50/80 text-xs uppercase text-slate-500 border-b border-slate-100">
                <tr>
                  <th className="px-4 py-3 font-semibold">Fecha</th>
                  <th className="px-4 py-3 font-semibold">Detalle</th>
                  <th className="px-4 py-3 font-semibold">Categoría</th>
                  <th className="px-4 py-3 font-semibold hidden md:table-cell">
                    Método
                  </th>
                  <th className="px-4 py-3 font-semibold text-right">Monto</th>
                  <th className="px-4 py-3 font-semibold text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((tx) => (
                  <tr key={tx.id} className="hover:bg-slate-50/60 transition">
                    <td className="px-4 py-3 whitespace-nowrap text-xs font-mono text-slate-600">
                      {tx.date}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <span
                          className={`rounded-lg p-1 ${
                            tx.type === "income"
                              ? "bg-emerald-50 text-emerald-600"
                              : "bg-rose-50 text-rose-600"
                          }`}
                        >
                          {tx.type === "income" ? (
                            <ArrowDownLeft className="h-3.5 w-3.5" />
                          ) : (
                            <ArrowUpRight className="h-3.5 w-3.5" />
                          )}
                        </span>
                        <div>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <p className="font-medium text-slate-900">
                              {tx.description || tx.category_name || "Sin descripción"}
                            </p>
                            {tx.status === "pending" && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 border border-amber-200 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                                <Clock className="h-2.5 w-2.5" />
                                {tx.type === "income" ? "Por cobrar" : "Por pagar"}
                                {tx.due_date ? ` · vence ${tx.due_date}` : ""}
                              </span>
                            )}
                            {Boolean(tx.has_iva) && (
                              <span className="rounded-full bg-indigo-50 border border-indigo-200 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700">
                                IVA
                              </span>
                            )}
                          </div>
                          {(tx.client_name || tx.product_name || tx.notes) && (
                            <p className="text-xs text-slate-500">
                              {[
                                tx.client_name,
                                tx.product_name
                                  ? `${tx.product_name} (x${tx.quantity})`
                                  : null,
                                tx.notes,
                              ]
                                .filter(Boolean)
                                .join(" · ")}
                            </p>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{
                            backgroundColor: tx.category_color || "#94a3b8",
                          }}
                        />
                        {tx.category_name || "Sin categoría"}
                      </span>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-xs text-slate-600 hidden md:table-cell">
                      {tx.payment_method}
                    </td>
                    <td
                      className={`px-4 py-3 whitespace-nowrap text-right font-semibold ${
                        tx.type === "income" ? "text-emerald-600" : "text-rose-600"
                      }`}
                    >
                      {tx.type === "income" ? "+" : "-"}
                      {fmt(tx.amount)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-right">
                      <div className="inline-flex items-center gap-1">
                        {tx.status === "pending" && (
                          <button
                            onClick={() => onToggleStatus(tx)}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 border border-emerald-200 px-2 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100"
                            title="Marcar como pagado"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Pagado
                          </button>
                        )}
                        <button
                          onClick={() => onEdit(tx)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-indigo-600"
                          title="Editar"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => onDelete(tx.id)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          title="Eliminar"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
