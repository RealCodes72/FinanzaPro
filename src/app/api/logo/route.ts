import fs from "node:fs";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { DATA_DIR } from "@/lib/db";
import { requireTenant } from "@/lib/tenant";

const ALLOWED_MIME: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/svg+xml": "svg",
  "image/gif": "gif",
};

function findExistingLogo(userId: number): { filePath: string; mime: string } | null {
  if (!fs.existsSync(DATA_DIR)) return null;
  const prefixes = userId <= 1 ? [`logo_u${userId}`, "logo"] : [`logo_u${userId}`];
  for (const prefix of prefixes) {
    for (const [mime, ext] of Object.entries(ALLOWED_MIME)) {
      const candidate = path.join(DATA_DIR, `${prefix}.${ext}`);
      if (fs.existsSync(/*turbopackIgnore: true*/ candidate)) {
        return { filePath: candidate, mime };
      }
    }
  }
  return null;
}

function removeExistingLogos(userId: number) {
  if (!fs.existsSync(DATA_DIR)) return;
  const prefixes = userId <= 1 ? [`logo_u${userId}`, "logo"] : [`logo_u${userId}`];
  for (const prefix of prefixes) {
    for (const ext of Object.values(ALLOWED_MIME)) {
      const candidate = path.join(DATA_DIR, `${prefix}.${ext}`);
      if (fs.existsSync(/*turbopackIgnore: true*/ candidate)) {
        fs.unlinkSync(/*turbopackIgnore: true*/ candidate);
      }
    }
  }
}

export async function GET() {
  try {
    const tenant = await requireTenant();
    if (!tenant.ok) return new NextResponse(null, { status: 404 });

    const found = findExistingLogo(tenant.user.id);
    if (!found) {
      return new NextResponse(null, { status: 404 });
    }
    const buffer = fs.readFileSync(/*turbopackIgnore: true*/ found.filePath);
    return new NextResponse(buffer, {
      status: 200,
      headers: {
        "Content-Type": found.mime,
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

    const ext = ALLOWED_MIME[file.type];
    if (!ext) {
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

    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }

    removeExistingLogos(tenant.user.id);
    const bytes = Buffer.from(await file.arrayBuffer());
    const dest = path.join(DATA_DIR, `logo_u${tenant.user.id}.${ext}`);
    fs.writeFileSync(/*turbopackIgnore: true*/ dest, bytes);

    const logoUrl = `/api/logo?v=${Date.now()}`;
    tenant.db
      .prepare(
        "INSERT INTO settings (key, value) VALUES ('logo_url', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
      )
      .run(logoUrl);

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

    removeExistingLogos(tenant.user.id);
    tenant.db
      .prepare(
        "INSERT INTO settings (key, value) VALUES ('logo_url', '') ON CONFLICT(key) DO UPDATE SET value = ''"
      )
      .run();
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("DELETE /api/logo error:", error);
    return NextResponse.json(
      { error: "Error al eliminar el logo" },
      { status: 500 }
    );
  }
}
