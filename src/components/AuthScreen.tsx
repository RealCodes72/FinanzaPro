"use client";

import React, { useState } from "react";
import { TrendingUp, Lock, User, Building2, LogIn, UserPlus } from "lucide-react";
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
  const [mode, setMode] = useState<"login" | "register">(
    hasUsers ? "login" : "register"
  );
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const primary = settings.primary_color || "#4f46e5";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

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
              display_name: displayName || username,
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
      className="min-h-screen flex items-center justify-center p-4"
      style={{ backgroundColor: settings.bg_color || "#f8fafc" }}
    >
      <div className="w-full max-w-md rounded-3xl bg-white p-8 shadow-xl border border-slate-200/80 space-y-6">
        {/* Brand Header */}
        <div className="text-center space-y-2">
          <div
            className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl overflow-hidden shadow-sm border border-slate-100"
            style={{ backgroundColor: primary }}
          >
            <TrendingUp className="h-7 w-7 text-white" />
          </div>
          <h1 className="text-xl font-bold text-slate-900">FinanzaPro</h1>
          <p className="text-xs text-slate-500">
            {!hasUsers
              ? "Crea tu usuario y clave para comenzar a controlar tu emprendimiento"
              : mode === "login"
              ? "Inicia sesión para ver tus estadísticas y finanzas"
              : "Crea una nueva cuenta de acceso"}
          </p>
        </div>

        {/* Mode Tabs */}
        <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => {
              setMode("login");
              setError("");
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

        {error && (
          <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-medium text-rose-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Usuario o correo
            </label>
            <div className="relative">
              <User className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                required
                autoComplete="username"
                placeholder="Ej: juan.perez o correo@gmail.com"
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

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Clave
            </label>
            <div className="relative">
              <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="password"
                required
                autoComplete={
                  mode === "register" ? "new-password" : "current-password"
                }
                placeholder="Mínimo 4 caracteres"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl border border-slate-200 pl-9 pr-3 py-2.5 text-sm focus:border-slate-400 focus:outline-none"
              />
            </div>
          </div>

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
              : mode === "register"
              ? "Crear cuenta y entrar"
              : "Ingresar"}
          </button>
        </form>
      </div>
    </div>
  );
}
