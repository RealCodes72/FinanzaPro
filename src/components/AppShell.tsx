"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AnimatePresence, LayoutGroup, motion } from "framer-motion";
import {
  LayoutDashboard,
  ArrowLeftRight,
  Target,
  Package,
  Boxes,
  Calculator,
  Sparkles,
  FileBarChart2,
  Settings,
  Plus,
  Calendar,
  ChevronLeft,
  ChevronRight,
  TrendingUp,
  LogOut,
} from "lucide-react";
import type {
  AppSettings,
  AuthUser,
  Category,
  Client,
  DashboardStats,
  PaymentMethodItem,
  PeriodGranularity,
  Product,
  Supply,
  Transaction,
  TransactionType,
} from "@/lib/types";
import {
  getPeriodBounds,
  getTodayISO,
  shiftAnchorDate,
} from "@/lib/format";
import { DashboardView } from "./DashboardView";
import { TransactionsView } from "./TransactionsView";
import { BudgetsView } from "./BudgetsView";
import { CatalogView } from "./CatalogView";
import { SuppliesView } from "./SuppliesView";
import { OperationsView } from "./OperationsView";
import { AiAssistantView } from "./AiAssistantView";
import { ReportsView } from "./ReportsView";
import { SettingsView } from "./SettingsView";
import { TransactionModal } from "./TransactionModal";
import { AuthScreen } from "./AuthScreen";
import { DockIcon, SPRING_DOCK, SPRING_SNAPPY } from "./MotionPrimitives";

type TabId =
  | "dashboard"
  | "transactions"
  | "budgets"
  | "operations"
  | "catalog"
  | "supplies"
  | "ai"
  | "reports"
  | "settings";

const NAV_ITEMS: {
  id: TabId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "transactions", label: "Movimientos", icon: ArrowLeftRight },
  { id: "operations", label: "Caja y Fijos", icon: Calculator },
  { id: "budgets", label: "Metas y Presupuestos", icon: Target },
  { id: "catalog", label: "Catálogo", icon: Package },
  { id: "supplies", label: "Insumos", icon: Boxes },
  { id: "ai", label: "Asistente IA", icon: Sparkles },
  { id: "reports", label: "Reportes", icon: FileBarChart2 },
  { id: "settings", label: "Ajustes", icon: Settings },
];

const DEFAULT_SETTINGS: AppSettings = {
  business_name: "Mi Emprendimiento",
  currency: "CLP",
  locale: "es-CL",
  logo_url: "",
  primary_color: "#4f46e5",
  sidebar_color: "#020617",
  bg_color: "#f4f7ff",
};

function isLightColor(hex: string): boolean {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.65;
}

