"use client";

import React, { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Package, Users, Plus, Trash2, Mail, Phone, Boxes, X, Check } from "lucide-react";
import { DockIcon, SPRING_SNAPPY } from "./MotionPrimitives";
import type {
  AppSettings,
  Client,
  Product,
  ProductSupplyItem,
  Supply,
} from "@/lib/types";
import { formatCurrency } from "@/lib/format";

interface ExtendedClient extends Client {
  total_billed?: number;
  tx_count?: number;
}

interface ExtendedProduct extends Product {
  units_sold?: number;
  total_revenue?: number;
  recipe_cost?: number;
  recipe_count?: number;
}

interface CatalogViewProps {
  products: ExtendedProduct[];
  clients: ExtendedClient[];
  supplies: Supply[];
  settings: AppSettings;
  onRefresh: () => void;
}

export function CatalogView({
  products,
  clients,
  supplies,
  settings,
  onRefresh,
}: CatalogViewProps) {
  const [subTab, setSubTab] = useState<"products" | "clients">("products");
  const fmt = (n: number) => formatCurrency(n, settings.currency, settings.locale);

  // Recipe modal state
  const [recipeProduct, setRecipeProduct] = useState<ExtendedProduct | null>(null);
  const [recipeItems, setRecipeItems] = useState<
    { supply_id: number; quantity: string }[]
  >([]);
  const [recipeLoading, setRecipeLoading] = useState(false);
  const [savingRecipe, setSavingRecipe] = useState(false);
  const [syncCost, setSyncCost] = useState(true);

  const openRecipeModal = async (prod: ExtendedProduct) => {
    setRecipeProduct(prod);
    setRecipeLoading(true);
    setSyncCost(true);
    try {
      const res = await fetch(`/api/products/${prod.id}/supplies`);
      if (res.ok) {
        const rows: ProductSupplyItem[] = await res.json();
        setRecipeItems(
          rows.map((r) => ({
            supply_id: r.supply_id,
            quantity: String(r.quantity),
          }))
        );
      } else {
        setRecipeItems([]);
      }
    } finally {
      setRecipeLoading(false);
    }
  };

  const addRecipeRow = () => {
    const usedIds = new Set(recipeItems.map((i) => i.supply_id));
    const nextSupply = supplies.find((s) => !usedIds.has(s.id)) || supplies[0];
    if (!nextSupply) return;
    setRecipeItems((prev) => [
      ...prev,
      { supply_id: nextSupply.id, quantity: "1" },
    ]);
  };

  const saveRecipe = async () => {
    if (!recipeProduct) return;
    setSavingRecipe(true);
    try {
      await fetch(`/api/products/${recipeProduct.id}/supplies`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: recipeItems
            .map((i) => ({
              supply_id: Number(i.supply_id),
              quantity: Number(i.quantity || 0),
            }))
            .filter((i) => i.supply_id > 0 && i.quantity > 0),
          sync_cost: syncCost,
        }),
      });
      setRecipeProduct(null);
      onRefresh();
    } finally {
      setSavingRecipe(false);
    }
  };

  const computedRecipeCost = recipeItems.reduce((acc, item) => {
    const s = supplies.find((sup) => sup.id === item.supply_id);
    if (!s) return acc;
    return acc + s.unit_cost * Number(item.quantity || 0);
  }, 0);

  // Product form
  const [pName, setPName] = useState("");
  const [pType, setPType] = useState<"product" | "service">("product");
  const [pPrice, setPPrice] = useState("");
  const [pCost, setPCost] = useState("");
  const [pSku, setPSku] = useState("");

  // Client form
  const [cName, setCName] = useState("");
  const [cEmail, setCEmail] = useState("");
  const [cPhone, setCPhone] = useState("");
  const [cNotes, setCNotes] = useState("");

  const handleAddProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pName.trim()) return;
    await fetch("/api/products", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: pName.trim(),
        type: pType,
        price: Number(pPrice || 0),
        cost: Number(pCost || 0),
        sku: pSku.trim(),
      }),
    });
    setPName("");
    setPPrice("");
    setPCost("");
    setPSku("");
    onRefresh();
  };

  const handleDeleteProduct = async (id: number) => {
    if (!confirm("¿Eliminar este producto/servicio del catálogo?")) return;
    await fetch(`/api/products/${id}`, { method: "DELETE" });
    onRefresh();
  };

  const handleAddClient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cName.trim()) return;
    await fetch("/api/clients", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: cName.trim(),
        email: cEmail.trim(),
        phone: cPhone.trim(),
        notes: cNotes.trim(),
      }),
    });
    setCName("");
    setCEmail("");
    setCPhone("");
    setCNotes("");
    onRefresh();
  };

  const handleDeleteClient = async (id: number) => {
    if (!confirm("¿Eliminar este cliente? Sus movimientos históricos se mantendrán."))
      return;
    await fetch(`/api/clients/${id}`, { method: "DELETE" });
    onRefresh();
  };

  return (
    <div className="space-y-6">
      {/* Sub-tabs (Shared Element + Glass Blur) */}
      <div className="inline-flex rounded-xl glass-surface p-1 border border-white/80 shadow-xs">
        <button
          onClick={() => setSubTab("products")}
          className={`relative inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${
            subTab === "products"
              ? "text-white"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          {subTab === "products" && (
            <motion.span
              layoutId="catalog-subtab-pill"
              transition={SPRING_SNAPPY}
              className="absolute inset-0 rounded-lg bg-slate-900 shadow-sm"
            />
          )}
          <DockIcon className="relative z-10" scale={1.25}>
            <Package className="h-4 w-4" />
          </DockIcon>
          <span className="relative z-10">
            Productos y Servicios ({products.length})
          </span>
        </button>
        <button
          onClick={() => setSubTab("clients")}
          className={`relative inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${
            subTab === "clients"
              ? "text-white"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          {subTab === "clients" && (
            <motion.span
              layoutId="catalog-subtab-pill"
              transition={SPRING_SNAPPY}
              className="absolute inset-0 rounded-lg bg-slate-900 shadow-sm"
            />
          )}
          <DockIcon className="relative z-10" scale={1.25}>
            <Users className="h-4 w-4" />
          </DockIcon>
          <span className="relative z-10">Clientes ({clients.length})</span>
        </button>
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={subTab}
          initial={{ opacity: 0, y: 10, filter: "blur(5px)" }}
          animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
          exit={{ opacity: 0, y: -6, filter: "blur(3px)" }}
          transition={{ duration: 0.2 }}
        >

      {subTab === "products" ? (
        <div className="space-y-6">
          {/* Add Product Form */}
          <form
            onSubmit={handleAddProduct}
            className="rounded-2xl glass-surface p-5 border border-slate-200/80 shadow-xs space-y-3"
          >
            <h3 className="text-sm font-semibold text-slate-900">
              Agregar Producto o Servicio
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
              <input
                type="text"
                required
                placeholder="Nombre *"
                value={pName}
                onChange={(e) => setPName(e.target.value)}
                className="lg:col-span-2 rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
              <select
                value={pType}
                onChange={(e) =>
                  setPType(e.target.value as "product" | "service")
                }
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              >
                <option value="product">Producto</option>
                <option value="service">Servicio</option>
              </select>
              <input
                type="number"
                min="0"
                required
                placeholder="Precio venta *"
                value={pPrice}
                onChange={(e) => setPPrice(e.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
              <input
                type="number"
                min="0"
                placeholder="Costo unit."
                value={pCost}
                onChange={(e) => setPCost(e.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
              >
                <Plus className="h-4 w-4" />
                Agregar
              </button>
            </div>
          </form>

          {/* Products Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {products.map((p) => {
              const effectiveCost =
                (p.recipe_count || 0) > 0 && (p.recipe_cost || 0) > 0
                  ? Number(p.recipe_cost)
                  : p.cost;
              const margin =
                p.price > 0
                  ? Math.round(((p.price - effectiveCost) / p.price) * 100)
                  : 0;
              return (
                <div
                  key={p.id}
                  className="rounded-2xl glass-surface p-5 border border-slate-200/80 shadow-xs flex flex-col justify-between gap-4"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span
                            className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                              p.type === "product"
                                ? "bg-indigo-50 text-indigo-700"
                                : "bg-cyan-50 text-cyan-700"
                            }`}
                          >
                            {p.type === "product" ? "Producto" : "Servicio"}
                          </span>
                          {(p.recipe_count || 0) > 0 && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                              <Boxes className="h-2.5 w-2.5" />
                              {p.recipe_count} insumo{p.recipe_count === 1 ? "" : "s"}
                            </span>
                          )}
                        </div>
                        <h4 className="mt-1.5 text-sm font-semibold text-slate-900">
                          {p.name}
                        </h4>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openRecipeModal(p)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-indigo-50 hover:text-indigo-600"
                          title="Vincular insumos / receta"
                        >
                          <Boxes className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => handleDeleteProduct(p.id)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          title="Eliminar"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                    <div className="mt-3 grid grid-cols-3 gap-2 text-xs">
                      <div className="rounded-xl bg-slate-50 p-2.5">
                        <p className="text-slate-500">Precio</p>
                        <p className="font-bold text-slate-900 mt-0.5">
                          {fmt(p.price)}
                        </p>
                      </div>
                      <div className="rounded-xl bg-slate-50 p-2.5">
                        <p className="text-slate-500">
                          {(p.recipe_count || 0) > 0 ? "Costo real" : "Costo"}
                        </p>
                        <p className="font-semibold text-slate-700 mt-0.5">
                          {fmt(effectiveCost)}
                        </p>
                      </div>
                      <div
                        className={`rounded-xl p-2.5 ${
                          margin >= 0
                            ? "bg-emerald-50/70 text-emerald-700"
                            : "bg-rose-50 text-rose-700"
                        }`}
                      >
                        <p>Margen</p>
                        <p className="font-bold mt-0.5">{margin}%</p>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500">
                    <span>Vendidos: {p.units_sold || 0} u.</span>
                    <button
                      type="button"
                      onClick={() => openRecipeModal(p)}
                      className="font-semibold text-indigo-600 hover:underline"
                    >
                      {(p.recipe_count || 0) > 0 ? "Editar insumos" : "+ Vincular insumos"}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Product-Supply Recipe Modal */}
          {recipeProduct && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
              <div className="w-full max-w-lg rounded-2xl glass-surface shadow-xl border border-slate-200 max-h-[85vh] flex flex-col">
                <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
                  <div>
                    <h3 className="text-base font-bold text-slate-900">
                      Insumos de: {recipeProduct.name}
                    </h3>
                    <p className="text-xs text-slate-500">
                      Define qué insumos consume cada unidad vendida para calcular costo real y descontar stock
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setRecipeProduct(null)}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>

                <div className="p-5 overflow-y-auto space-y-4 flex-1">
                  {supplies.length === 0 ? (
                    <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 text-xs text-amber-800">
                      Aún no tienes insumos creados. Ve al apartado de <strong>Insumos</strong> para registrarlos primero.
                    </div>
                  ) : recipeLoading ? (
                    <p className="text-xs text-slate-500">Cargando receta...</p>
                  ) : (
                    <>
                      <div className="space-y-2.5">
                        {recipeItems.map((row, idx) => {
                          const sup = supplies.find((s) => s.id === row.supply_id);
                          const subtotal =
                            (sup?.unit_cost || 0) * Number(row.quantity || 0);
                          return (
                            <div
                              key={idx}
                              className="flex items-center gap-2 rounded-xl bg-slate-50 border border-slate-200/80 p-2.5"
                            >
                              <select
                                value={row.supply_id}
                                onChange={(e) => {
                                  const val = Number(e.target.value);
                                  setRecipeItems((prev) =>
                                    prev.map((item, i) =>
                                      i === idx ? { ...item, supply_id: val } : item
                                    )
                                  );
                                }}
                                className="flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs focus:border-indigo-500 focus:outline-none"
                              >
                                {supplies.map((s) => (
                                  <option key={s.id} value={s.id}>
                                    {s.name} ({s.unit} · {fmt(s.unit_cost)})
                                  </option>
                                ))}
                              </select>
                              <input
                                type="number"
                                step="any"
                                min="0.01"
                                value={row.quantity}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setRecipeItems((prev) =>
                                    prev.map((item, i) =>
                                      i === idx ? { ...item, quantity: val } : item
                                    )
                                  );
                                }}
                                className="w-20 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-semibold text-right focus:border-indigo-500 focus:outline-none"
                                title="Cantidad por unidad"
                              />
                              <span className="text-[11px] text-slate-500 w-16 text-right font-medium">
                                {fmt(subtotal)}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setRecipeItems((prev) =>
                                    prev.filter((_, i) => i !== idx)
                                  )
                                }
                                className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          );
                        })}
                      </div>

                      <button
                        type="button"
                        onClick={addRecipeRow}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-dashed border-indigo-300 bg-indigo-50/50 px-3 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-50"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Agregar insumo a la receta
                      </button>

                      <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-2 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="text-slate-600">Costo total de insumos:</span>
                          <strong className="text-sm text-slate-900">
                            {fmt(computedRecipeCost)}
                          </strong>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-slate-600">Ganancia bruta por unidad:</span>
                          <strong
                            className={`text-sm ${
                              recipeProduct.price - computedRecipeCost >= 0
                                ? "text-emerald-600"
                                : "text-rose-600"
                            }`}
                          >
                            {fmt(recipeProduct.price - computedRecipeCost)}
                          </strong>
                        </div>
                        <label className="flex items-center gap-2 pt-1.5 border-t border-slate-200 text-slate-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={syncCost}
                            onChange={(e) => setSyncCost(e.target.checked)}
                            className="rounded border-slate-300 text-indigo-600"
                          />
                          Actualizar automáticamente el costo unitario del producto
                        </label>
                      </div>
                    </>
                  )}
                </div>

                <div className="flex justify-end gap-2 border-t border-slate-100 px-5 py-3.5">
                  <button
                    type="button"
                    onClick={() => setRecipeProduct(null)}
                    className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    disabled={savingRecipe}
                    onClick={saveRecipe}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                  >
                    <Check className="h-3.5 w-3.5" />
                    {savingRecipe ? "Guardando..." : "Guardar receta"}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-6">
          {/* Add Client Form */}
          <form
            onSubmit={handleAddClient}
            className="rounded-2xl glass-surface p-5 border border-slate-200/80 shadow-xs space-y-3"
          >
            <h3 className="text-sm font-semibold text-slate-900">
              Agregar Cliente
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <input
                type="text"
                required
                placeholder="Nombre / Empresa *"
                value={cName}
                onChange={(e) => setCName(e.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
              <input
                type="email"
                placeholder="Correo electrónico"
                value={cEmail}
                onChange={(e) => setCEmail(e.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
              <input
                type="text"
                placeholder="Teléfono"
                value={cPhone}
                onChange={(e) => setCPhone(e.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
              <input
                type="text"
                placeholder="Notas"
                value={cNotes}
                onChange={(e) => setCNotes(e.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
              >
                <Plus className="h-4 w-4" />
                Agregar
              </button>
            </div>
          </form>

          {/* Clients Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {clients.map((cl) => (
              <div
                key={cl.id}
                className="rounded-2xl glass-surface p-5 border border-slate-200/80 shadow-xs flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-start justify-between">
                    <h4 className="text-sm font-semibold text-slate-900">
                      {cl.name}
                    </h4>
                    <button
                      onClick={() => handleDeleteClient(cl.id)}
                      className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="mt-2 space-y-1 text-xs text-slate-500">
                    {cl.email && (
                      <p className="flex items-center gap-1.5">
                        <Mail className="h-3.5 w-3.5" /> {cl.email}
                      </p>
                    )}
                    {cl.phone && (
                      <p className="flex items-center gap-1.5">
                        <Phone className="h-3.5 w-3.5" /> {cl.phone}
                      </p>
                    )}
                    {cl.notes && <p className="pt-1 text-slate-600">{cl.notes}</p>}
                  </div>
                </div>
                <div className="flex items-center justify-between border-t border-slate-100 pt-3 text-xs">
                  <span className="text-slate-500">
                    {cl.tx_count || 0} operaciones
                  </span>
                  <span className="font-semibold text-emerald-700">
                    Facturado: {fmt(cl.total_billed || 0)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
