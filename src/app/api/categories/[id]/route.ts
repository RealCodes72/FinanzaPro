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
    const body = await req.json();

    const { data: current } = await tenant.sb
      .from("categories")
      .select("*")
      .eq("id", Number(id))
      .eq("user_id", tenant.userId)
      .maybeSingle();

    if (!current) {
      return NextResponse.json(
        { error: "Categoría no encontrada" },
        { status: 404 }
      );
    }

    const { data: updated, error } = await tenant.sb
      .from("categories")
      .update({
        name: body.name !== undefined ? String(body.name).trim() : current.name,
        color: body.color !== undefined ? String(body.color) : current.color,
        monthly_budget:
          body.monthly_budget !== undefined
            ? Math.max(0, Number(body.monthly_budget || 0))
            : current.monthly_budget,
      })
      .eq("id", Number(id))
      .eq("user_id", tenant.userId)
      .select("*")
      .single();

    if (error) throw error;
    return NextResponse.json(updated);
  } catch (error) {
    console.error("PUT /api/categories/[id] error:", error);
    return NextResponse.json(
      { error: "Error al actualizar categoría" },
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
      .from("categories")
      .delete()
      .eq("id", Number(id))
      .eq("user_id", tenant.userId);

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("DELETE /api/categories/[id] error:", error);
    return NextResponse.json(
      { error: "Error al eliminar categoría" },
      { status: 500 }
    );
  }
}
