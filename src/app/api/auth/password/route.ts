import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, hashPassword, verifyPassword } from "@/lib/auth";
import { getSupabase } from "@/lib/supabase";

export async function PUT(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "No autenticado" }, { status: 401 });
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

    const sb = getSupabase();
    const { data: row } = await sb
      .from("users")
      .select("password_hash")
      .eq("id", user.id)
      .single();

    if (!row || !verifyPassword(currentPassword, row.password_hash)) {
      return NextResponse.json(
        { error: "La clave actual es incorrecta." },
        { status: 400 }
      );
    }

    await sb
      .from("users")
      .update({ password_hash: hashPassword(newPassword) })
      .eq("id", user.id);

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("PUT /api/auth/password error:", error);
    return NextResponse.json(
      { error: "Error al cambiar clave" },
      { status: 500 }
    );
  }
}
