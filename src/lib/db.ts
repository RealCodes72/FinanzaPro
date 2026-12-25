import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

export const DATA_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.join(process.cwd(), "data");
export const DB_PATH = path.join(DATA_DIR, "finanzapro.db");
const TENANTS_DIR = path.join(DATA_DIR, "tenants");

declare global {
  // eslint-disable-next-line no-var
  var __finanzaproDb: DatabaseSync | undefined;
  // eslint-disable-next-line no-var
  var __finanzaproTenantDbs: Map<number, DatabaseSync> | undefined;
}

export function getUserDbPath(userId: number): string {
  if (userId <= 1) return DB_PATH;
  return path.join(TENANTS_DIR, `user_${userId}.db`);
}

export function closeDb(): void {
  if (global.__finanzaproDb) {
    try {
      global.__finanzaproDb.close();
    } catch {
      // ignore
    }
    global.__finanzaproDb = undefined;
  }
}

export function closeUserDb(userId: number): void {
  if (userId <= 1) {
    closeDb();
    return;
  }
  const map = global.__finanzaproTenantDbs;
  const existing = map?.get(userId);
  if (existing) {
    try {
      existing.close();
    } catch {
      // ignore
    }
    map?.delete(userId);
  }
}

export function getUserDb(userId: number): DatabaseSync {
  if (userId <= 1) return getDb();
  if (!global.__finanzaproTenantDbs) {
    global.__finanzaproTenantDbs = new Map();
  }
  const existing = global.__finanzaproTenantDbs.get(userId);
  if (existing) return existing;

  if (!fs.existsSync(TENANTS_DIR)) {
    fs.mkdirSync(TENANTS_DIR, { recursive: true });
  }
  const dbPath = getUserDbPath(userId);
  const db = new DatabaseSync(dbPath);
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec("PRAGMA foreign_keys = ON;");
  initSchema(db);
  seedDefaultsIfEmpty(db);
  global.__finanzaproTenantDbs.set(userId, db);
  return db;
}

export function getDb(): DatabaseSync {
  if (!global.__finanzaproDb) {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const db = new DatabaseSync(DB_PATH);
    db.exec("PRAGMA journal_mode = WAL;");
    db.exec("PRAGMA foreign_keys = ON;");
    initSchema(db);
    seedDefaultsIfEmpty(db);
    global.__finanzaproDb = db;
  }
  return global.__finanzaproDb;
}

