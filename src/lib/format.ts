import { CURRENCY_OPTIONS, type PeriodGranularity } from "./types";

export function formatCurrency(
  amount: number,
  currency: string = "CLP",
  locale: string = "es-CL"
): string {
  const option = CURRENCY_OPTIONS.find((c) => c.code === currency);
  const decimals = option ? option.decimals : currency === "CLP" ? 0 : 2;
  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency,
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    }).format(amount);
  } catch {
    return `$${Math.round(amount).toLocaleString("es-CL")}`;
  }
}

export function formatCompactCurrency(
  amount: number,
  currency: string = "CLP",
  locale: string = "es-CL"
): string {
  if (Math.abs(amount) >= 1_000_000) {
    return `$${(amount / 1_000_000).toFixed(1)}M`;
  }
  if (Math.abs(amount) >= 1_000) {
    return `$${(amount / 1_000).toFixed(0)}k`;
  }
  return formatCurrency(amount, currency, locale);
}

export function formatMonthLabel(ym: string): string {
  const [year, month] = ym.split("-").map(Number);
  if (!year || !month) return ym;
  const date = new Date(year, month - 1, 1);
  const label = date.toLocaleDateString("es-CL", {
    month: "short",
    year: "2-digit",
  });
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export function toISODate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function parseISODate(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function getCurrentMonth(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

export function getTodayISO(): string {
  return toISODate(new Date());
}

export function getPreviousMonth(ym: string): string {
  const [year, month] = ym.split("-").map(Number);
  const d = new Date(year, month - 2, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export function getLastNMonths(endMonth: string, count: number): string[] {
  const [year, month] = endMonth.split("-").map(Number);
  const result: string[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const d = new Date(year, month - 1 - i, 1);
    result.push(
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`
    );
  }
  return result;
}

/** Get Monday..Sunday ISO range containing `refIsoDate` */
export function getWeekRange(refIsoDate: string): { start: string; end: string } {
  const d = parseISODate(refIsoDate);
  const day = d.getDay(); // 0=Sun, 1=Mon, ...
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const mon = new Date(d.getFullYear(), d.getMonth(), d.getDate() + diffToMonday);
  const sun = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + 6);
  return { start: toISODate(mon), end: toISODate(sun) };
}

export function getMonthRange(refIsoDate: string): { start: string; end: string } {
  const d = parseISODate(refIsoDate);
  const start = new Date(d.getFullYear(), d.getMonth(), 1);
  const end = new Date(d.getFullYear(), d.getMonth() + 1, 0);
  return { start: toISODate(start), end: toISODate(end) };
}

export function shiftAnchorDate(
  anchorDate: string,
  granularity: PeriodGranularity,
  delta: number
): string {
  const d = parseISODate(anchorDate);
  if (granularity === "day") {
    return toISODate(new Date(d.getFullYear(), d.getMonth(), d.getDate() + delta));
  }
  if (granularity === "week") {
    return toISODate(
      new Date(d.getFullYear(), d.getMonth(), d.getDate() + delta * 7)
    );
  }
  if (granularity === "month") {
    return toISODate(new Date(d.getFullYear(), d.getMonth() + delta, 1));
  }
  return anchorDate;
}

export function getPeriodBounds(
  granularity: PeriodGranularity,
  anchorDate: string
): {
  startDate: string | null;
  endDate: string | null;
  prevStartDate: string | null;
  prevEndDate: string | null;
  rangeLabel: string;
  comparisonLabel: string;
  referenceMonth: string;
} {
  const safeAnchor = /^\d{4}-\d{2}-\d{2}$/.test(anchorDate)
    ? anchorDate
    : getTodayISO();

  if (granularity === "day") {
    const d = parseISODate(safeAnchor);
    const prev = toISODate(new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1));
    const label = d.toLocaleDateString("es-CL", {
      weekday: "short",
      day: "numeric",
      month: "short",
      year: "numeric",
    });
    return {
      startDate: safeAnchor,
      endDate: safeAnchor,
      prevStartDate: prev,
      prevEndDate: prev,
      rangeLabel: label.charAt(0).toUpperCase() + label.slice(1),
      comparisonLabel: "vs día anterior",
      referenceMonth: safeAnchor.slice(0, 7),
    };
  }

  if (granularity === "week") {
    const { start, end } = getWeekRange(safeAnchor);
    const prevAnchor = shiftAnchorDate(safeAnchor, "week", -1);
    const prev = getWeekRange(prevAnchor);
    const sDate = parseISODate(start);
    const eDate = parseISODate(end);
    const sTxt = sDate.toLocaleDateString("es-CL", { day: "numeric", month: "short" });
    const eTxt = eDate.toLocaleDateString("es-CL", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
    return {
      startDate: start,
      endDate: end,
      prevStartDate: prev.start,
      prevEndDate: prev.end,
      rangeLabel: `${sTxt} – ${eTxt}`,
      comparisonLabel: "vs semana anterior",
      referenceMonth: safeAnchor.slice(0, 7),
    };
  }

  if (granularity === "month") {
    const { start, end } = getMonthRange(safeAnchor);
    const prevAnchor = shiftAnchorDate(safeAnchor, "month", -1);
    const prev = getMonthRange(prevAnchor);
    const d = parseISODate(start);
    const label = d.toLocaleDateString("es-CL", {
      month: "long",
      year: "numeric",
    });
    return {
      startDate: start,
      endDate: end,
      prevStartDate: prev.start,
      prevEndDate: prev.end,
      rangeLabel: label.charAt(0).toUpperCase() + label.slice(1),
      comparisonLabel: "vs mes anterior",
      referenceMonth: safeAnchor.slice(0, 7),
    };
  }

  return {
    startDate: null,
    endDate: null,
    prevStartDate: null,
    prevEndDate: null,
    rangeLabel: "Todo el historial",
    comparisonLabel: "Acumulado histórico",
    referenceMonth: safeAnchor.slice(0, 7),
  };
}

export function formatShortDay(iso: string): { label: string; sublabel: string } {
  const d = parseISODate(iso);
  const wd = d.toLocaleDateString("es-CL", { weekday: "short" });
  const dayMonth = d.toLocaleDateString("es-CL", { day: "2-digit", month: "short" });
  return {
    label: wd.charAt(0).toUpperCase() + wd.slice(1),
    sublabel: dayMonth,
  };
}
