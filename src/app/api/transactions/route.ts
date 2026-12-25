import { NextRequest, NextResponse } from "next/server";
import { requireTenant } from "@/lib/tenant";

export async function GET(req: NextRequest) {
  const { searchParams } = req.nextUrl;
  try {
    const tenant = await requireTenant();
    if (!tenant.ok) return tenant.response;
    const { db } = tenant;
    const month = searchParams.get("month"); // YYYY-MM or "all"
    const start = searchParams.get("start"); // YYYY-MM-DD
    const end = searchParams.get("end"); // YYYY-MM-DD
    const type = searchParams.get("type"); // income | expense | all
    const status = searchParams.get("status"); // paid | pending | all
    const categoryId = searchParams.get("category_id");
    const paymentMethod = searchParams.get("payment_method");
    const search = searchParams.get("search")?.trim();

    const conditions: string[] = [];
    const params: (string | number)[] = [];

    if (start && end) {
      conditions.push("t.date >= ? AND t.date <= ?");
      params.push(start, end);
    } else if (month && month !== "all") {
      conditions.push("substr(t.date, 1, 7) = ?");
      params.push(month);
    }
    if (type && (type === "income" || type === "expense")) {
      conditions.push("t.type = ?");
      params.push(type);
    }
    if (status && (status === "paid" || status === "pending")) {
      conditions.push("t.status = ?");
      params.push(status);
    }
    if (categoryId && categoryId !== "all") {
      conditions.push("t.category_id = ?");
      params.push(Number(categoryId));
    }
    if (paymentMethod && paymentMethod !== "all") {
      conditions.push("t.payment_method = ?");
      params.push(paymentMethod);
    }
    if (search) {
      conditions.push(
        "(t.description LIKE ? OR t.notes LIKE ? OR c.name LIKE ? OR cl.name LIKE ? OR p.name LIKE ?)"
      );
      const like = `%${search}%`;
      params.push(like, like, like, like, like);
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

    const rows = db
      .prepare(
        `SELECT
          t.*,
          c.name as category_name,
          c.color as category_color,
          cl.name as client_name,
          p.name as product_name
        FROM transactions t
        LEFT JOIN categories c ON t.category_id = c.id
        LEFT JOIN clients cl ON t.client_id = cl.id
        LEFT JOIN products p ON t.product_id = p.id
        ${where}
        ORDER BY t.date DESC, t.id DESC`
      )
      .all(...params);

    return NextResponse.json(rows);
  } catch (error) {
    console.error("GET /api/transactions error:", error);
    return NextResponse.json(
      { error: "Error al obtener movimientos" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const tenant = await requireTenant();
    if (!tenant.ok) return tenant.response;
    const { db } = tenant;
    const body = await req.json();

    // Support bulk import if body is { items: [...] }
    if (Array.isArray(body.items)) {
      const insert = db.prepare(`
        INSERT INTO transactions
          (type, amount, date, category_id, payment_method, description, notes, client_id, product_id, quantity)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      const categories = db
        .prepare("SELECT id, name, type FROM categories")
        .all() as { id: number; name: string; type: string }[];

      let imported = 0;
      for (const item of body.items) {
        const type = item.type === "income" ? "income" : "expense";
        const amount = Number(item.amount);
        if (!amount || isNaN(amount) || amount <= 0) continue;
        const date =
          typeof item.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(item.date)
            ? item.date
            : new Date().toISOString().slice(0, 10);

        let categoryId: number | null = item.category_id
          ? Number(item.category_id)
          : null;
        if (!categoryId && item.category_name) {
          const found = categories.find(
            (c) =>
              c.name.toLowerCase() ===
                String(item.category_name).trim().toLowerCase() &&
              c.type === type
          );
          if (found) categoryId = found.id;
        }

        insert.run(
          type,
          amount,
          date,
          categoryId,
          String(item.payment_method || "Transferencia"),
          String(item.description || ""),
          String(item.notes || ""),
          item.client_id ? Number(item.client_id) : null,
          item.product_id ? Number(item.product_id) : null,
          Number(item.quantity || 1)
        );
        imported++;
      }

      return NextResponse.json({ imported }, { status: 201 });
    }

    // Single transaction creation
    const type = body.type === "income" ? "income" : "expense";
    const amount = Number(body.amount);
    if (!amount || isNaN(amount) || amount <= 0) {
      return NextResponse.json(
        { error: "El monto debe ser mayor a 0" },
        { status: 400 }
      );
    }

    const date = body.date || new Date().toISOString().slice(0, 10);
    const txStatus = body.status === "pending" ? "pending" : "paid";
    const dueDate = String(body.due_date || "");
    const hasIva = body.has_iva ? 1 : 0;
    const ivaAmount = hasIva
      ? body.iva_amount !== undefined
        ? Math.max(0, Number(body.iva_amount))
        : Math.round(amount - amount / 1.19)
      : 0;
    const productId = body.product_id ? Number(body.product_id) : null;
    const quantity = Math.max(1, Number(body.quantity || 1));

    const result = db
      .prepare(
        `INSERT INTO transactions
          (type, amount, date, category_id, payment_method, description, notes, client_id, product_id, quantity, status, due_date, has_iva, iva_amount)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        type,
        amount,
        date,
        body.category_id ? Number(body.category_id) : null,
        String(body.payment_method || "Transferencia"),
        String(body.description || ""),
        String(body.notes || ""),
        body.client_id ? Number(body.client_id) : null,
        productId,
        quantity,
        txStatus,
        dueDate,
        hasIva,
        ivaAmount
      );

    // Auto-deduct linked supplies when selling a product with a recipe
    let suppliesDeducted = 0;
    if (type === "income" && productId && body.deduct_supplies) {
      const recipeRows = db
        .prepare(
          `SELECT ps.supply_id, ps.quantity, s.stock, s.unit_cost, p.name as product_name
           FROM product_supplies ps
           INNER JOIN supplies s ON s.id = ps.supply_id
           INNER JOIN products p ON p.id = ps.product_id
           WHERE ps.product_id = ?`
        )
        .all(productId) as {
        supply_id: number;
        quantity: number;
        stock: number;
        unit_cost: number;
        product_name: string;
      }[];

      for (const r of recipeRows) {
        const usedQty = Number(r.quantity) * quantity;
        if (usedQty <= 0) continue;
        const newStock = Math.max(0, Number(r.stock) - usedQty);
        db.prepare(
          "UPDATE supplies SET stock = ?, updated_at = datetime('now') WHERE id = ?"
        ).run(newStock, r.supply_id);
        db.prepare(
          `INSERT INTO supply_history
            (supply_id, action, quantity, stock_before, stock_after, unit_cost, total_cost, notes, date)
           VALUES (?, 'use', ?, ?, ?, ?, 0, ?, ?)`
        ).run(
          r.supply_id,
          -usedQty,
          Number(r.stock),
          newStock,
          Number(r.unit_cost),
          `Venta automática: ${r.product_name} x${quantity}`,
          date
        );
        suppliesDeducted++;
      }
    }

    const created = db
      .prepare(
        `SELECT t.*, c.name as category_name, c.color as category_color,
                cl.name as client_name, p.name as product_name
         FROM transactions t
         LEFT JOIN categories c ON t.category_id = c.id
         LEFT JOIN clients cl ON t.client_id = cl.id
         LEFT JOIN products p ON t.product_id = p.id
         WHERE t.id = ?`
      )
      .get(Number(result.lastInsertRowid)) as Record<string, unknown>;

    return NextResponse.json(
      { ...created, supplies_deducted: suppliesDeducted },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /api/transactions error:", error);
    return NextResponse.json(
      { error: "Error al crear el movimiento" },
      { status: 500 }
    );
  }
}
