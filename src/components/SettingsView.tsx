"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Save,
  RotateCcw,
  Trash2,
  CheckCircle2,
  Upload,
  Palette,
  Lock,
  ImageIcon,
  LogOut,
  AlertCircle,
  Download,
  HardDriveUpload,
} from "lucide-react";
import { CURRENCY_OPTIONS, type AppSettings, type AuthUser } from "@/lib/types";

interface SettingsViewProps {
  settings: AppSettings;
  user: AuthUser | null;
  onRefresh: () => void;
  onPreviewTheme: (patch: Partial<AppSettings>) => void;
  onLogout: () => void;
}

const PRIMARY_PRESETS = [
  { name: "Índigo", hex: "#4f46e5" },
  { name: "Esmeralda", hex: "#059669" },
  { name: "Azul", hex: "#2563eb" },
  { name: "Violeta", hex: "#7c3aed" },
  { name: "Rosa", hex: "#e11d48" },
  { name: "Naranja", hex: "#ea580c" },
  { name: "Turquesa", hex: "#0d9488" },
  { name: "Grafito", hex: "#334155" },
];

const SIDEBAR_PRESETS = [
  { name: "Noche", hex: "#020617" },
  { name: "Azul Marino", hex: "#0f172a" },
  { name: "Bosque", hex: "#052e16" },
  { name: "Índigo Oscuro", hex: "#1e1b4b" },
  { name: "Vino", hex: "#4c0519" },
  { name: "Blanco", hex: "#ffffff" },
];

const BG_PRESETS = [
  { name: "Amanecer Suave", hex: "#f4f7ff" },
  { name: "Crema Cálida", hex: "#fdf8f2" },
  { name: "Menta Serena", hex: "#eefbf5" },
  { name: "Brisa Océano", hex: "#eef7ff" },
  { name: "Lavanda Pastel", hex: "#f6f2ff" },
  { name: "Gris Neutro", hex: "#f8fafc" },
];

