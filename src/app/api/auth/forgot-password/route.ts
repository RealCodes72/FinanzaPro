import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getSupabase } from "@/lib/supabase";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const email = String(body.email || "").trim().toLowerCase();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json(
        { error: "Ingresa un correo electrónico válido." },
        { status: 400 }
      );
    }

    const sb = getSupabase();

    // Check if user exists in our users table
    const { data: localUser } = await sb
      .from("users")
      .select("id, username, display_name")
      .eq("username", email)
      .maybeSingle();

    if (localUser) {
      // Ensure user also exists in Supabase Auth so recovery email can be sent
      await sb.auth.admin
        .createUser({
          email,
          password: crypto.randomBytes(16).toString("hex"),
          email_confirm: true,
          user_metadata: { display_name: localUser.display_name || email },
        })
        .catch(() => {});

      const origin =
        req.headers.get("origin") ||
        `${req.nextUrl.protocol}//${req.nextUrl.host}`;
      const redirectTo = `${origin}/reset-password`;

      const { error } = await sb.auth.resetPasswordForEmail(email, {
        redirectTo,
      });

      if (error) {
        console.error("Supabase resetPasswordForEmail error:", error.message);
        return NextResponse.json(
          {
            error:
              "No se pudo enviar el correo en este momento. Intenta nuevamente en unos minutos.",
          },
          { status: 429 }
        );
      }
    }

    // Always return success message to avoid leaking registered emails
    return NextResponse.json({
      ok: true,
      message:
        "Si el correo está registrado, recibirás un enlace para restablecer tu clave. Revisa también tu carpeta de spam.",
    });
  } catch (error) {
    console.error("POST /api/auth/forgot-password error:", error);
    return NextResponse.json(
      { error: "Error al solicitar recuperación de clave" },
      { status: 500 }
    );
  }
}
