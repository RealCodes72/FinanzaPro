import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getCurrentUser, hashPassword, verifyPassword } from "@/lib/auth";

export async function PUT(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    }

    const body = await req.json();
    const currentPassword = String(body.current_password || "");
    const newPassword = String(body.new_password || "");

    if (newPassword.length < 4) {
      return NextResponse.json(
        { error: "La nueva clave debe tener al menos 4 caracteres." },
        { status: 400 }
      );
    }

    const db = getDb();
    const row = db
      .prepare("SELECT password_hash FROM users WHERE id = ?")
      .get(user.id) as { password_hash: string } | undefined;

    if (!row || !verifyPassword(currentPassword, row.password_hash)) {
      return NextResponse.json(
        { error: "La clave actual es incorrecta." },
        { status: 400 }
      );
    }

    db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(
      hashPassword(newPassword),
      user.id
    );

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("PUT /api/auth/password error:", error);
    return NextResponse.json(
      { error: "Error al cambiar la clave" },
      { status: 500 }
    );
  }
}
