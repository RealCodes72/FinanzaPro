import { NextRequest, NextResponse } from "next/server";
import { requireTenant } from "@/lib/tenant";

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const tenant = await requireTenant();
    if (!tenant.ok) return tenant.response;

    const { id } = await context.params;
    await tenant.sb
      .from("products")
      .delete()
      .eq("id", Number(id))
      .eq("user_id", tenant.userId);

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("DELETE /api/products/[id] error:", error);
    return NextResponse.json(
      { error: "Error al eliminar producto" },
      { status: 500 }
    );
  }
}
