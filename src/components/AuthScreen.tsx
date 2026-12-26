"use client";

import React, { useState } from "react";
import {
  TrendingUp,
  Lock,
  Mail,
  Building2,
  LogIn,
  UserPlus,
  KeyRound,
  ArrowLeft,
  CheckCircle2,
} from "lucide-react";
import type { AppSettings, AuthUser } from "@/lib/types";

interface AuthScreenProps {
  hasUsers: boolean;
  settings: AppSettings;
  onAuthenticated: (user: AuthUser) => void;
}

export function AuthScreen({
  hasUsers,
  settings,
  onAuthenticated,
}: AuthScreenProps) {
  const [mode, setMode] = useState<"login" | "register" | "forgot">(
    hasUsers ? "login" : "register"
  );
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  const primary = settings.primary_color || "#4f46e5";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccessMsg("");

    if (mode === "forgot") {
      setLoading(true);
      try {
        const res = await fetch("/api/auth/forgot-password", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: username }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setError(data.error || "No se pudo enviar el correo de recuperación.");
          return;
        }
        setSuccessMsg(
          data.message ||
            "Revisa tu correo para restablecer tu clave."
        );
      } catch {
        setError("Error de conexión con el servidor.");
      } finally {
        setLoading(false);
      }
      return;
    }

    if (mode === "register" && password !== confirmPassword) {
      setError("Las claves no coinciden.");
      return;
    }

    setLoading(true);
    try {
      const endpoint =
        mode === "register" ? "/api/auth/register" : "/api/auth/login";
      const payload =
        mode === "register"
          ? {
              username,
              display_name: displayName || username.split("@")[0],
              business_name: businessName,
              password,
            }
          : { username, password };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "No se pudo completar la operación.");
        return;
      }

      onAuthenticated(data.user);
    } catch {
      setError("Error de conexión con el servidor.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="min-h-screen flex items-center justify-center p-4 friendly-mesh-bg"
      style={{ backgroundColor: settings.bg_color || "#f4f7ff" }}
    >
      <div className="w-full max-w-md rounded-3xl glass-surface p-8 shadow-xl border border-slate-200/80 space-y-6">
        {/* Brand Header */}
        <div className="text-center space-y-2">
          <div
            className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl overflow-hidden shadow-sm border border-slate-100"
            style={{ backgroundColor: primary }}
          >
            {mode === "forgot" ? (
              <KeyRound className="h-7 w-7 text-white" />
            ) : (
              <TrendingUp className="h-7 w-7 text-white" />
            )}
          </div>
          <h1 className="text-xl font-bold text-slate-900">
            {mode === "forgot" ? "Recuperar contraseña" : "FinanzaPro"}
          </h1>
          <p className="text-xs text-slate-500">
            {mode === "forgot"
              ? "Te enviaremos un enlace a tu correo electrónico para crear una nueva clave"
              : !hasUsers
              ? "Crea tu cuenta con tu correo para comenzar a controlar tu emprendimiento"
              : mode === "login"
              ? "Inicia sesión para ver tus estadísticas y finanzas"
              : "Crea tu cuenta privada (tus datos quedan aislados en la nube)"}
          </p>
        </div>

        {/* Mode Tabs */}
        {mode !== "forgot" ? (
          <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => {
                setMode("login");
                setError("");
                setSuccessMsg("");
              }}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition ${
                mode === "login"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              <LogIn className="h-3.5 w-3.5" />
              Iniciar sesión
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("register");
                setError("");
                setSuccessMsg("");
              }}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition ${
                mode === "register"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              <UserPlus className="h-3.5 w-3.5" />
              Crear usuario
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => {
              setMode("login");
              setError("");
              setSuccessMsg("");
            }}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Volver a Iniciar sesión
          </button>
        )}

        {error && (
          <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-medium text-rose-700">
            {error}
          </div>
        )}

        {successMsg && (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-3 text-xs font-medium text-emerald-800 flex items-start gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-600" />
            <span>{successMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Correo electrónico
            </label>
            <div className="relative">
              <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type={mode === "login" ? "text" : "email"}
                required
                autoComplete="email"
                placeholder="Ej: tu.correo@gmail.com"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full rounded-xl border border-slate-200 pl-9 pr-3 py-2.5 text-sm focus:border-slate-400 focus:outline-none"
              />
            </div>
          </div>

          {mode === "register" && (
            <>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Tu nombre (opcional)
                </label>
                <input
                  type="text"
                  placeholder="Ej: Camila Pérez"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-slate-400 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Nombre de tu emprendimiento (opcional)
                </label>
                <div className="relative">
                  <Building2 className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Ej: Tienda Austral"
                    value={businessName}
                    onChange={(e) => setBusinessName(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 pl-9 pr-3 py-2.5 text-sm focus:border-slate-400 focus:outline-none"
                  />
                </div>
              </div>
            </>
          )}

          {mode !== "forgot" && (
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-medium text-slate-600">
                  Clave
                </label>
                {mode === "login" && (
                  <button
                    type="button"
                    onClick={() => {
                      setMode("forgot");
                      setError("");
                      setSuccessMsg("");
                    }}
                    className="text-[11px] font-semibold text-indigo-600 hover:underline"
                  >
                    ¿Olvidaste tu contraseña?
                  </button>
                )}
              </div>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type="password"
                  required
                  autoComplete={
                    mode === "register" ? "new-password" : "current-password"
                  }
                  placeholder="Mínimo 6 caracteres"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 pl-9 pr-3 py-2.5 text-sm focus:border-slate-400 focus:outline-none"
                />
              </div>
            </div>
          )}

          {mode === "register" && (
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Confirmar clave
              </label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type="password"
                  required
                  autoComplete="new-password"
                  placeholder="Repite tu clave"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 pl-9 pr-3 py-2.5 text-sm focus:border-slate-400 focus:outline-none"
                />
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            style={{ backgroundColor: primary }}
            className="w-full rounded-xl py-2.5 text-sm font-semibold text-white shadow-sm hover:opacity-95 transition disabled:opacity-60"
          >
            {loading
              ? "Procesando..."
              : mode === "forgot"
              ? "Enviar enlace de recuperación"
              : mode === "register"
              ? "Crear cuenta y entrar"
              : "Ingresar"}
          </button>
        </form>
      </div>
    </div>
  );
}
