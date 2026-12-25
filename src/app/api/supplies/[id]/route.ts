import { NextRequest, NextResponse } from "next/server";
import { requireTenant } from "@/lib/tenant";

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const tenant = await requireTenant();
    if (!tenant.ok) return tenant.response;

    const { id } = await context.params;
    const supplyId = Number(id);
    const body = await req.json();

    const { data: current } = await tenant.sb
      .from("supplies")
      .select("*")
      .eq("id", supplyId)
      .eq("user_id", tenant.userId)
      .maybeSingle();

    if (!current) {
      return NextResponse.json(
        { error: "Insumo no encontrado" },
        { status: 404 }
      );
    }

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
          : Number(current.unit_cost);

      const newStock =
        body.action === "purchase"
          ? Number(current.stock) + qty
          : Math.max(0, Number(current.stock) - qty);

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

      const { data: updated } = await tenant.sb
        .from("supplies")
        .update({
          stock: newStock,
          unit_cost: newUnitCost,
          updated_at: new Date().toISOString(),
        })
        .eq("id", supplyId)
        .eq("user_id", tenant.userId)
        .select("*")
        .single();

      await tenant.sb.from("supply_history").insert({
        user_id: tenant.userId,
        supply_id: supplyId,
        action: body.action,
        quantity: body.action === "purchase" ? qty : -qty,
        stock_before: Number(current.stock),
        stock_after: newStock,
        unit_cost: newUnitCost,
        total_cost: totalCost,
        notes: historyNote,
        date,
      });

      if (body.action === "purchase" && body.record_expense && totalCost > 0) {
        const { data: cats } = await tenant.sb
          .from("categories")
          .select("id, name")
          .eq("user_id", tenant.userId)
          .eq("type", "expense");
        const cat = (cats || []).find((c) =>
          c.name.toLowerCase().includes("insumo")
        );

        await tenant.sb.from("transactions").insert({
          user_id: tenant.userId,
          type: "expense",
          amount: totalCost,
          date,
          category_id: cat?.id ?? null,
          payment_method: String(body.payment_method || "Transferencia"),
          description: `Compra insumo: ${current.name} (${qty} ${current.unit})`,
          notes: historyNote || (current.supplier ? `Proveedor: ${current.supplier}` : ""),
          quantity: 1,
          status: "paid",
        });
      }

      return NextResponse.json(updated);
    }

    // Standard full edit
    const name =
      body.name !== undefined ? String(body.name).trim() || current.name : current.name;
    const unit =
      body.unit !== undefined ? String(body.unit).trim() || current.unit : current.unit;
    const stock =
      body.stock !== undefined ? Math.max(0, Number(body.stock || 0)) : Number(current.stock);
    const minStock =
      body.min_stock !== undefined
        ? Math.max(0, Number(body.min_stock || 0))
        : Number(current.min_stock);
    const unitCost =
      body.unit_cost !== undefined
        ? Math.max(0, Number(body.unit_cost || 0))
        : Number(current.unit_cost);
    const supplier =
      body.supplier !== undefined ? String(body.supplier).trim() : current.supplier;
    const notes =
      body.notes !== undefined ? String(body.notes).trim() : current.notes;

    const { data: updated, error } = await tenant.sb
      .from("supplies")
      .update({
        name,
        unit,
        stock,
        min_stock: minStock,
        unit_cost: unitCost,
        supplier,
        notes,
        updated_at: new Date().toISOString(),
      })
      .eq("id", supplyId)
      .eq("user_id", tenant.userId)
      .select("*")
      .single();

    if (error) throw error;

    if (stock !== Number(current.stock)) {
      const diff = stock - Number(current.stock);
      await tenant.sb.from("supply_history").insert({
        user_id: tenant.userId,
        supply_id: supplyId,
        action: "adjustment",
        quantity: diff,
        stock_before: Number(current.stock),
        stock_after: stock,
        unit_cost: unitCost,
        total_cost: 0,
        notes: "Ajuste manual de stock",
        date: new Date().toISOString().slice(0, 10),
      });
    }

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
    const tenant = await requireTenant();
    if (!tenant.ok) return tenant.response;

    const { id } = await context.params;
    await tenant.sb
      .from("supplies")
      .delete()
      .eq("id", Number(id))
      .eq("user_id", tenant.userId);

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("DELETE /api/supplies/[id] error:", error);
    return NextResponse.json(
      { error: "Error al eliminar insumo" },
      { status: 500 }
    );
  }
}
