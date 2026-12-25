import { NextRequest, NextResponse } from "next/server";
import { requireTenant } from "@/lib/tenant";

export async function GET(req: NextRequest) {
  const { searchParams } = req.nextUrl;
  try {
    const tenant = await requireTenant();
    if (!tenant.ok) return tenant.response;

    const month = searchParams.get("month");
    const start = searchParams.get("start");
    const end = searchParams.get("end");
    const type = searchParams.get("type");
    const status = searchParams.get("status");
    const categoryId = searchParams.get("category_id");
    const paymentMethod = searchParams.get("payment_method");
    const search = searchParams.get("search")?.trim().toLowerCase();

    let query = tenant.sb
      .from("transactions")
      .select("*")
      .eq("user_id", tenant.userId)
      .order("date", { ascending: false })
      .order("id", { ascending: false });

    if (start && end) {
      query = query.gte("date", start).lte("date", end);
    } else if (month && month !== "all") {
      query = query.gte("date", `${month}-01`).lte("date", `${month}-31`);
    }
    if (type === "income" || type === "expense") {
      query = query.eq("type", type);
    }
    if (status === "paid" || status === "pending") {
      query = query.eq("status", status);
    }
    if (categoryId && categoryId !== "all") {
      query = query.eq("category_id", Number(categoryId));
    }
    if (paymentMethod && paymentMethod !== "all") {
      query = query.eq("payment_method", paymentMethod);
    }

    const [{ data: txs }, { data: cats }, { data: clients }, { data: products }] =
      await Promise.all([
        query,
        tenant.sb
          .from("categories")
          .select("id, name, color")
          .eq("user_id", tenant.userId),
        tenant.sb.from("clients").select("id, name").eq("user_id", tenant.userId),
        tenant.sb.from("products").select("id, name").eq("user_id", tenant.userId),
      ]);

    const catMap = new Map((cats || []).map((c) => [Number(c.id), c]));
    const clientMap = new Map((clients || []).map((c) => [Number(c.id), c.name]));
    const prodMap = new Map((products || []).map((p) => [Number(p.id), p.name]));

    let enriched = (txs || []).map((t) => {
      const cat = t.category_id ? catMap.get(Number(t.category_id)) : null;
      return {
        ...t,
        category_name: cat?.name ?? null,
        category_color: cat?.color ?? null,
        client_name: t.client_id ? clientMap.get(Number(t.client_id)) ?? null : null,
        product_name: t.product_id ? prodMap.get(Number(t.product_id)) ?? null : null,
      };
    });

    if (search) {
      enriched = enriched.filter((t) =>
        [t.description, t.notes, t.category_name, t.client_name, t.product_name]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(search))
      );
    }

    return NextResponse.json(enriched);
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

    const body = await req.json();

    // Bulk import support
    if (Array.isArray(body.items)) {
      const { data: categories } = await tenant.sb
        .from("categories")
        .select("id, name, type")
        .eq("user_id", tenant.userId);
      const catList = categories || [];

      const rowsToInsert = [];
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
          const found = catList.find(
            (c) =>
              c.name.toLowerCase() ===
                String(item.category_name).trim().toLowerCase() &&
              c.type === type
          );
          if (found) categoryId = Number(found.id);
        }

        rowsToInsert.push({
          user_id: tenant.userId,
          type,
          amount,
          date,
          category_id: categoryId,
          payment_method: String(item.payment_method || "Transferencia"),
          description: String(item.description || ""),
          notes: String(item.notes || ""),
          client_id: item.client_id ? Number(item.client_id) : null,
          product_id: item.product_id ? Number(item.product_id) : null,
          quantity: Math.max(1, Number(item.quantity || 1)),
          status: item.status === "pending" ? "pending" : "paid",
        });
      }

      if (rowsToInsert.length > 0) {
        await tenant.sb.from("transactions").insert(rowsToInsert);
      }
      return NextResponse.json({ imported: rowsToInsert.length }, { status: 201 });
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

    const { data: created, error } = await tenant.sb
      .from("transactions")
      .insert({
        user_id: tenant.userId,
        type,
        amount,
        date,
        category_id: body.category_id ? Number(body.category_id) : null,
        payment_method: String(body.payment_method || "Transferencia"),
        description: String(body.description || ""),
        notes: String(body.notes || ""),
        client_id: body.client_id ? Number(body.client_id) : null,
        product_id: productId,
        quantity,
        status: txStatus,
        due_date: dueDate,
        has_iva: hasIva,
        iva_amount: ivaAmount,
      })
      .select("*")
      .single();

    if (error || !created) throw error || new Error("Error al crear movimiento");

    // Auto-deduct linked supplies when selling a product with a recipe
    let suppliesDeducted = 0;
    if (type === "income" && productId && body.deduct_supplies) {
      const [{ data: recipeRows }, { data: product }] = await Promise.all([
        tenant.sb
          .from("product_supplies")
          .select("supply_id, quantity")
          .eq("product_id", productId)
          .eq("user_id", tenant.userId),
        tenant.sb
          .from("products")
          .select("name")
          .eq("id", productId)
          .eq("user_id", tenant.userId)
          .maybeSingle(),
      ]);

      for (const r of recipeRows || []) {
        const usedQty = Number(r.quantity) * quantity;
        if (usedQty <= 0) continue;
        const { data: sup } = await tenant.sb
          .from("supplies")
          .select("stock, unit_cost")
          .eq("id", r.supply_id)
          .eq("user_id", tenant.userId)
          .maybeSingle();
        if (!sup) continue;

        const newStock = Math.max(0, Number(sup.stock) - usedQty);
        await tenant.sb
          .from("supplies")
          .update({ stock: newStock, updated_at: new Date().toISOString() })
          .eq("id", r.supply_id)
          .eq("user_id", tenant.userId);

        await tenant.sb.from("supply_history").insert({
          user_id: tenant.userId,
          supply_id: r.supply_id,
          action: "use",
          quantity: -usedQty,
          stock_before: Number(sup.stock),
          stock_after: newStock,
          unit_cost: Number(sup.unit_cost),
          total_cost: 0,
          notes: `Venta automática: ${product?.name || "Producto"} x${quantity}`,
          date,
        });
        suppliesDeducted++;
      }
    }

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
