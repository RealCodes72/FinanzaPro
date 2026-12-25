import { NextRequest, NextResponse } from "next/server";
import { getSupabase, seedUserDefaults } from "@/lib/supabase";
import {
  createSession,
  hashPassword,
  SESSION_COOKIE_NAME,
} from "@/lib/auth";

export async function POST(req: NextRequest) {
  try {
    const sb = getSupabase();
    const body = await req.json();
    const username = String(body.username || "").trim().toLowerCase();
    const displayName = String(body.display_name || body.username || "").trim();
    const password = String(body.password || "");
    const businessName = String(body.business_name || "").trim();

    if (username.length < 3) {
      return NextResponse.json(
        { error: "El usuario o correo debe tener al menos 3 caracteres." },
        { status: 400 }
      );
    }

    if (password.length < 4) {
      return NextResponse.json(
        { error: "La clave debe tener al menos 4 caracteres." },
        { status: 400 }
      );
    }

    const { data: existing } = await sb
      .from("users")
      .select("id")
      .eq("username", username)
      .maybeSingle();

    if (existing) {
      return NextResponse.json(
        { error: "Ese nombre de usuario ya existe." },
        { status: 409 }
      );
    }

    const passwordHash = hashPassword(password);
    const { data: created, error } = await sb
      .from("users")
      .insert({
        username,
        display_name: displayName || username,
        password_hash: passwordHash,
      })
      .select("id, username, display_name")
      .single();

    if (error || !created) {
      throw error || new Error("No se pudo crear el usuario");
    }

    const userId = Number(created.id);
    await seedUserDefaults(userId, businessName);

    const token = await createSession(userId);
    const response = NextResponse.json(
      {
        user: {
          id: userId,
          username: created.username,
          display_name: created.display_name || created.username,
        },
      },
      { status: 201 }
    );

    response.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });

    return response;
  } catch (error) {
    console.error("POST /api/auth/register error:", error);
    return NextResponse.json(
      { error: "Error al crear la cuenta" },
      { status: 500 }
    );
  }
}
