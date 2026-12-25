import fs from "node:fs";
import { NextRequest, NextResponse } from "next/server";
import { closeUserDb, getUserDb, getUserDbPath } from "@/lib/db";
import { requireTenant } from "@/lib/tenant";

export async function GET() {
  try {
    const tenant = await requireTenant();
    if (!tenant.ok) return tenant.response;

    tenant.db.exec("PRAGMA wal_checkpoint(TRUNCATE);");
    const dbPath = getUserDbPath(tenant.user.id);
    const buffer = fs.readFileSync(/*turbopackIgnore: true*/ dbPath);
    const stamp = new Date().toISOString().slice(0, 10);

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Disposition": `attachment; filename="finanzapro-${tenant.user.username}-${stamp}.db"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("GET /api/backup error:", error);
    return NextResponse.json(
      { error: "Error al generar respaldo" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const tenant = await requireTenant();
    if (!tenant.ok) return tenant.response;

    const formData = await req.formData();
    const file = formData.get("file");
    if (!file || !(file instanceof File)) {
      return NextResponse.json(
        { error: "Debes seleccionar un archivo de respaldo (.db)" },
        { status: 400 }
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const header = buffer.subarray(0, 16).toString("utf8");
    if (!header.startsWith("SQLite format 3")) {
      return NextResponse.json(
        { error: "El archivo no es una base de datos SQLite válida (.db)" },
        { status: 400 }
      );
    }

    const dbPath = getUserDbPath(tenant.user.id);
    closeUserDb(tenant.user.id);
    for (const suffix of ["-wal", "-shm"]) {
      const aux = `${dbPath}${suffix}`;
      if (fs.existsSync(/*turbopackIgnore: true*/ aux)) {
        fs.unlinkSync(/*turbopackIgnore: true*/ aux);
      }
    }

    fs.writeFileSync(/*turbopackIgnore: true*/ dbPath, buffer);
    getUserDb(tenant.user.id);

    return NextResponse.json({
      ok: true,
      message: "Respaldo restaurado correctamente",
    });
  } catch (error) {
    console.error("POST /api/backup error:", error);
    return NextResponse.json(
      { error: "Error al restaurar respaldo" },
      { status: 500 }
    );
  }
}
