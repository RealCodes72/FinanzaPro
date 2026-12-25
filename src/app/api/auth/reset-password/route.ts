import { NextRequest, NextResponse } from "next/server";
import { getSupabase } from "@/lib/supabase";
import {
  createSession,
  hashPassword,
  SESSION_COOKIE_NAME,
} from "@/lib/auth";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const accessToken = String(body.access_token || "").trim();
    const newPassword = String(body.new_password || "");

    if (!accessToken) {
      return NextResponse.json(
        { error: "El enlace de recuperación es inválido o expiró." },
        { status: 400 }
      );
    }

    if (newPassword.length < 6) {
      return NextResponse.json(
        { error: "La nueva clave debe tener al menos 6 caracteres." },
        { status: 400 }
      );
    }

    const sb = getSupabase();

    // Cryptographically verify the Supabase recovery access token
    const {
      data: { user: authUser },
      error: verifyErr,
    } = await sb.auth.getUser(accessToken);

    if (verifyErr || !authUser || !authUser.email) {
      return NextResponse.json(
        {
          error:
            "El enlace de recuperación expiró o ya fue utilizado. Solicita uno nuevo.",
        },
        { status: 401 }
      );
    }

    const email = authUser.email.toLowerCase();

    // Update password in Supabase Auth
    await sb.auth.admin.updateUserById(authUser.id, {
      password: newPassword,
    });

    // Update password hash in our users table
    const { data: localUser, error: updateErr } = await sb
      .from("users")
      .update({ password_hash: hashPassword(newPassword) })
      .eq("username", email)
      .select("id, username, display_name")
      .maybeSingle();

    if (updateErr || !localUser) {
      return NextResponse.json(
        { error: "No se encontró una cuenta asociada a este correo." },
        { status: 404 }
      );
    }

    // Log the user in automatically with a fresh session
    const token = await createSession(Number(localUser.id));
    const response = NextResponse.json({
      ok: true,
      user: {
        id: Number(localUser.id),
        username: localUser.username,
        display_name: localUser.display_name || localUser.username,
      },
    });

    response.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });

    return response;
  } catch (error) {
    console.error("POST /api/auth/reset-password error:", error);
    return NextResponse.json(
      { error: "Error al restablecer la clave" },
      { status: 500 }
    );
  }
}