export function SettingsView({
  settings,
  user,
  onRefresh,
  onPreviewTheme,
  onLogout,
}: SettingsViewProps) {
  const [businessName, setBusinessName] = useState(settings.business_name);
  const [currency, setCurrency] = useState(settings.currency);
  const [primaryColor, setPrimaryColor] = useState(settings.primary_color || "#4f46e5");
  const [sidebarColor, setSidebarColor] = useState(settings.sidebar_color || "#020617");
  const [bgColor, setBgColor] = useState(settings.bg_color || "#f8fafc");

  const [saving, setSaving] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Password change state
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");
  const [savingPass, setSavingPass] = useState(false);
  const [passMsg, setPassMsg] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );

  const logoInputRef = useRef<HTMLInputElement>(null);
  const backupInputRef = useRef<HTMLInputElement>(null);
  const [restoringBackup, setRestoringBackup] = useState(false);

  const handleRestoreBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (
      !confirm(
        "¿Restaurar este respaldo? Reemplazará los datos actuales por los del archivo seleccionado."
      )
    ) {
      if (backupInputRef.current) backupInputRef.current.value = "";
      return;
    }
    setRestoringBackup(true);
    setMsg(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/backup", { method: "POST", body: fd });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMsg({ type: "err", text: data.error || "Error al restaurar respaldo" });
      } else {
        setMsg({ type: "ok", text: "Respaldo restaurado correctamente." });
        onRefresh();
      }
    } finally {
      setRestoringBackup(false);
      if (backupInputRef.current) backupInputRef.current.value = "";
    }
  };

  useEffect(() => {
    setBusinessName(settings.business_name);
    setCurrency(settings.currency);
    setPrimaryColor(settings.primary_color || "#4f46e5");
    setSidebarColor(settings.sidebar_color || "#020617");
    setBgColor(settings.bg_color || "#f8fafc");
  }, [settings]);

  const colorSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const persistColors = (patch: Partial<AppSettings>) => {
    if (colorSaveTimerRef.current) clearTimeout(colorSaveTimerRef.current);
    colorSaveTimerRef.current = setTimeout(() => {
      fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      }).catch(() => {});
    }, 220);
  };

  const updateColor = (
    field: "primary_color" | "sidebar_color" | "bg_color",
    val: string
  ) => {
    if (field === "primary_color") setPrimaryColor(val);
    if (field === "sidebar_color") setSidebarColor(val);
    if (field === "bg_color") setBgColor(val);
    onPreviewTheme({ [field]: val });
    persistColors({ [field]: val });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    try {
      const opt = CURRENCY_OPTIONS.find((c) => c.code === currency);
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          business_name: businessName,
          currency,
          locale: opt?.locale || "es-CL",
          primary_color: primaryColor,
          sidebar_color: sidebarColor,
          bg_color: bgColor,
        }),
      });
      if (!res.ok) throw new Error("No se pudo guardar");
      setMsg({ type: "ok", text: "Ajustes y colores guardados correctamente." });
      onRefresh();
      setTimeout(() => setMsg(null), 3500);
    } catch {
      setMsg({ type: "err", text: "Error al guardar la configuración." });
    } finally {
      setSaving(false);
    }
  };

  const handleResetColors = () => {
    const defaults = {
      primary_color: "#4f46e5",
      sidebar_color: "#020617",
      bg_color: "#f4f7ff",
    };
    setPrimaryColor(defaults.primary_color);
    setSidebarColor(defaults.sidebar_color);
    setBgColor(defaults.bg_color);
    onPreviewTheme(defaults);
    persistColors(defaults);
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingLogo(true);
    setMsg(null);
    try {
      const fd = new FormData();
      fd.append("logo", file);
      const res = await fetch("/api/logo", { method: "POST", body: fd });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMsg({ type: "err", text: data.error || "Error al subir logo" });
      } else {
        setMsg({ type: "ok", text: "Logo actualizado correctamente." });
        onRefresh();
      }
    } finally {
      setUploadingLogo(false);
      if (logoInputRef.current) logoInputRef.current.value = "";
    }
  };

  const handleRemoveLogo = async () => {
    if (!confirm("¿Quitar el logo actual?")) return;
    await fetch("/api/logo", { method: "DELETE" });
    onRefresh();
    setMsg({ type: "ok", text: "Logo eliminado." });
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPassMsg(null);
    if (newPassword !== confirmNewPassword) {
      setPassMsg({ type: "err", text: "Las nuevas claves no coinciden." });
      return;
    }
    setSavingPass(true);
    try {
      const res = await fetch("/api/auth/password", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          current_password: currentPassword,
          new_password: newPassword,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setPassMsg({ type: "err", text: data.error || "Error al cambiar clave" });
      } else {
        setPassMsg({ type: "ok", text: "Clave actualizada correctamente." });
        setCurrentPassword("");
        setNewPassword("");
        setConfirmNewPassword("");
      }
    } finally {
      setSavingPass(false);
    }
  };

  const handleAction = async (action: "clear_data" | "load_demo") => {
    const confirmText =
      action === "clear_data"
        ? "¿Seguro que deseas borrar todos los movimientos, metas, clientes y productos para empezar desde cero? (Tus categorías, usuario, logo y colores se mantendrán)."
        : "¿Recargar los datos de ejemplo? Esto reemplazará los movimientos actuales.";
    if (!confirm(confirmText)) return;

    await fetch("/api/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
    onRefresh();
    setMsg({
      type: "ok",
      text:
        action === "clear_data"
          ? "Datos limpiados. ¡Listo para cargar tu emprendimiento!"
          : "Datos de ejemplo recargados.",
    });
  };

  return (
    <div className="max-w-3xl space-y-6">
      {msg && (
        <div
          className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-xs font-medium ${
            msg.type === "ok"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-rose-50 border-rose-200 text-rose-800"
          }`}
        >
          {msg.type === "ok" ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          {msg.text}
        </div>
      )}

      {/* Logo & Identity */}
      <div className="rounded-2xl glass-surface p-6 border border-slate-200/80 shadow-xs space-y-5">
        <div className="flex items-center gap-2">
          <ImageIcon className="h-5 w-5 text-slate-600" />
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Logo e Identidad del Emprendimiento
            </h2>
            <p className="text-xs text-slate-500">
              Sube el logo de tu marca y configura nombre y moneda
            </p>
          </div>
        </div>

        {/* Logo Uploader */}
        <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-slate-100 bg-slate-50/70 p-4">
          <div className="h-16 w-16 rounded-2xl border border-slate-200 bg-white flex items-center justify-center overflow-hidden shrink-0">
            {settings.logo_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={settings.logo_url}
                alt="Logo"
                className="h-full w-full object-contain p-1"
              />
            ) : (
              <ImageIcon className="h-7 w-7 text-slate-300" />
            )}
          </div>
          <div className="flex-1 min-w-[200px]">
            <p className="text-sm font-medium text-slate-800">
              Logo del emprendimiento
            </p>
            <p className="text-xs text-slate-500">
              PNG, JPG, WebP o SVG (máx. 2 MB). Se mostrará en el menú y en la pantalla de acceso.
            </p>
            <div className="mt-2.5 flex flex-wrap gap-2">
              <input
                ref={logoInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/svg+xml,image/gif"
                onChange={handleLogoUpload}
                className="hidden"
              />
              <button
                type="button"
                disabled={uploadingLogo}
                onClick={() => logoInputRef.current?.click()}
                style={{ backgroundColor: primaryColor }}
                className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-60"
              >
                <Upload className="h-3.5 w-3.5" />
                {uploadingLogo ? "Subiendo..." : "Subir logo"}
              </button>
              {settings.logo_url && (
                <button
                  type="button"
                  onClick={handleRemoveLogo}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-rose-50 hover:text-rose-600 hover:border-rose-200"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Quitar
                </button>
              )}
            </div>
          </div>
        </div>

        <form onSubmit={handleSave} className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Nombre del emprendimiento
              </label>
              <input
                type="text"
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-slate-400 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Moneda principal
              </label>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm focus:border-slate-400 focus:outline-none"
              >
                {CURRENCY_OPTIONS.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Theme Colors */}
          <div className="border-t border-slate-100 pt-5 space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <Palette className="h-4 w-4 text-slate-600" />
                <h3 className="text-sm font-semibold text-slate-900">
                  Colores Personalizables
                </h3>
              </div>
              <button
                type="button"
                onClick={handleResetColors}
                className="text-xs font-medium text-slate-500 hover:text-slate-800 hover:underline"
              >
                Restablecer por defecto
              </button>
            </div>

            {/* Primary Color */}
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-600">
                Color principal (botones y pestaña activa)
              </label>
              <div className="flex flex-wrap items-center gap-2">
                {PRIMARY_PRESETS.map((p) => (
                  <button
                    key={p.hex}
                    type="button"
                    title={p.name}
                    onClick={() => updateColor("primary_color", p.hex)}
                    className={`h-7 w-7 rounded-full border border-black/10 transition ${
                      primaryColor.toLowerCase() === p.hex
                        ? "ring-2 ring-offset-2 ring-slate-900 scale-105"
                        : ""
                    }`}
                    style={{ backgroundColor: p.hex }}
                  />
                ))}
                <label className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-2.5 py-1 text-xs text-slate-600 cursor-pointer hover:bg-slate-50">
                  <input
                    type="color"
                    value={primaryColor}
                    onChange={(e) => updateColor("primary_color", e.target.value)}
                    className="h-5 w-5 cursor-pointer border-0 bg-transparent p-0"
                  />
                  <span>{primaryColor}</span>
                </label>
              </div>
            </div>

            {/* Sidebar Color */}
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-600">
                Color de la barra lateral
              </label>
              <div className="flex flex-wrap items-center gap-2">
                {SIDEBAR_PRESETS.map((p) => (
                  <button
                    key={p.hex}
                    type="button"
                    title={p.name}
                    onClick={() => updateColor("sidebar_color", p.hex)}
                    className={`h-7 w-7 rounded-full border border-slate-300 transition ${
                      sidebarColor.toLowerCase() === p.hex
                        ? "ring-2 ring-offset-2 ring-slate-900 scale-105"
                        : ""
                    }`}
                    style={{ backgroundColor: p.hex }}
                  />
                ))}
                <label className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-2.5 py-1 text-xs text-slate-600 cursor-pointer hover:bg-slate-50">
                  <input
                    type="color"
                    value={sidebarColor}
                    onChange={(e) => updateColor("sidebar_color", e.target.value)}
                    className="h-5 w-5 cursor-pointer border-0 bg-transparent p-0"
                  />
                  <span>{sidebarColor}</span>
                </label>
              </div>
            </div>

            {/* Background Color */}
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-600">
                Color de fondo de la página
              </label>
              <div className="flex flex-wrap items-center gap-2">
                {BG_PRESETS.map((p) => (
                  <button
                    key={p.hex}
                    type="button"
                    title={p.name}
                    onClick={() => updateColor("bg_color", p.hex)}
                    className={`h-7 w-7 rounded-full border border-slate-300 transition ${
                      bgColor.toLowerCase() === p.hex
                        ? "ring-2 ring-offset-2 ring-slate-900 scale-105"
                        : ""
                    }`}
                    style={{ backgroundColor: p.hex }}
                  />
                ))}
                <label className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-2.5 py-1 text-xs text-slate-600 cursor-pointer hover:bg-slate-50">
                  <input
                    type="color"
                    value={bgColor}
                    onChange={(e) => updateColor("bg_color", e.target.value)}
                    className="h-5 w-5 cursor-pointer border-0 bg-transparent p-0"
                  />
                  <span>{bgColor}</span>
                </label>
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            style={{ backgroundColor: primaryColor }}
            className="inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-60"
          >
            <Save className="h-4 w-4" />
            {saving ? "Guardando..." : "Guardar identidad y colores"}
          </button>
        </form>
      </div>

      {/* Account & Password */}
      {user && (
        <div className="rounded-2xl glass-surface p-6 border border-slate-200/80 shadow-xs space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div className="flex items-center gap-2">
              <Lock className="h-5 w-5 text-slate-600" />
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Cuenta y Seguridad
                </h3>
                <p className="text-xs text-slate-500">
                  Sesión iniciada como{" "}
                  <strong className="text-slate-800">{user.display_name}</strong>{" "}
                  (@{user.username})
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <LogOut className="h-3.5 w-3.5" />
              Cerrar sesión
            </button>
          </div>

          {passMsg && (
            <div
              className={`rounded-xl border px-3.5 py-2 text-xs font-medium ${
                passMsg.type === "ok"
                  ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                  : "bg-rose-50 border-rose-200 text-rose-800"
              }`}
            >
              {passMsg.text}
            </div>
          )}

          <form
            onSubmit={handleChangePassword}
            className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end"
          >
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Clave actual
              </label>
              <input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-slate-400 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Nueva clave
              </label>
              <input
                type="password"
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-slate-400 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Confirmar clave
              </label>
              <input
                type="password"
                required
                value={confirmNewPassword}
                onChange={(e) => setConfirmNewPassword(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-slate-400 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={savingPass}
              className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
            >
              {savingPass ? "Cambiando..." : "Cambiar clave"}
            </button>
          </form>
        </div>
      )}

      {/* Cloud Data Management */}
      <div className="rounded-2xl glass-surface p-6 border border-slate-200/80 shadow-xs space-y-4">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">
            Gestión de Datos y Copias de Seguridad (Supabase)
          </h3>
          <p className="text-xs text-slate-500">
            Tus datos se guardan de forma segura y privada en la nube (PostgreSQL / Supabase).
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          <a
            href="/api/backup"
            download
            style={{ backgroundColor: primaryColor }}
            className="inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold text-white hover:opacity-90 transition"
          >
            <Download className="h-4 w-4" />
            Descargar copia de seguridad (.json)
          </a>

          <input
            ref={backupInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleRestoreBackup}
            className="hidden"
          />
          <button
            type="button"
            disabled={restoringBackup}
            onClick={() => backupInputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 disabled:opacity-50"
          >
            <HardDriveUpload className="h-4 w-4" />
            {restoringBackup ? "Restaurando..." : "Restaurar respaldo (.json)"}
          </button>

          <button
            type="button"
            onClick={() => handleAction("clear_data")}
            className="inline-flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
          >
            <Trash2 className="h-4 w-4" />
            Empezar desde cero (limpiar datos)
          </button>

          <button
            type="button"
            onClick={() => handleAction("load_demo")}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            <RotateCcw className="h-4 w-4" />
            Cargar datos de ejemplo
          </button>
        </div>
      </div>
    </div>
  );
}
