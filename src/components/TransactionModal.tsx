"use client";

import React, { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { X, ArrowDownLeft, ArrowUpRight, Plus, Check } from "lucide-react";
import { SPRING_SNAPPY } from "./MotionPrimitives";
import {
  type Category,
  type Client,
  type PaymentMethodItem,
  type Product,
  type Transaction,
  type TransactionStatus,
  type TransactionType,
} from "@/lib/types";
import { getTodayISO } from "@/lib/format";

interface TransactionModalProps {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
  onCatalogUpdated: () => void;
  categories: Category[];
  paymentMethods: PaymentMethodItem[];
  clients: Client[];
  products: Product[];
  editing?: Transaction | null;
  defaultType?: TransactionType;
}

const QUICK_COLORS = ["#10b981", "#3b82f6", "#6366f1", "#f43f5e", "#f97316", "#eab308", "#8b5cf6"];

export function TransactionModal({
  open,
  onClose,
  onSaved,
  onCatalogUpdated,
  categories,
  paymentMethods,
  clients,
  products,
  editing,
  defaultType = "income",
}: TransactionModalProps) {
  const [type, setType] = useState<TransactionType>(defaultType);
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState("");
  const [categoryId, setCategoryId] = useState<string>("");
  const [paymentMethod, setPaymentMethod] = useState<string>("Transferencia");
  const [description, setDescription] = useState("");
  const [notes, setNotes] = useState("");
  const [clientId, setClientId] = useState<string>("");
  const [productId, setProductId] = useState<string>("");
  const [quantity, setQuantity] = useState<string>("1");
  const [status, setStatus] = useState<TransactionStatus>("paid");
  const [dueDate, setDueDate] = useState<string>("");
  const [hasIva, setHasIva] = useState<boolean>(false);
  const [deductSupplies, setDeductSupplies] = useState<boolean>(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  // Inline quick-add states
  const [addingCat, setAddingCat] = useState(false);
  const [newCatName, setNewCatName] = useState("");

  const [addingPm, setAddingPm] = useState(false);
  const [newPmName, setNewPmName] = useState("");

  const [addingClient, setAddingClient] = useState(false);
  const [newClientName, setNewClientName] = useState("");

  const [addingProduct, setAddingProduct] = useState(false);
  const [newProductName, setNewProductName] = useState("");
  const [newProductPrice, setNewProductPrice] = useState("");

  const [quickBusy, setQuickBusy] = useState(false);

  // Initialize form only when modal opens or editing/defaultType changes
  useEffect(() => {
    if (!open) return;
    setError("");
    setAddingCat(false);
    setAddingPm(false);
    setAddingClient(false);
    setAddingProduct(false);
    if (editing) {
      setType(editing.type);
      setAmount(String(editing.amount));
      setDate(editing.date);
      setCategoryId(editing.category_id ? String(editing.category_id) : "");
      setPaymentMethod(editing.payment_method || "Transferencia");
      setDescription(editing.description || "");
      setNotes(editing.notes || "");
      setClientId(editing.client_id ? String(editing.client_id) : "");
      setProductId(editing.product_id ? String(editing.product_id) : "");
      setQuantity(String(editing.quantity || 1));
      setStatus(editing.status === "pending" ? "pending" : "paid");
      setDueDate(editing.due_date || "");
      setHasIva(Boolean(editing.has_iva));
      setDeductSupplies(false);
    } else {
      setType(defaultType);
      setAmount("");
      setDate(getTodayISO());
      const firstCat = categories.find((c) => c.type === defaultType);
      setCategoryId(firstCat ? String(firstCat.id) : "");
      setPaymentMethod(paymentMethods[0]?.name || "Transferencia");
      setDescription("");
      setNotes("");
      setClientId("");
      setProductId("");
      setQuantity("1");
      setStatus("paid");
      setDueDate("");
      setHasIva(false);
      setDeductSupplies(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editing, defaultType]);

  const filteredCategories = categories.filter((c) => c.type === type);

  const handleTypeChange = (newType: TransactionType) => {
    setType(newType);
    const firstCat = categories.find((c) => c.type === newType);
    setCategoryId(firstCat ? String(firstCat.id) : "");
    setAddingCat(false);
    if (newType === "expense") {
      setClientId("");
      setProductId("");
      setQuantity("1");
      setAddingClient(false);
      setAddingProduct(false);
    }
  };

  const handleProductChange = (newProdId: string) => {
    setProductId(newProdId);
    const prod = products.find((p) => String(p.id) === newProdId);
    if (prod) {
      const qty = Math.max(1, Number(quantity) || 1);
      setAmount(String(prod.price * qty));
      if (!description) {
        setDescription(prod.name);
      }
    }
  };

  const handleQuantityChange = (newQty: string) => {
    setQuantity(newQty);
    const prod = products.find((p) => String(p.id) === productId);
    const qty = Math.max(1, Number(newQty) || 1);
    if (prod) {
      setAmount(String(prod.price * qty));
    }
  };

  // Inline create handlers
  const handleQuickAddCategory = async () => {
    const name = newCatName.trim();
    if (!name) return;
    setQuickBusy(true);
    try {
      const color =
        QUICK_COLORS[categories.length % QUICK_COLORS.length];
      const res = await fetch("/api/categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, type, color, monthly_budget: 0 }),
      });
      if (res.ok) {
        const created = await res.json();
        setCategoryId(String(created.id));
        setNewCatName("");
        setAddingCat(false);
        onCatalogUpdated();
      }
    } finally {
      setQuickBusy(false);
    }
  };

  const handleQuickAddPm = async () => {
    const name = newPmName.trim();
    if (!name) return;
    setQuickBusy(true);
    try {
      const res = await fetch("/api/payment-methods", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      if (res.ok) {
        const created = await res.json();
        setPaymentMethod(created.name);
        setNewPmName("");
        setAddingPm(false);
        onCatalogUpdated();
      }
    } finally {
      setQuickBusy(false);
    }
  };

  const handleQuickAddClient = async () => {
    const name = newClientName.trim();
    if (!name) return;
    setQuickBusy(true);
    try {
      const res = await fetch("/api/clients", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      if (res.ok) {
        const created = await res.json();
        setClientId(String(created.id));
        setNewClientName("");
        setAddingClient(false);
        onCatalogUpdated();
      }
    } finally {
      setQuickBusy(false);
    }
  };

  const handleQuickAddProduct = async () => {
    const name = newProductName.trim();
    const price = Math.max(0, Number(newProductPrice || 0));
    if (!name) return;
    setQuickBusy(true);
    try {
      const res = await fetch("/api/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, type: "product", price, cost: 0 }),
      });
      if (res.ok) {
        const created = await res.json();
        setProductId(String(created.id));
        if (price > 0) {
          const qty = Math.max(1, Number(quantity) || 1);
          setAmount(String(price * qty));
        }
        if (!description) setDescription(created.name);
        setNewProductName("");
        setNewProductPrice("");
        setAddingProduct(false);
        onCatalogUpdated();
      }
    } finally {
      setQuickBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = Number(amount);
    if (!numericAmount || numericAmount <= 0) {
      setError("Ingresa un monto válido mayor a 0.");
      return;
    }

    setSaving(true);
    setError("");
    try {
      const payload = {
        type,
        amount: numericAmount,
        date,
        category_id: categoryId ? Number(categoryId) : null,
        payment_method: paymentMethod,
        description: description.trim(),
        notes: notes.trim(),
        client_id: clientId ? Number(clientId) : null,
        product_id: productId ? Number(productId) : null,
        quantity: Math.max(1, Number(quantity) || 1),
        status,
        due_date: status === "pending" ? dueDate : "",
        has_iva: hasIva,
        deduct_supplies: !editing && type === "income" && deductSupplies,
      };

      const url = editing
        ? `/api/transactions/${editing.id}`
        : "/api/transactions";
      const method = editing ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "No se pudo guardar el movimiento");
      }

      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error inesperado");
    } finally {
      setSaving(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-md"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 18, filter: "blur(6px)" }}
            animate={{ opacity: 1, scale: 1, y: 0, filter: "blur(0px)" }}
            exit={{ opacity: 0, scale: 0.95, y: 12, filter: "blur(4px)" }}
            transition={SPRING_SNAPPY}
            className="w-full max-w-lg rounded-2xl bg-white/95 backdrop-blur-xl shadow-2xl border border-white/80 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <h2 className="text-lg font-semibold text-slate-900">
                {editing ? "Editar movimiento" : "Nuevo movimiento"}
              </h2>
              <button
                onClick={onClose}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                aria-label="Cerrar"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 p-6">
              {/* Type Switch with Shared Element */}
              <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => handleTypeChange("income")}
                  className={`relative flex items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-semibold transition-colors ${
                    type === "income"
                      ? "text-white"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {type === "income" && (
                    <motion.span
                      layoutId="tx-modal-type-pill"
                      transition={SPRING_SNAPPY}
                      className="absolute inset-0 rounded-lg bg-emerald-600 shadow-sm"
                    />
                  )}
                  <ArrowDownLeft className="h-4 w-4 relative z-10" />
                  <span className="relative z-10">Ingreso</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleTypeChange("expense")}
                  className={`relative flex items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-semibold transition-colors ${
                    type === "expense"
                      ? "text-white"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {type === "expense" && (
                    <motion.span
                      layoutId="tx-modal-type-pill"
                      transition={SPRING_SNAPPY}
                      className="absolute inset-0 rounded-lg bg-rose-600 shadow-sm"
                    />
                  )}
                  <ArrowUpRight className="h-4 w-4 relative z-10" />
                  <span className="relative z-10">Gasto</span>
                </button>
              </div>

          {error && (
            <div className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-sm text-rose-700">
              {error}
            </div>
          )}

          {/* Product / Service shortcut for Income */}
          {type === "income" && (
            <div className="space-y-2">
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-medium text-slate-600">
                      Producto / Servicio (opcional)
                    </label>
                    <button
                      type="button"
                      onClick={() => setAddingProduct((v) => !v)}
                      className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-indigo-600 hover:text-indigo-700"
                    >
                      <Plus className="h-3 w-3" />
                      Nuevo
                    </button>
                  </div>
                  <select
                    value={productId}
                    onChange={(e) => handleProductChange(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                  >
                    <option value="">— Seleccionar —</option>
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} (${p.price.toLocaleString("es-CL")})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Cantidad
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={quantity}
                    onChange={(e) => handleQuantityChange(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              </div>

              {addingProduct && (
                <div className="flex items-center gap-2 rounded-xl bg-indigo-50/70 border border-indigo-100 p-2.5">
                  <input
                    type="text"
                    placeholder="Nombre del producto/servicio"
                    value={newProductName}
                    onChange={(e) => setNewProductName(e.target.value)}
                    className="flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs focus:border-indigo-500 focus:outline-none"
                  />
                  <input
                    type="number"
                    min="0"
                    placeholder="Precio"
                    value={newProductPrice}
                    onChange={(e) => setNewProductPrice(e.target.value)}
                    className="w-24 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs focus:border-indigo-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={quickBusy || !newProductName.trim()}
                    onClick={handleQuickAddProduct}
                    className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                  >
                    <Check className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              {!editing &&
                productId &&
                (products.find((p) => String(p.id) === productId)?.recipe_count ||
                  0) > 0 && (
                  <label className="flex items-center gap-2 rounded-xl bg-emerald-50/80 border border-emerald-200 px-3 py-2 text-xs text-emerald-900 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={deductSupplies}
                      onChange={(e) => setDeductSupplies(e.target.checked)}
                      className="rounded border-emerald-300 text-emerald-600 focus:ring-emerald-500"
                    />
                    <span>
                      <strong>Descontar insumos del stock automáticamente</strong>{" "}
                      según la receta de este producto
                    </span>
                  </label>
                )}
            </div>
          )}

          {/* Amount & Date */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Monto *
              </label>
              <input
                type="number"
                step="any"
                min="1"
                required
                placeholder="Ej: 45000"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Fecha *
              </label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>

          {/* Category & Payment Method */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-medium text-slate-600">
                  Categoría
                </label>
                <button
                  type="button"
                  onClick={() => setAddingCat((v) => !v)}
                  className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-indigo-600 hover:text-indigo-700"
                >
                  <Plus className="h-3 w-3" />
                  Agregar opción
                </button>
              </div>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              >
                <option value="">Sin categoría</option>
                {filteredCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              {addingCat && (
                <div className="flex items-center gap-1.5 rounded-xl bg-indigo-50/70 border border-indigo-100 p-2">
                  <input
                    type="text"
                    placeholder={`Nueva categoría de ${type === "income" ? "ingreso" : "gasto"}`}
                    value={newCatName}
                    onChange={(e) => setNewCatName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleQuickAddCategory();
                      }
                    }}
                    className="flex-1 min-w-0 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs focus:border-indigo-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={quickBusy || !newCatName.trim()}
                    onClick={handleQuickAddCategory}
                    className="inline-flex items-center justify-center rounded-lg bg-indigo-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                  >
                    <Check className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-medium text-slate-600">
                  Método de pago
                </label>
                <button
                  type="button"
                  onClick={() => setAddingPm((v) => !v)}
                  className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-indigo-600 hover:text-indigo-700"
                >
                  <Plus className="h-3 w-3" />
                  Agregar opción
                </button>
              </div>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              >
                {paymentMethods.map((pm) => (
                  <option key={pm.id} value={pm.name}>
                    {pm.name}
                  </option>
                ))}
              </select>
              {addingPm && (
                <div className="flex items-center gap-1.5 rounded-xl bg-indigo-50/70 border border-indigo-100 p-2">
                  <input
                    type="text"
                    placeholder="Ej: Mach, Tenpo, Cheque..."
                    value={newPmName}
                    onChange={(e) => setNewPmName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleQuickAddPm();
                      }
                    }}
                    className="flex-1 min-w-0 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs focus:border-indigo-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={quickBusy || !newPmName.trim()}
                    onClick={handleQuickAddPm}
                    className="inline-flex items-center justify-center rounded-lg bg-indigo-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                  >
                    <Check className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Client (optional for income) */}
          {type === "income" && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-medium text-slate-600">
                  Cliente (opcional)
                </label>
                <button
                  type="button"
                  onClick={() => setAddingClient((v) => !v)}
                  className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-indigo-600 hover:text-indigo-700"
                >
                  <Plus className="h-3 w-3" />
                  Nuevo cliente
                </button>
              </div>
              <select
                value={clientId}
                onChange={(e) => setClientId(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              >
                <option value="">— Sin cliente asociado —</option>
                {clients.map((cl) => (
                  <option key={cl.id} value={cl.id}>
                    {cl.name}
                  </option>
                ))}
              </select>
              {addingClient && (
                <div className="flex items-center gap-1.5 rounded-xl bg-indigo-50/70 border border-indigo-100 p-2">
                  <input
                    type="text"
                    placeholder="Nombre del cliente o empresa"
                    value={newClientName}
                    onChange={(e) => setNewClientName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleQuickAddClient();
                      }
                    }}
                    className="flex-1 min-w-0 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs focus:border-indigo-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={quickBusy || !newClientName.trim()}
                    onClick={handleQuickAddClient}
                    className="inline-flex items-center justify-center rounded-lg bg-indigo-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                  >
                    <Check className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Status (Paid vs Pending) & IVA 19% */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl bg-slate-50 border border-slate-200/80 p-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Estado del pago
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setStatus("paid")}
                  className={`rounded-lg py-1.5 text-xs font-semibold border transition ${
                    status === "paid"
                      ? "bg-emerald-600 text-white border-emerald-600"
                      : "bg-white text-slate-600 border-slate-200 hover:bg-slate-100"
                  }`}
                >
                  Pagado
                </button>
                <button
                  type="button"
                  onClick={() => setStatus("pending")}
                  className={`rounded-lg py-1.5 text-xs font-semibold border transition ${
                    status === "pending"
                      ? "bg-amber-500 text-white border-amber-500"
                      : "bg-white text-slate-600 border-slate-200 hover:bg-slate-100"
                  }`}
                >
                  {type === "income" ? "Por cobrar" : "Por pagar"}
                </button>
              </div>
              {status === "pending" && (
                <div className="mt-2">
                  <label className="block text-[11px] font-medium text-slate-500 mb-0.5">
                    Fecha de vencimiento (opcional)
                  </label>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              )}
            </div>

            <div className="flex flex-col justify-center">
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={hasIva}
                  onChange={(e) => setHasIva(e.target.checked)}
                  className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                Con boleta / factura (IVA 19%)
              </label>
              {hasIva && Number(amount) > 0 && (
                <p className="mt-1.5 text-[11px] text-slate-500">
                  Neto:{" "}
                  <strong className="text-slate-700">
                    ${Math.round(Number(amount) / 1.19).toLocaleString("es-CL")}
                  </strong>{" "}
                  · IVA:{" "}
                  <strong className="text-indigo-700">
                    $
                    {Math.round(
                      Number(amount) - Number(amount) / 1.19
                    ).toLocaleString("es-CL")}
                  </strong>
                </p>
              )}
            </div>
          </div>

          {/* Description */}
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Descripción
            </label>
            <input
              type="text"
              placeholder={
                type === "income"
                  ? "Ej: Venta de pack mensual"
                  : "Ej: Compra de insumos o pago de publicidad"
              }
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>

          {/* Notes */}
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Notas (opcional)
            </label>
            <textarea
              rows={2}
              placeholder="Detalles adicionales, número de boleta o factura..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none resize-none"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className={`rounded-lg px-5 py-2 text-sm font-semibold text-white shadow-xs transition disabled:opacity-60 ${
                type === "income"
                  ? "bg-emerald-600 hover:bg-emerald-700"
                  : "bg-rose-600 hover:bg-rose-700"
              }`}
            >
              {saving
                ? "Guardando..."
                : editing
                ? "Guardar cambios"
                : "Registrar"}
            </button>
          </div>
        </form>
      </motion.div>
    </motion.div>
      )}
    </AnimatePresence>
  );
}
