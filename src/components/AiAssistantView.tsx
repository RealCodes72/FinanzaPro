"use client";

import React, { useState } from "react";
import {
  Sparkles,
  Send,
  RefreshCw,
  Bot,
  User,
  Trash2,
  AlertCircle,
} from "lucide-react";
import type { AppSettings, PeriodGranularity } from "@/lib/types";

interface AiAssistantViewProps {
  granularity: PeriodGranularity;
  anchorDate: string;
  rangeLabel: string;
  settings: AppSettings;
}

interface ChatMessage {
  role: "user" | "model";
  text: string;
}

const QUICK_PROMPTS = [
  "¿Dónde se está escapando más dinero este período?",
  "¿Qué producto me deja mejor margen real?",
  "¿Cuánto necesito vender para cubrir mis gastos fijos?",
  "¿Qué insumos debería reponer urgente?",
  "¿Cómo voy respecto a mi presupuesto inicial y límite de gastos?",
];

function renderFormattedText(text: string) {
  const lines = text.split("\n");
  return (
    <div className="space-y-1.5 text-sm leading-relaxed">
      {lines.map((line, idx) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={idx} className="h-1" />;

        const isBullet = trimmed.startsWith("- ") || trimmed.startsWith("* ");
        const displayLine = isBullet ? trimmed.slice(2) : trimmed;

        // Render **bold** inline segments safely
        const parts = displayLine.split(/(\*\*[^*]+\*\*)/g).map((part, i) => {
          if (part.startsWith("**") && part.endsWith("**")) {
            return (
              <strong key={i} className="font-semibold text-slate-900">
                {part.slice(2, -2)}
              </strong>
            );
          }
          return <React.Fragment key={i}>{part}</React.Fragment>;
        });

        if (trimmed.startsWith("### ")) {
          return (
            <h4 key={idx} className="text-sm font-bold text-slate-900 pt-1">
              {trimmed.slice(4)}
            </h4>
          );
        }
        if (trimmed.startsWith("## ")) {
          return (
            <h3 key={idx} className="text-base font-bold text-slate-900 pt-1.5">
              {trimmed.slice(3)}
            </h3>
          );
        }
        if (isBullet) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span className="mt-2 h-1.5 w-1.5 rounded-full bg-indigo-500 shrink-0" />
              <span>{parts}</span>
            </div>
          );
        }

        return <p key={idx}>{parts}</p>;
      })}
    </div>
  );
}