export function AppShell() {
  const [authChecked, setAuthChecked] = useState(false);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [hasUsers, setHasUsers] = useState(false);

  const [activeTab, setActiveTab] = useState<TabId>("dashboard");
  const [granularity, setGranularity] = useState<PeriodGranularity>("month");
  const [anchorDate, setAnchorDate] = useState<string>("");

  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethodItem[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [supplies, setSupplies] = useState<Supply[]>([]);
  const [loading, setLoading] = useState(true);

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [modalDefaultType, setModalDefaultType] =
    useState<TransactionType>("income");
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);

  // Check session + public branding on mount
  useEffect(() => {
    if (
      typeof window !== "undefined" &&
      window.location.hash.includes("type=recovery") &&
      window.location.hash.includes("access_token=")
    ) {
      window.location.replace(`/reset-password${window.location.hash}`);
      return;
    }
    setAnchorDate(getTodayISO());
    Promise.all([
      fetch("/api/auth/me", { cache: "no-store" }),
      fetch("/api/settings", { cache: "no-store" }),
    ])
      .then(async ([authRes, setRes]) => {
        if (setRes.ok) {
          const s = await setRes.json();
          setSettings({ ...DEFAULT_SETTINGS, ...s });
        }
        if (authRes.ok) {
          const a = await authRes.json();
          setUser(a.user ?? null);
          setHasUsers(Boolean(a.hasUsers));
        }
      })
      .finally(() => setAuthChecked(true));
  }, []);

  const loadAll = useCallback(async () => {
    if (!anchorDate || !user) return;
    try {
      const bounds = getPeriodBounds(granularity, anchorDate);
      const dashQuery = `granularity=${granularity}&date=${encodeURIComponent(anchorDate)}`;
      const txQuery =
        granularity === "all"
          ? "month=all"
          : `start=${encodeURIComponent(bounds.startDate!)}&end=${encodeURIComponent(bounds.endDate!)}`;

      const [setRes, dashRes, txRes, catRes, pmRes, clRes, prRes, supRes] =
        await Promise.all([
          fetch("/api/settings", { cache: "no-store" }),
          fetch(`/api/dashboard?${dashQuery}`, { cache: "no-store" }),
          fetch(`/api/transactions?${txQuery}`),
          fetch("/api/categories"),
          fetch("/api/payment-methods"),
          fetch("/api/clients"),
          fetch("/api/products"),
          fetch("/api/supplies"),
        ]);

      if (setRes.ok) {
        const s = await setRes.json();
        setSettings({ ...DEFAULT_SETTINGS, ...s });
      }
      if (dashRes.ok) setStats(await dashRes.json());
      if (txRes.ok) setTransactions(await txRes.json());
      if (catRes.ok) setCategories(await catRes.json());
      if (pmRes.ok) setPaymentMethods(await pmRes.json());
      if (clRes.ok) setClients(await clRes.json());
      if (prRes.ok) setProducts(await prRes.json());
      if (supRes.ok) setSupplies(await supRes.json());
    } finally {
      setLoading(false);
    }
  }, [anchorDate, granularity, user]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handlePreviewTheme = (patch: Partial<AppSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  };

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    setHasUsers(true);
  };

  const openQuickAdd = (type: TransactionType = "income") => {
    setEditingTx(null);
    setModalDefaultType(type);
    setModalOpen(true);
  };

  const openEdit = (tx: Transaction) => {
    setEditingTx(tx);
    setModalDefaultType(tx.type);
    setModalOpen(true);
  };

  const handleDeleteTx = async (id: number) => {
    if (!confirm("¿Eliminar este movimiento?")) return;
    await fetch(`/api/transactions/${id}`, { method: "DELETE" });
    loadAll();
  };

  const handleToggleTxStatus = async (tx: Transaction) => {
    const nextStatus = tx.status === "pending" ? "paid" : "pending";
    await fetch(`/api/transactions/${tx.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: nextStatus }),
    });
    loadAll();
  };

  if (!authChecked) {
    return (
      <div
        className="min-h-screen flex items-center justify-center"
        style={{ backgroundColor: settings.bg_color }}
      >
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-slate-200 border-t-indigo-600" />
      </div>
    );
  }

  if (!user) {
    return (
      <AuthScreen
        hasUsers={hasUsers}
        settings={settings}
        onAuthenticated={(u) => {
          setUser(u);
          setHasUsers(true);
        }}
      />
    );
  }

  const activeTitle =
    NAV_ITEMS.find((n) => n.id === activeTab)?.label ?? "Dashboard";
  const sidebarIsLight = isLightColor(settings.sidebar_color || "#020617");
  const primaryColor = settings.primary_color || "#4f46e5";

  return (
    <LayoutGroup>
      <div
        className="min-h-screen flex transition-colors duration-300 relative overflow-x-hidden friendly-mesh-bg"
        style={{ backgroundColor: settings.bg_color || "#f4f7ff" }}
      >
        {/* Ambient Expressive Glow Blobs behind frosted glass */}
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 overflow-hidden z-0"
        >
          <div
            className="absolute -top-28 right-[8%] h-[480px] w-[480px] rounded-full blur-3xl opacity-25 transition-colors duration-500"
            style={{ backgroundColor: primaryColor }}
          />
          <div
            className="absolute top-[30%] -left-24 h-[420px] w-[420px] rounded-full blur-3xl opacity-25"
            style={{ backgroundColor: "#34d399" }}
          />
          <div
            className="absolute -bottom-28 right-[20%] h-[440px] w-[440px] rounded-full blur-3xl opacity-25"
            style={{ backgroundColor: "#fbbf24" }}
          />
        </div>

        {/* Desktop Sidebar */}
        <aside
          className={`hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 z-30 border-r backdrop-blur-xl transition-colors duration-200 ${
            sidebarIsLight
              ? "border-slate-200/80 text-slate-800"
              : "border-white/10 text-slate-200"
          }`}
          style={{ backgroundColor: settings.sidebar_color || "#020617" }}
        >
        <div
          className={`flex items-center gap-2.5 px-6 h-16 border-b ${
            sidebarIsLight ? "border-slate-200" : "border-white/10"
          }`}
        >
          <div
            className="flex h-9 w-9 items-center justify-center rounded-xl overflow-hidden shadow-xs shrink-0"
            style={{
              backgroundColor: settings.logo_url ? "#ffffff" : primaryColor,
            }}
          >
            {settings.logo_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={settings.logo_url}
                alt={settings.business_name}
                className="h-full w-full object-contain p-0.5"
              />
            ) : (
              <TrendingUp className="h-5 w-5 text-white" />
            )}
          </div>
          <div className="min-w-0">
            <p
              className={`text-sm font-bold tracking-tight truncate ${
                sidebarIsLight ? "text-slate-900" : "text-white"
              }`}
            >
              {settings.business_name || "FinanzaPro"}
            </p>
            <p
              className={`text-[11px] truncate ${
                sidebarIsLight ? "text-slate-500" : "text-slate-400"
              }`}
            >
              @{user.username}
            </p>
          </div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <motion.button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                whileHover="hover"
                whileTap={{ scale: 0.97 }}
                className={`relative w-full flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
                  active
                    ? "text-white"
                    : sidebarIsLight
                    ? "text-slate-600 hover:text-slate-900"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="sidebar-active-pill"
                    transition={SPRING_SNAPPY}
                    style={{
                      backgroundColor: primaryColor,
                      boxShadow: `0 6px 20px -4px ${primaryColor}80`,
                    }}
                    className="absolute inset-0 rounded-xl"
                  />
                )}
                <motion.span
                  variants={{
                    hover: { scale: 1.32, y: -1 },
                  }}
                  transition={SPRING_DOCK}
                  className="relative z-10 inline-flex items-center justify-center shrink-0"
                >
                  <Icon className="h-4 w-4" />
                </motion.span>
                <span className="relative z-10">{item.label}</span>
              </motion.button>
            );
          })}
        </nav>

        <div
          className={`p-4 space-y-2 border-t ${
            sidebarIsLight ? "border-slate-200" : "border-white/10"
          }`}
        >
          <button
            onClick={() => openQuickAdd("income")}
            style={{ backgroundColor: primaryColor }}
            className="w-full flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white hover:opacity-90 transition shadow-xs"
          >
            <Plus className="h-4 w-4" />
            Registrar movimiento
          </button>
          <button
            onClick={handleLogout}
            className={`w-full flex items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-medium transition ${
              sidebarIsLight
                ? "text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                : "text-slate-400 hover:bg-white/10 hover:text-white"
            }`}
          >
            <LogOut className="h-3.5 w-3.5" />
            Cerrar sesión
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="relative z-10 flex-1 lg:pl-64 flex flex-col min-w-0 pb-24 lg:pb-0">
        {/* Top Bar (Expressive Glass Blur) */}
        <header className="sticky top-0 z-30 glass-bar border-b border-white/60 shadow-xs px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="flex lg:hidden h-8 w-8 items-center justify-center rounded-lg overflow-hidden shrink-0"
              style={{
                backgroundColor: settings.logo_url ? "#ffffff" : primaryColor,
              }}
            >
              {settings.logo_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={settings.logo_url}
                  alt={settings.business_name}
                  className="h-full w-full object-contain"
                />
              ) : (
                <TrendingUp className="h-4 w-4 text-white" />
              )}
            </div>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-bold text-slate-900 truncate">
                {activeTitle}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 flex-wrap justify-end">
            {/* Granularity Switcher: Día | Semana | Mes | Todo (Shared Element) */}
            <div className="inline-flex rounded-xl bg-slate-200/60 backdrop-blur-md p-0.5 border border-white/70">
              {(
                [
                  { id: "day", label: "Día" },
                  { id: "week", label: "Semana" },
                  { id: "month", label: "Mes" },
                  { id: "all", label: "Todo" },
                ] as { id: PeriodGranularity; label: string }[]
              ).map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setGranularity(g.id)}
                  className={`relative rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                    granularity === g.id
                      ? "text-white"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {granularity === g.id && (
                    <motion.span
                      layoutId="granularity-active-pill"
                      transition={SPRING_SNAPPY}
                      style={{
                        backgroundColor: primaryColor,
                        boxShadow: `0 4px 12px -2px ${primaryColor}70`,
                      }}
                      className="absolute inset-0 rounded-lg"
                    />
                  )}
                  <span className="relative z-10">{g.label}</span>
                </button>
              ))}
            </div>

            {/* Period Navigation */}
            {granularity !== "all" && anchorDate && (
              <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-1.5 py-1">
                <button
                  type="button"
                  onClick={() =>
                    setAnchorDate(shiftAnchorDate(anchorDate, granularity, -1))
                  }
                  className="rounded-lg p-1 text-slate-500 hover:bg-white hover:text-slate-900"
                  title="Período anterior"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>

                {granularity === "month" ? (
                  <input
                    type="month"
                    value={anchorDate.slice(0, 7)}
                    onChange={(e) => {
                      if (e.target.value) setAnchorDate(`${e.target.value}-01`);
                    }}
                    className="bg-transparent text-xs font-semibold text-slate-700 focus:outline-none px-1"
                  />
                ) : granularity === "day" ? (
                  <input
                    type="date"
                    value={anchorDate}
                    onChange={(e) => {
                      if (e.target.value) setAnchorDate(e.target.value);
                    }}
                    className="bg-transparent text-xs font-semibold text-slate-700 focus:outline-none px-1"
                  />
                ) : (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700 px-1.5 whitespace-nowrap">
                    <Calendar className="h-3.5 w-3.5 text-slate-400 hidden sm:inline" />
                    {getPeriodBounds("week", anchorDate).rangeLabel}
                  </span>
                )}

                <button
                  type="button"
                  onClick={() =>
                    setAnchorDate(shiftAnchorDate(anchorDate, granularity, 1))
                  }
                  className="rounded-lg p-1 text-slate-500 hover:bg-white hover:text-slate-900"
                  title="Período siguiente"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  onClick={() => setAnchorDate(getTodayISO())}
                  className="ml-0.5 rounded-lg bg-white border border-slate-200 px-2 py-0.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-100"
                >
                  Hoy
                </button>
              </div>
            )}

            <button
              onClick={() => openQuickAdd("income")}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700 transition"
            >
              <Plus className="h-3.5 w-3.5" />
              Ingreso
            </button>
            <button
              onClick={() => openQuickAdd("expense")}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3 py-2 text-xs font-semibold text-white hover:bg-rose-700 transition"
            >
              <Plus className="h-3.5 w-3.5" />
              Gasto
            </button>
            <button
              onClick={() => openQuickAdd("income")}
              style={{ backgroundColor: primaryColor }}
              className="sm:hidden inline-flex items-center justify-center rounded-xl p-2 text-white"
              aria-label="Nuevo movimiento"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Page Body with Crossfade + Blur Transition */}
        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 12, scale: 0.99, filter: "blur(6px)" }}
              animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
              exit={{ opacity: 0, y: -8, scale: 0.99, filter: "blur(4px)" }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            >
              {activeTab === "dashboard" && (
                <DashboardView
                  stats={stats}
                  loading={loading}
                  settings={settings}
                  onNavigate={(tab) => setActiveTab(tab as TabId)}
                  onQuickAdd={openQuickAdd}
                  onRefresh={loadAll}
                />
              )}

              {activeTab === "transactions" && (
                <TransactionsView
                  transactions={transactions}
                  categories={categories}
                  paymentMethods={paymentMethods}
                  settings={settings}
                  onAdd={openQuickAdd}
                  onEdit={openEdit}
                  onDelete={handleDeleteTx}
                  onToggleStatus={handleToggleTxStatus}
                />
              )}

              {activeTab === "operations" && (
                <OperationsView
                  activeMonth={
                    granularity === "all"
                      ? getTodayISO().slice(0, 7)
                      : anchorDate.slice(0, 7)
                  }
                  anchorDate={anchorDate || getTodayISO()}
                  categories={categories}
                  paymentMethods={paymentMethods}
                  settings={settings}
                  onRefresh={loadAll}
                />
              )}

              {activeTab === "budgets" && (
                <BudgetsView
                  selectedMonth={
                    granularity === "all" ? "all" : anchorDate.slice(0, 7)
                  }
                  stats={stats}
                  categories={categories}
                  settings={settings}
                  onRefresh={loadAll}
                />
              )}

              {activeTab === "catalog" && (
                <CatalogView
                  products={products}
                  clients={clients}
                  supplies={supplies}
                  settings={settings}
                  onRefresh={loadAll}
                />
              )}

              {activeTab === "supplies" && (
                <SuppliesView
                  supplies={supplies}
                  paymentMethods={paymentMethods}
                  settings={settings}
                  onRefresh={loadAll}
                />
              )}

              {activeTab === "ai" && (
                <AiAssistantView
                  granularity={granularity}
                  anchorDate={anchorDate || getTodayISO()}
                  rangeLabel={stats?.rangeLabel || "Período actual"}
                  settings={settings}
                />
              )}

              {activeTab === "reports" && (
                <ReportsView
                  transactions={transactions}
                  stats={stats}
                  settings={settings}
                  selectedMonth={
                    stats?.rangeLabel ||
                    (granularity === "all" ? "all" : anchorDate.slice(0, 7))
                  }
                  onImported={loadAll}
                />
              )}

              {activeTab === "settings" && (
                <SettingsView
                  settings={settings}
                  user={user}
                  onRefresh={loadAll}
                  onPreviewTheme={handlePreviewTheme}
                  onLogout={handleLogout}
                />
              )}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {/* Mobile Floating Dock Navigation (Glass Blur + Shared Element + Magnification) */}
      <nav className="lg:hidden fixed bottom-2.5 inset-x-2.5 z-40 glass-bar border border-white/80 rounded-2xl shadow-xl flex overflow-x-auto py-1.5 px-1.5 gap-0.5">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              style={active ? { color: primaryColor } : undefined}
              className={`relative flex-1 min-w-[58px] flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl text-[10px] font-semibold transition-colors ${
                active ? "" : "text-slate-500"
              }`}
            >
              {active && (
                <motion.span
                  layoutId="mobile-active-pill"
                  transition={SPRING_SNAPPY}
                  style={{ backgroundColor: `${primaryColor}18` }}
                  className="absolute inset-0 rounded-xl"
                />
              )}
              <DockIcon scale={1.32} className="relative z-10">
                <Icon className="h-4 w-4" />
              </DockIcon>
              <span className="relative z-10 truncate max-w-[54px]">
                {item.id === "budgets"
                  ? "Metas"
                  : item.id === "operations"
                  ? "Caja"
                  : item.id === "ai"
                  ? "IA"
                  : item.label}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Transaction Quick-Add / Edit Modal */}
      <TransactionModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onSaved={loadAll}
        onCatalogUpdated={loadAll}
        categories={categories}
        paymentMethods={paymentMethods}
        clients={clients}
        products={products}
        editing={editingTx}
        defaultType={modalDefaultType}
      />
    </div>
    </LayoutGroup>
  );
}
