import { NextRequest, NextResponse } from "next/server";
import { requireTenant } from "@/lib/tenant";

const ALLOWED_MIMES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/svg+xml",
  "image/gif",
]);

export async function GET() {
  try {
    const tenant = await requireTenant();
    if (!tenant.ok) return new NextResponse(null, { status: 404 });

    const { data } = await tenant.sb
      .from("settings")
      .select("value")
      .eq("user_id", tenant.userId)
      .eq("key", "logo_data")
      .maybeSingle();

    if (!data?.value) {
      return new NextResponse(null, { status: 404 });
    }

    const match = /^data:([^;]+);base64,(.+)$/.exec(data.value);
    if (!match) {
      return new NextResponse(null, { status: 404 });
    }

    const [, mime, b64] = match;
    const buffer = Buffer.from(b64, "base64");
    return new NextResponse(buffer, {
      status: 200,
      headers: {
        "Content-Type": mime,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("GET /api/logo error:", error);
    return new NextResponse(null, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const tenant = await requireTenant();
    if (!tenant.ok) return tenant.response;

    const formData = await req.formData();
    const file = formData.get("logo");
    if (!file || !(file instanceof File)) {
      return NextResponse.json(
        { error: "No se recibió ninguna imagen." },
        { status: 400 }
      );
    }

    if (!ALLOWED_MIMES.has(file.type)) {
      return NextResponse.json(
        { error: "Formato no soportado. Usa PNG, JPG, WebP, GIF o SVG." },
        { status: 400 }
      );
    }

    if (file.size > 2 * 1024 * 1024) {
      return NextResponse.json(
        { error: "La imagen no puede superar los 2 MB." },
        { status: 400 }
      );
    }

    const bytes = Buffer.from(await file.arrayBuffer());
    const dataUri = `data:${file.type};base64,${bytes.toString("base64")}`;
    const logoUrl = `/api/logo?v=${Date.now()}`;

    await tenant.sb.from("settings").upsert(
      [
        { user_id: tenant.userId, key: "logo_data", value: dataUri },
        { user_id: tenant.userId, key: "logo_url", value: logoUrl },
      ],
      { onConflict: "user_id,key" }
    );

    return NextResponse.json({ logo_url: logoUrl });
  } catch (error) {
    console.error("POST /api/logo error:", error);
    return NextResponse.json(
      { error: "Error al subir el logo" },
      { status: 500 }
    );
  }
}

export async function DELETE() {
  try {
    const tenant = await requireTenant();
    if (!tenant.ok) return tenant.response;

    await tenant.sb.from("settings").upsert(
      [
        { user_id: tenant.userId, key: "logo_data", value: "" },
        { user_id: tenant.userId, key: "logo_url", value: "" },
      ],
      { onConflict: "user_id,key" }
    );

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("DELETE /api/logo error:", error);
    return NextResponse.json(
      { error: "Error al eliminar el logo" },
      { status: 500 }
    );
  }
}
