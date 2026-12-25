import { NextRequest, NextResponse } from "next/server";
import { requireTenant } from "@/lib/tenant";

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const tenant = await requireTenant();
    if (!tenant.ok) return tenant.response;
    const { db } = tenant;
    const body = await req.json();

    const current = db
      .prepare("SELECT * FROM supplies WHERE id = ?")
      .get(Number(id)) as
      | {
          id: number;
          name: string;
          unit: string;
          stock: number;
          min_stock: number;
          unit_cost: number;
          supplier: string;
          notes: string;
        }
      | undefined;

    if (!current) {
      return NextResponse.json(
        { error: "Insumo no encontrado" },
        { status: 404 }
      );
    }

    // Handle quick stock adjustment (+ purchase or - usage)
    if (body.action === "purchase" || body.action === "use") {
      const qty = Math.max(0, Number(body.quantity || 0));
      if (qty <= 0) {
        return NextResponse.json(
          { error: "La cantidad debe ser mayor a 0" },
          { status: 400 }
        );
      }

      const newUnitCost =
        body.action === "purchase" && body.unit_cost !== undefined
          ? Math.max(0, Number(body.unit_cost))
          : current.unit_cost;

      const newStock =
        body.action === "purchase"
          ? current.stock + qty
          : Math.max(0, current.stock - qty);

      const date =
        typeof body.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.date)
          ? body.date
          : new Date().toISOString().slice(0, 10);

      const totalCost =
        body.action === "purchase"
          ? body.total_cost !== undefined && Number(body.total_cost) > 0
            ? Number(body.total_cost)
            : qty * newUnitCost
          : 0;

      const historyNote = String(body.notes || "").trim();

      db.prepare(
        "UPDATE supplies SET stock = ?, unit_cost = ?, updated_at = datetime('now') WHERE id = ?"
      ).run(newStock, newUnitCost, Number(id));

      db.prepare(
        `INSERT INTO supply_history
          (supply_id, action, quantity, stock_before, stock_after, unit_cost, total_cost, notes, date)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        Number(id),
        body.action,
        body.action === "purchase" ? qty : -qty,
        current.stock,
        newStock,
        newUnitCost,
        totalCost,
        historyNote,
        date
      );

      // Optionally record expense transaction on purchase
      if (body.action === "purchase" && body.record_expense) {
        const totalExpense = totalCost;

        if (totalExpense > 0) {
          const cat = db
            .prepare(
              "SELECT id FROM categories WHERE type = 'expense' AND LOWER(name) LIKE '%insumo%' LIMIT 1"
            )
            .get() as { id: number } | undefined;

          db.prepare(
            `INSERT INTO transactions
              (type, amount, date, category_id, payment_method, description, notes, quantity)
             VALUES ('expense', ?, ?, ?, ?, ?, ?, 1)`
          ).run(
            totalExpense,
            date,
            cat?.id ?? null,
            String(body.payment_method || "Transferencia"),
            `Compra de insumo: ${current.name} (${qty} ${current.unit})`,
            historyNote || (current.supplier ? `Proveedor: ${current.supplier}` : "")
          );
        }
      }

      const updated = db
        .prepare("SELECT * FROM supplies WHERE id = ?")
        .get(Number(id));
      return NextResponse.json(updated);
    }

    // Standard full update
    const name =
      body.name !== undefined ? String(body.name).trim() : current.name;
    if (!name) {
      return NextResponse.json(
        { error: "El nombre del insumo es obligatorio" },
        { status: 400 }
      );
    }

    const updatedStock =
      body.stock !== undefined ? Math.max(0, Number(body.stock)) : current.stock;
    const updatedCost =
      body.unit_cost !== undefined
        ? Math.max(0, Number(body.unit_cost))
        : current.unit_cost;

    db.prepare(
      `UPDATE supplies
       SET name = ?, unit = ?, stock = ?, min_stock = ?, unit_cost = ?, supplier = ?, notes = ?, updated_at = datetime('now')
       WHERE id = ?`
    ).run(
      name,
      body.unit !== undefined ? String(body.unit).trim() || "unidad" : current.unit,
      updatedStock,
      body.min_stock !== undefined
        ? Math.max(0, Number(body.min_stock))
        : current.min_stock,
      updatedCost,
      body.supplier !== undefined ? String(body.supplier).trim() : current.supplier,
      body.notes !== undefined ? String(body.notes).trim() : current.notes,
      Number(id)
    );

    if (updatedStock !== current.stock) {
      db.prepare(
        `INSERT INTO supply_history
          (supply_id, action, quantity, stock_before, stock_after, unit_cost, total_cost, notes, date)
         VALUES (?, 'adjustment', ?, ?, ?, ?, 0, ?, ?)`
      ).run(
        Number(id),
        updatedStock - current.stock,
        current.stock,
        updatedStock,
        updatedCost,
        "Ajuste manual de stock",
        new Date().toISOString().slice(0, 10)
      );
    }

    const updated = db
      .prepare("SELECT * FROM supplies WHERE id = ?")
      .get(Number(id));
    return NextResponse.json(updated);
  } catch (error) {
    console.error("PUT /api/supplies/[id] error:", error);
    return NextResponse.json(
      { error: "Error al actualizar insumo" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const tenant = await requireTenant();
    if (!tenant.ok) return tenant.response;
    const { db } = tenant;
    db.prepare("DELETE FROM supplies WHERE id = ?").run(Number(id));
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("DELETE /api/supplies/[id] error:", error);
    return NextResponse.json(
      { error: "Error al eliminar insumo" },
      { status: 500 }
    );
  }
}
