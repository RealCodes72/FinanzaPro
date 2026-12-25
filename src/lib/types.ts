export type TransactionType = "income" | "expense";
export type TransactionStatus = "paid" | "pending";

export interface PaymentMethodItem {
  id: number;
  name: string;
}

export interface Category {
  id: number;
  name: string;
  type: TransactionType;
  color: string;
  monthly_budget: number;
}

export interface Client {
  id: number;
  name: string;
  email: string;
  phone: string;
  notes: string;
  created_at: string;
}

export interface Product {
  id: number;
  name: string;
  type: "product" | "service";
  price: number;
  cost: number;
  sku: string;
  active: number;
  created_at: string;
  units_sold?: number;
  total_revenue?: number;
  recipe_cost?: number;
  recipe_count?: number;
}

export interface ProductSupplyItem {
  id: number;
  product_id: number;
  supply_id: number;
  quantity: number;
  supply_name?: string;
  supply_unit?: string;
  supply_unit_cost?: number;
  supply_stock?: number;
}

export interface RecurringItem {
  id: number;
  name: string;
  type: TransactionType;
  amount: number;
  category_id: number | null;
  category_name?: string | null;
  payment_method: string;
  day_of_month: number;
  notes: string;
  active: number;
  last_applied_month: string;
  created_at: string;
}

export interface CashClosing {
  id: number;
  date: string;
  expected_cash: number;
  actual_cash: number;
  expected_bank: number;
  actual_bank: number;
  difference: number;
  notes: string;
  created_at: string;
}

export interface Supply {
  id: number;
  name: string;
  unit: string;
  stock: number;
  min_stock: number;
  unit_cost: number;
  supplier: string;
  notes: string;
  updated_at: string;
}

export interface SupplyHistoryItem {
  id: number;
  supply_id: number;
  supply_name?: string;
  supply_unit?: string;
  action: "initial" | "purchase" | "use" | "adjustment";
  quantity: number;
  stock_before: number;
  stock_after: number;
  unit_cost: number;
  total_cost: number;
  notes: string;
  date: string;
  created_at: string;
}

export const SUPPLY_UNITS = [
  "unidad",
  "kg",
  "g",
  "litro",
  "ml",
  "metro",
  "caja",
  "paquete",
  "rollo",
  "docena",
] as const;

export interface Transaction {
  id: number;
  type: TransactionType;
  amount: number;
  date: string; // YYYY-MM-DD
  category_id: number | null;
  category_name?: string | null;
  category_color?: string | null;
  payment_method: string;
  description: string;
  notes: string;
  client_id: number | null;
  client_name?: string | null;
  product_id: number | null;
  product_name?: string | null;
  quantity: number;
  status: TransactionStatus;
  due_date: string;
  has_iva: number;
  iva_amount: number;
  created_at: string;
}

export interface MonthlyGoal {
  id: number;
  month: string; // YYYY-MM
  initial_budget: number;
  income_target: number;
  expense_limit: number;
  savings_target: number;
  notes: string;
}

export interface AppSettings {
  business_name: string;
  currency: string;
  locale: string;
  logo_url: string;
  primary_color: string;
  sidebar_color: string;
  bg_color: string;
}

export interface AuthUser {
  id: number;
  username: string;
  display_name: string;
}

export type PeriodGranularity = "day" | "week" | "month" | "all";

export interface PeriodBreakdownRow {
  key: string;
  label: string;
  sublabel?: string;
  income: number;
  expense: number;
  balance: number;
  count: number;
}

export interface DashboardStats {
  period: string;
  referenceMonth: string;
  granularity: PeriodGranularity;
  rangeLabel: string;
  comparisonLabel: string;
  startDate: string | null;
  endDate: string | null;
  totalIncome: number;
  totalExpense: number;
  monthIncome: number;
  monthExpense: number;
  netBalance: number;
  profitMargin: number;
  transactionCount: number;
  pendingReceivable: number;
  pendingPayable: number;
  pendingCount: number;
  ivaDebit: number;
  ivaCredit: number;
  ivaBalance: number;
  prevIncome: number;
  prevExpense: number;
  prevBalance: number;
  monthlySeries: {
    month: string;
    label: string;
    income: number;
    expense: number;
    balance: number;
  }[];
  breakdownSeries: PeriodBreakdownRow[];
  weeklyBreakdownInMonth?: PeriodBreakdownRow[];
  expenseByCategory: {
    category_id: number | null;
    name: string;
    color: string;
    amount: number;
    budget: number;
  }[];
  incomeByCategory: {
    category_id: number | null;
    name: string;
    color: string;
    amount: number;
  }[];
  paymentMethods: {
    method: string;
    amount: number;
    count: number;
  }[];
  topClients: {
    name: string;
    amount: number;
    count: number;
  }[];
  topProducts: {
    name: string;
    amount: number;
    quantity: number;
  }[];
  goal: MonthlyGoal | null;
  budgetAlerts: {
    category: string;
    spent: number;
    budget: number;
    percent: number;
    level: "warning" | "danger";
  }[];
  recentTransactions: Transaction[];
}

export const PAYMENT_METHODS = [
  "Transferencia",
  "Efectivo",
  "Tarjeta de Débito",
  "Tarjeta de Crédito",
  "Webpay / Link de Pago",
  "Mercado Pago",
  "Otro",
] as const;

export const CURRENCY_OPTIONS = [
  { code: "CLP", locale: "es-CL", label: "Peso Chileno (CLP $)", decimals: 0 },
  { code: "ARS", locale: "es-AR", label: "Peso Argentino (ARS $)", decimals: 0 },
  { code: "USD", locale: "en-US", label: "Dólar Estadounidense (USD $)", decimals: 2 },
  { code: "MXN", locale: "es-MX", label: "Peso Mexicano (MXN $)", decimals: 2 },
  { code: "COP", locale: "es-CO", label: "Peso Colombiano (COP $)", decimals: 0 },
  { code: "EUR", locale: "es-ES", label: "Euro (EUR €)", decimals: 2 },
] as const;