function initSchema(db: DatabaseSync) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      type TEXT NOT NULL CHECK(type IN ('income', 'expense')),
      color TEXT NOT NULL DEFAULT '#3b82f6',
      monthly_budget REAL NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS clients (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      type TEXT NOT NULL CHECK(type IN ('product', 'service')) DEFAULT 'product',
      price REAL NOT NULL DEFAULT 0,
      cost REAL NOT NULL DEFAULT 0,
      sku TEXT NOT NULL DEFAULT '',
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      type TEXT NOT NULL CHECK(type IN ('income', 'expense')),
      amount REAL NOT NULL,
      date TEXT NOT NULL,
      category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
      payment_method TEXT NOT NULL DEFAULT 'Transferencia',
      description TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      client_id INTEGER REFERENCES clients(id) ON DELETE SET NULL,
      product_id INTEGER REFERENCES products(id) ON DELETE SET NULL,
      quantity INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_transactions_date ON transactions(date);
    CREATE INDEX IF NOT EXISTS idx_transactions_type ON transactions(type);

    CREATE TABLE IF NOT EXISTS supplies (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      unit TEXT NOT NULL DEFAULT 'unidad',
      stock REAL NOT NULL DEFAULT 0,
      min_stock REAL NOT NULL DEFAULT 0,
      unit_cost REAL NOT NULL DEFAULT 0,
      supplier TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS supply_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      supply_id INTEGER NOT NULL REFERENCES supplies(id) ON DELETE CASCADE,
      action TEXT NOT NULL CHECK(action IN ('initial', 'purchase', 'use', 'adjustment')),
      quantity REAL NOT NULL,
      stock_before REAL NOT NULL,
      stock_after REAL NOT NULL,
      unit_cost REAL NOT NULL DEFAULT 0,
      total_cost REAL NOT NULL DEFAULT 0,
      notes TEXT NOT NULL DEFAULT '',
      date TEXT NOT NULL DEFAULT (date('now')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_supply_history_supply_id ON supply_history(supply_id);

    CREATE TABLE IF NOT EXISTS payment_methods (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      display_name TEXT NOT NULL DEFAULT '',
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      expires_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS goals (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      month TEXT NOT NULL UNIQUE,
      initial_budget REAL NOT NULL DEFAULT 0,
      income_target REAL NOT NULL DEFAULT 0,
      expense_limit REAL NOT NULL DEFAULT 0,
      savings_target REAL NOT NULL DEFAULT 0,
      notes TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS recurring_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      type TEXT NOT NULL CHECK(type IN ('income', 'expense')) DEFAULT 'expense',
      amount REAL NOT NULL DEFAULT 0,
      category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
      payment_method TEXT NOT NULL DEFAULT 'Transferencia',
      day_of_month INTEGER NOT NULL DEFAULT 1,
      notes TEXT NOT NULL DEFAULT '',
      active INTEGER NOT NULL DEFAULT 1,
      last_applied_month TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS product_supplies (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      supply_id INTEGER NOT NULL REFERENCES supplies(id) ON DELETE CASCADE,
      quantity REAL NOT NULL DEFAULT 1,
      UNIQUE(product_id, supply_id)
    );

    CREATE TABLE IF NOT EXISTS cash_closings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      date TEXT NOT NULL UNIQUE,
      expected_cash REAL NOT NULL DEFAULT 0,
      actual_cash REAL NOT NULL DEFAULT 0,
      expected_bank REAL NOT NULL DEFAULT 0,
      actual_bank REAL NOT NULL DEFAULT 0,
      difference REAL NOT NULL DEFAULT 0,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  // Safe migrations for existing databases
  const goalCols = db.prepare("PRAGMA table_info(goals)").all() as {
    name: string;
  }[];
  if (!goalCols.some((c) => c.name === "initial_budget")) {
    db.exec("ALTER TABLE goals ADD COLUMN initial_budget REAL NOT NULL DEFAULT 0;");
  }

  const txCols = db.prepare("PRAGMA table_info(transactions)").all() as {
    name: string;
  }[];
  if (!txCols.some((c) => c.name === "status")) {
    db.exec("ALTER TABLE transactions ADD COLUMN status TEXT NOT NULL DEFAULT 'paid';");
  }
  if (!txCols.some((c) => c.name === "due_date")) {
    db.exec("ALTER TABLE transactions ADD COLUMN due_date TEXT NOT NULL DEFAULT '';");
  }
  if (!txCols.some((c) => c.name === "has_iva")) {
    db.exec("ALTER TABLE transactions ADD COLUMN has_iva INTEGER NOT NULL DEFAULT 0;");
  }
  if (!txCols.some((c) => c.name === "iva_amount")) {
    db.exec("ALTER TABLE transactions ADD COLUMN iva_amount REAL NOT NULL DEFAULT 0;");
  }
}

function seedDefaultsIfEmpty(db: DatabaseSync) {
  const insertSetting = db.prepare(
    "INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)"
  );
  insertSetting.run("business_name", "Mi Emprendimiento");
  insertSetting.run("currency", "CLP");
  insertSetting.run("locale", "es-CL");
  insertSetting.run("logo_url", "");
  insertSetting.run("primary_color", "#4f46e5");
  insertSetting.run("sidebar_color", "#020617");
  insertSetting.run("bg_color", "#f8fafc");

  const pmCount = db
    .prepare("SELECT COUNT(*) as count FROM payment_methods")
    .get() as { count: number };

  if (pmCount.count === 0) {
    const insertPm = db.prepare(
      "INSERT OR IGNORE INTO payment_methods (name) VALUES (?)"
    );
    for (const pm of [
      "Transferencia",
      "Efectivo",
      "Tarjeta de Débito",
      "Tarjeta de Crédito",
      "Webpay / Link de Pago",
      "Mercado Pago",
      "Otro",
    ]) {
      insertPm.run(pm);
    }
  }

  const catCount = db
    .prepare("SELECT COUNT(*) as count FROM categories")
    .get() as { count: number };

  if (catCount.count === 0) {
    seedDefaultCategories(db);
    seedDemoData(db);
  }
}

export function seedDefaultCategories(db: DatabaseSync) {
  const insertCat = db.prepare(
    "INSERT INTO categories (name, type, color, monthly_budget) VALUES (?, ?, ?, ?)"
  );
  const defaults: [string, "income" | "expense", string, number][] = [
    ["Ventas de Productos", "income", "#10b981", 0],
    ["Servicios Profesionales", "income", "#06b6d4", 0],
    ["Asesorías", "income", "#3b82f6", 0],
    ["Otros Ingresos", "income", "#8b5cf6", 0],
    ["Insumos e Inventario", "expense", "#f43f5e", 450000],
    ["Arriendo y Oficina", "expense", "#f97316", 350000],
    ["Marketing y Publicidad", "expense", "#eab308", 150000],
    ["Envíos y Transporte", "expense", "#ec4899", 100000],
    ["Software y Servicios", "expense", "#6366f1", 80000],
    ["Impuestos y Comisiones", "expense", "#64748b", 120000],
    ["Otros Gastos", "expense", "#94a3b8", 80000],
  ];
  for (const [name, type, color, budget] of defaults) {
    insertCat.run(name, type, color, budget);
  }
}

export function seedDemoData(db: DatabaseSync) {
  const categories = db
    .prepare("SELECT id, name, type FROM categories")
    .all() as { id: number; name: string; type: string }[];

  const catId = (name: string) =>
    categories.find((c) => c.name === name)?.id ?? null;

  // Clients
  const insertClient = db.prepare(
    "INSERT INTO clients (name, email, phone, notes) VALUES (?, ?, ?, ?)"
  );
  const c1 = Number(
    insertClient.run(
      "Comercial Andes SpA",
      "contacto@andes.cl",
      "+56 9 8234 1100",
      "Cliente recurrente mensual"
    ).lastInsertRowid
  );
  const c2 = Number(
    insertClient.run(
      "Camila Rojas",
      "camila.rojas@gmail.com",
      "+56 9 7654 2211",
      "Pedidos por Instagram"
    ).lastInsertRowid
  );
  const c3 = Number(
    insertClient.run(
      "Café del Sur",
      "hola@cafedelsur.cl",
      "+56 9 9112 3344",
      "Compras al por mayor"
    ).lastInsertRowid
  );

  // Products / Services
  const insertProduct = db.prepare(
    "INSERT INTO products (name, type, price, cost, sku) VALUES (?, ?, ?, ?, ?)"
  );
  const p1 = Number(
    insertProduct.run("Pack Emprendedor Premium", "product", 85000, 32000, "PRD-001")
      .lastInsertRowid
  );
  const p2 = Number(
    insertProduct.run("Consultoría Estratégica (1h)", "service", 65000, 0, "SRV-001")
      .lastInsertRowid
  );
  const p3 = Number(
    insertProduct.run("Kit Inicial Personalizado", "product", 42000, 16000, "PRD-002")
      .lastInsertRowid
  );

  // Generate 4 months of realistic transactions ending in current month
  const now = new Date();
  const ym = (offsetMonths: number, day: number) => {
    const d = new Date(now.getFullYear(), now.getMonth() + offsetMonths, day);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(Math.min(day, 28)).padStart(2, "0");
    return `${y}-${m}-${dd}`;
  };

  const insertTx = db.prepare(`
    INSERT INTO transactions
      (type, amount, date, category_id, payment_method, description, notes, client_id, product_id, quantity)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const sampleTxs: [
    "income" | "expense",
    number,
    string,
    number | null,
    string,
    string,
    string,
    number | null,
    number | null,
    number
  ][] = [
    // -3 months
    ["income", 680000, ym(-3, 5), catId("Ventas de Productos"), "Transferencia", "Pedido mensual mayorista", "", c1, p1, 8],
    ["income", 325000, ym(-3, 14), catId("Servicios Profesionales"), "Transferencia", "Paquete de asesoría", "", c3, p2, 5],
    ["income", 210000, ym(-3, 22), catId("Ventas de Productos"), "Webpay / Link de Pago", "Ventas tienda online", "", c2, p3, 5],
    ["expense", 350000, ym(-3, 3), catId("Arriendo y Oficina"), "Transferencia", "Arriendo espacio de trabajo", "", null, null, 1],
    ["expense", 290000, ym(-3, 8), catId("Insumos e Inventario"), "Tarjeta de Débito", "Compra de stock inicial", "", null, null, 1],
    ["expense", 95000, ym(-3, 18), catId("Marketing y Publicidad"), "Tarjeta de Crédito", "Campaña Meta Ads", "", null, null, 1],
    ["expense", 55000, ym(-3, 25), catId("Software y Servicios"), "Tarjeta de Crédito", "Hosting y herramientas SaaS", "", null, null, 1],

    // -2 months
    ["income", 765000, ym(-2, 4), catId("Ventas de Productos"), "Transferencia", "Reposición Comercial Andes", "", c1, p1, 9],
    ["income", 390000, ym(-2, 12), catId("Servicios Profesionales"), "Transferencia", "Consultorías mes", "", c3, p2, 6],
    ["income", 294000, ym(-2, 20), catId("Ventas de Productos"), "Mercado Pago", "Ventas kits personalizados", "", c2, p3, 7],
    ["expense", 350000, ym(-2, 3), catId("Arriendo y Oficina"), "Transferencia", "Arriendo mensual", "", null, null, 1],
    ["expense", 340000, ym(-2, 10), catId("Insumos e Inventario"), "Transferencia", "Reposición inventario", "", null, null, 1],
    ["expense", 115000, ym(-2, 16), catId("Marketing y Publicidad"), "Tarjeta de Crédito", "Publicidad Instagram y Google", "", null, null, 1],
    ["expense", 72000, ym(-2, 23), catId("Envíos y Transporte"), "Efectivo", "Despachos Starken y Chilexpress", "", null, null, 1],

    // -1 month
    ["income", 850000, ym(-1, 6), catId("Ventas de Productos"), "Transferencia", "Pedido grande Comercial Andes", "", c1, p1, 10],
    ["income", 455000, ym(-1, 15), catId("Asesorías"), "Transferencia", "Asesoría integral", "", c3, p2, 7],
    ["income", 336000, ym(-1, 24), catId("Ventas de Productos"), "Webpay / Link de Pago", "Ventas web semana 3", "", c2, p3, 8],
    ["expense", 350000, ym(-1, 2), catId("Arriendo y Oficina"), "Transferencia", "Arriendo mensual", "", null, null, 1],
    ["expense", 410000, ym(-1, 9), catId("Insumos e Inventario"), "Transferencia", "Compra insumos producción", "", null, null, 1],
    ["expense", 130000, ym(-1, 14), catId("Marketing y Publicidad"), "Tarjeta de Crédito", "Campaña lanzamiento", "", null, null, 1],
    ["expense", 88000, ym(-1, 21), catId("Impuestos y Comisiones"), "Transferencia", "IVA y comisiones pasarela", "", null, null, 1],

    // Current month
    ["income", 935000, ym(0, 4), catId("Ventas de Productos"), "Transferencia", "Pedido mensual Comercial Andes", "Pago puntual", c1, p1, 11],
    ["income", 390000, ym(0, 10), catId("Servicios Profesionales"), "Transferencia", "Sesiones de consultoría", "", c3, p2, 6],
    ["income", 420000, ym(0, 15), catId("Ventas de Productos"), "Webpay / Link de Pago", "Ventas tienda online", "Campaña de temporada", c2, p3, 10],
    ["income", 180000, ym(0, 19), catId("Asesorías"), "Efectivo", "Taller práctico", "", null, p2, 3],
    ["expense", 350000, ym(0, 2), catId("Arriendo y Oficina"), "Transferencia", "Arriendo mensual oficina", "", null, null, 1],
    ["expense", 420000, ym(0, 7), catId("Insumos e Inventario"), "Transferencia", "Stock de materiales", "Cerca del tope mensual", null, null, 1],
    ["expense", 165000, ym(0, 12), catId("Marketing y Publicidad"), "Tarjeta de Crédito", "Campaña redes sociales", "Superó presupuesto", null, null, 1],
    ["expense", 64000, ym(0, 16), catId("Envíos y Transporte"), "Tarjeta de Débito", "Envíos a regiones", "", null, null, 1],
    ["expense", 58000, ym(0, 18), catId("Software y Servicios"), "Tarjeta de Crédito", "Suscripciones mensuales", "", null, null, 1],
  ];

  for (const tx of sampleTxs) {
    insertTx.run(...tx);
  }

  // Goal for current month
  const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  db.prepare(`
    INSERT OR REPLACE INTO goals (month, income_target, expense_limit, savings_target, notes)
    VALUES (?, ?, ?, ?, ?)
  `).run(
    currentMonth,
    2200000,
    1200000,
    800000,
    "Meta de crecimiento del trimestre: mantener margen sobre 40%"
  );
}
