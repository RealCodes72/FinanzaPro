"use client";

import React, { useRef, useState } from "react";
import {
  FileSpreadsheet,
  FileText,
  Download,
  Upload,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import * as XLSX from "xlsx";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import type { AppSettings, DashboardStats, Transaction } from "@/lib/types";
import { formatCurrency } from "@/lib/format";

interface ReportsViewProps {
  transactions: Transaction[];
  stats: DashboardStats | null;
  settings: AppSettings;
  selectedMonth: string;
  onImported: () => void;
}

export function ReportsView({
  transactions,
  stats,
  settings,
  selectedMonth,
  onImported,
}: ReportsViewProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [importStatus, setImportStatus] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [importing, setImporting] = useState(false);

  const fmt = (n: number) => formatCurrency(n, settings.currency, settings.locale);
  const periodLabel = selectedMonth === "all" ? "Historico" : selectedMonth;

  const buildRows = () =>
    transactions.map((tx) => ({
      Fecha: tx.date,
      Tipo: tx.type === "income" ? "Ingreso" : "Gasto",
      Categoria: tx.category_name || "Sin categoría",
      Descripcion: tx.description || "",
      MetodoPago: tx.payment_method || "",
      Cliente: tx.client_name || "",
      Producto: tx.product_name || "",
      Cantidad: tx.quantity || 1,
      Monto: tx.amount,
      Notas: tx.notes || "",
    }));

  const exportCSV = () => {
    const rows = buildRows();
    const ws = XLSX.utils.json_to_sheet(rows);
    const csv = XLSX.utils.sheet_to_csv(ws);
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `FinanzaPro_${periodLabel}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportExcel = () => {
    const wb = XLSX.utils.book_new();
    const wsTx = XLSX.utils.json_to_sheet(buildRows());
    XLSX.utils.book_append_sheet(wb, wsTx, "Movimientos");

    if (stats) {
      const summary = [
        { Metrica: "Emprendimiento", Valor: settings.business_name },
        { Metrica: "Período", Valor: periodLabel },
        { Metrica: "Ingresos Totales", Valor: stats.totalIncome },
        { Metrica: "Gastos Totales", Valor: stats.totalExpense },
        { Metrica: "Balance Neto", Valor: stats.netBalance },
        { Metrica: "Margen (%)", Valor: `${stats.profitMargin}%` },
      ];
      const wsSum = XLSX.utils.json_to_sheet(summary);
      XLSX.utils.book_append_sheet(wb, wsSum, "Resumen");
    }

    XLSX.writeFile(wb, `FinanzaPro_${periodLabel}.xlsx`);
  };

  const exportPDF = () => {
    const doc = new jsPDF();
    doc.setFontSize(18);
    doc.text(`${settings.business_name} — Reporte Financiero`, 14, 18);
    doc.setFontSize(10);
    doc.setTextColor(100);
    doc.text(`Período: ${periodLabel} | Moneda: ${settings.currency}`, 14, 25);

    if (stats) {
      autoTable(doc, {
        startY: 32,
        head: [["Ingresos", "Gastos", "Balance Neto", "Margen"]],
        body: [
          [
            fmt(stats.totalIncome),
            fmt(stats.totalExpense),
            fmt(stats.netBalance),
            `${stats.profitMargin}%`,
          ],
        ],
        theme: "grid",
        headStyles: { fillColor: [15, 23, 42] },
      });
    }

    const startY =
      (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable
        ?.finalY ?? 52;

    autoTable(doc, {
      startY: startY + 8,
      head: [["Fecha", "Tipo", "Categoría", "Descripción", "Método", "Monto"]],
      body: transactions.map((tx) => [
        tx.date,
        tx.type === "income" ? "Ingreso" : "Gasto",
        tx.category_name || "Sin categoría",
        tx.description || "-",
        tx.payment_method,
        `${tx.type === "income" ? "+" : "-"}${fmt(tx.amount)}`,
      ]),
      styles: { fontSize: 8 },
      headStyles: { fillColor: [79, 70, 229] },
    });

    doc.save(`FinanzaPro_${periodLabel}.pdf`);
  };

  const downloadTemplate = () => {
    const sample = [
      {
        Fecha: new Date().toISOString().slice(0, 10),
        Tipo: "Ingreso",
        Categoria: "Ventas de Productos",
        Descripcion: "Venta ejemplo",
        MetodoPago: "Transferencia",
        Monto: 50000,
        Notas: "Opcional",
      },
      {
        Fecha: new Date().toISOString().slice(0, 10),
        Tipo: "Gasto",
        Categoria: "Insumos e Inventario",
        Descripcion: "Compra ejemplo",
        MetodoPago: "Tarjeta de Débito",
        Monto: 18000,
        Notas: "",
      },
    ];
    const ws = XLSX.utils.json_to_sheet(sample);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Plantilla");
    XLSX.writeFile(wb, "FinanzaPro_Plantilla_Importacion.xlsx");
  };

  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImporting(true);
    setImportStatus(null);

    try {
      const data = await file.arrayBuffer();
      const wb = XLSX.read(data, { type: "array" });
      const firstSheet = wb.Sheets[wb.SheetNames[0]];
      const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(firstSheet);

      const items = rawRows.map((row) => {
        const rawType = String(
          row.Tipo ?? row.tipo ?? row.type ?? "expense"
        ).toLowerCase();
        const type =
          rawType.includes("ingr") || rawType === "income" ? "income" : "expense";

        const rawAmount = Number(
          String(row.Monto ?? row.monto ?? row.amount ?? 0).replace(/[^\d.-]/g, "")
        );

        const rawDate = String(
          row.Fecha ?? row.fecha ?? row.date ?? new Date().toISOString().slice(0, 10)
        ).slice(0, 10);

        return {
          type,
          amount: Math.abs(rawAmount),
          date: /^\d{4}-\d{2}-\d{2}$/.test(rawDate)
            ? rawDate
            : new Date().toISOString().slice(0, 10),
          category_name: String(
            row.Categoria ?? row.categoria ?? row.category ?? ""
          ),
          description: String(
            row.Descripcion ?? row.descripcion ?? row.description ?? ""
          ),
          payment_method: String(
            row.MetodoPago ?? row.metodo_pago ?? row.payment_method ?? "Transferencia"
          ),
          notes: String(row.Notas ?? row.notas ?? row.notes ?? ""),
        };
      });

      const res = await fetch("/api/transactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items }),
      });

      if (!res.ok) throw new Error("Error al importar archivo");
      const json = await res.json();
      setImportStatus({
        type: "success",
        text: `Se importaron ${json.imported} movimientos correctamente.`,
      });
      onImported();
    } catch (err) {
      setImportStatus({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "No se pudo leer el archivo. Usa la plantilla recomendada.",
      });
    } finally {
      setImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  return (
    <div className="space-y-6">
      {/* Export Section */}
      <div className="rounded-2xl glass-surface p-6 border border-slate-200/80 shadow-xs space-y-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Exportar Reportes ({periodLabel})
          </h2>
          <p className="text-xs text-slate-500">
            Descarga tus {transactions.length} movimientos del período actual en el formato que necesites
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <button
            onClick={exportExcel}
            className="flex flex-col items-start gap-2 rounded-2xl border border-slate-200 p-5 text-left hover:border-emerald-400 hover:bg-emerald-50/40 transition"
          >
            <div className="rounded-xl bg-emerald-100 p-2.5 text-emerald-700">
              <FileSpreadsheet className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-900">
                Excel (.xlsx)
              </p>
              <p className="text-xs text-slate-500 mt-0.5">
                Incluye hoja de Movimientos y hoja de Resumen con KPIs
              </p>
            </div>
          </button>

          <button
            onClick={exportPDF}
            className="flex flex-col items-start gap-2 rounded-2xl border border-slate-200 p-5 text-left hover:border-rose-400 hover:bg-rose-50/40 transition"
          >
            <div className="rounded-xl bg-rose-100 p-2.5 text-rose-700">
              <FileText className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-900">
                Reporte PDF (.pdf)
              </p>
              <p className="text-xs text-slate-500 mt-0.5">
                Documento listo para imprimir o compartir con socios/contador
              </p>
            </div>
          </button>

          <button
            onClick={exportCSV}
            className="flex flex-col items-start gap-2 rounded-2xl border border-slate-200 p-5 text-left hover:border-indigo-400 hover:bg-indigo-50/40 transition"
          >
            <div className="rounded-xl bg-indigo-100 p-2.5 text-indigo-700">
              <Download className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-900">
                Archivo CSV (.csv)
              </p>
              <p className="text-xs text-slate-500 mt-0.5">
                Compatible con Google Sheets, Excel y herramientas de análisis
              </p>
            </div>
          </button>
        </div>
      </div>

      {/* Import Section */}
      <div className="rounded-2xl glass-surface p-6 border border-slate-200/80 shadow-xs space-y-4">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Importar Movimientos desde Excel o CSV
            </h2>
            <p className="text-xs text-slate-500">
              Carga movimientos masivos usando columnas: Fecha, Tipo (Ingreso/Gasto), Categoria, Descripcion, MetodoPago, Monto, Notas
            </p>
          </div>
          <button
            onClick={downloadTemplate}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" />
            Descargar plantilla .xlsx
          </button>
        </div>

        <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50/60 p-8 text-center">
          <Upload className="mx-auto h-8 w-8 text-slate-400" />
          <p className="mt-2 text-sm font-medium text-slate-700">
            Selecciona un archivo .xlsx o .csv
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Los registros se sumarán automáticamente a tu base de datos local
          </p>
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            onChange={handleFileImport}
            className="hidden"
          />
          <button
            type="button"
            disabled={importing}
            onClick={() => fileInputRef.current?.click()}
            className="mt-4 rounded-xl bg-slate-900 px-5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
          >
            {importing ? "Importando..." : "Elegir archivo"}
          </button>
        </div>

        {importStatus && (
          <div
            className={`flex items-center gap-2 rounded-xl px-4 py-3 text-sm ${
              importStatus.type === "success"
                ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                : "bg-rose-50 text-rose-800 border border-rose-200"
            }`}
          >
            {importStatus.type === "success" ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0" />
            )}
            {importStatus.text}
          </div>
        )}
      </div>
    </div>
  );
}