export function AiAssistantView({
  granularity,
  anchorDate,
  rangeLabel,
  settings,
}: AiAssistantViewProps) {
  const primaryColor = settings.primary_color || "#4f46e5";

  const [summary, setSummary] = useState<string>("");
  const [loadingSummary, setLoadingSummary] = useState(false);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  const handleGenerateSummary = async () => {
    setLoadingSummary(true);
    setError("");
    try {
      const res = await fetch("/api/ai/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "summary",
          granularity,
          date: anchorDate,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "No se pudo generar el diagnóstico.");
        return;
      }
      setSummary(data.reply || "");
    } catch {
      setError("Error de conexión con el servidor.");
    } finally {
      setLoadingSummary(false);
    }
  };

  const sendQuestion = async (q: string) => {
    const clean = q.trim();
    if (!clean || sending) return;
    setError("");
    const nextHistory: ChatMessage[] = [...messages, { role: "user", text: clean }];
    setMessages(nextHistory);
    setInput("");
    setSending(true);

    try {
      const res = await fetch("/api/ai/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "chat",
          question: clean,
          history: messages,
          granularity,
          date: anchorDate,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Error al consultar a Gemini.");
        return;
      }
      setMessages([...nextHistory, { role: "model", text: data.reply || "" }]);
    } catch {
      setError("Error de conexión con el servidor.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-6">
      {error && (
        <div className="rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs font-medium text-rose-800 flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {error}
        </div>
      )}

      {/* Executive AI Diagnosis Card */}
      <div className="rounded-2xl glass-surface border border-slate-200/80 shadow-xs overflow-hidden">
        <div
          className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3"
          style={{
            background: `linear-gradient(90deg, ${primaryColor}14 0%, rgba(255,255,255,0) 75%)`,
          }}
        >
          <div className="flex items-center gap-3">
            <div
              className="flex h-10 w-10 items-center justify-center rounded-xl text-white shadow-xs shrink-0"
              style={{ backgroundColor: primaryColor }}
            >
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Diagnóstico Financiero con Gemini IA
              </h2>
              <p className="text-xs text-slate-500">
                Analiza automáticamente tus números reales de <strong>{rangeLabel}</strong> (presupuesto, gastos, insumos y márgenes)
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={loadingSummary}
            onClick={handleGenerateSummary}
            style={{ backgroundColor: primaryColor }}
            className="inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50 transition shadow-xs"
          >
            <RefreshCw
              className={`h-4 w-4 ${loadingSummary ? "animate-spin" : ""}`}
            />
            {loadingSummary
              ? "Analizando tus datos..."
              : summary
              ? "Actualizar diagnóstico"
              : "Generar diagnóstico ahora"}
          </button>
        </div>

        <div className="p-5">
          {loadingSummary ? (
            <div className="space-y-3 animate-pulse">
              <div className="h-4 w-2/3 rounded bg-slate-100" />
              <div className="h-4 w-full rounded bg-slate-100" />
              <div className="h-4 w-5/6 rounded bg-slate-100" />
              <div className="h-4 w-3/4 rounded bg-slate-100" />
            </div>
          ) : summary ? (
            <div className="text-slate-700">{renderFormattedText(summary)}</div>
          ) : (
            <div className="text-center py-6 space-y-2">
              <p className="text-sm font-medium text-slate-700">
                Haz clic en <strong>Generar diagnóstico ahora</strong> para recibir un análisis ejecutivo de tu emprendimiento.
              </p>
              <p className="text-xs text-slate-400">
                Solo usa tus datos privados de la cuenta actual.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Interactive Financial Chat */}
      <div className="rounded-2xl glass-surface border border-slate-200/80 shadow-xs overflow-hidden flex flex-col">
        <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Bot className="h-4 w-4 text-indigo-600" />
            <h3 className="text-sm font-bold text-slate-900">
              Pregúntale a tu Asistente Financiero
            </h3>
          </div>
          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => setMessages([])}
              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Limpiar chat
            </button>
          )}
        </div>

        {/* Quick prompts */}
        <div className="px-5 py-3 bg-slate-50/70 border-b border-slate-100 flex flex-wrap gap-2">
          {QUICK_PROMPTS.map((q) => (
            <button
              key={q}
              type="button"
              disabled={sending}
              onClick={() => sendQuestion(q)}
              className="rounded-full bg-white border border-slate-200 px-3 py-1 text-xs font-medium text-slate-700 hover:border-indigo-300 hover:text-indigo-700 transition disabled:opacity-50"
            >
              {q}
            </button>
          ))}
        </div>

        {/* Messages */}
        <div className="p-5 space-y-4 max-h-[460px] overflow-y-auto">
          {messages.length === 0 ? (
            <p className="text-center text-xs text-slate-400 py-8">
              Elige una pregunta rápida arriba o consulta sobre tus finanzas, problemas del negocio o cómo usar FinanzaPro.
            </p>
          ) : (
            messages.map((m, idx) => (
              <div
                key={idx}
                className={`flex items-start gap-3 ${
                  m.role === "user" ? "justify-end" : "justify-start"
                }`}
              >
                {m.role === "model" && (
                  <div
                    className="flex h-8 w-8 items-center justify-center rounded-xl text-white shrink-0 mt-0.5"
                    style={{ backgroundColor: primaryColor }}
                  >
                    <Sparkles className="h-4 w-4" />
                  </div>
                )}
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-3 ${
                    m.role === "user"
                      ? "bg-slate-900 text-white text-sm"
                      : "bg-slate-50 border border-slate-200/80 text-slate-700"
                  }`}
                >
                  {m.role === "user" ? m.text : renderFormattedText(m.text)}
                </div>
                {m.role === "user" && (
                  <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-200 text-slate-700 shrink-0 mt-0.5">
                    <User className="h-4 w-4" />
                  </div>
                )}
              </div>
            ))
          )}
          {sending && (
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <RefreshCw className="h-3.5 w-3.5 animate-spin text-indigo-600" />
              Gemini está analizando tus números...
            </div>
          )}
        </div>

        {/* Input */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendQuestion(input);
          }}
          className="p-4 border-t border-slate-100 flex items-center gap-2"
        >
          <input
            type="text"
            placeholder="Ej: ¿Cómo puedo reducir mis gastos o mejorar mi margen este mes?"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={sending}
            className="flex-1 rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-indigo-500 focus:outline-none disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={sending || !input.trim()}
            style={{ backgroundColor: primaryColor }}
            className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50 transition"
          >
            <Send className="h-4 w-4" />
            Enviar
          </button>
        </form>
      </div>
    </div>
  );
}
