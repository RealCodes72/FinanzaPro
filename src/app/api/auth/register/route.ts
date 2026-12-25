import { NextRequest, NextResponse } from "next/server";
import { getDb, getUserDb } from "@/lib/db";
import {
  createSession,
  hashPassword,
  SESSION_COOKIE_NAME,
} from "@/lib/auth";

export async function POST(req: NextRequest) {
  try {
    const db = getDb();
    const body = await req.json();
    const username = String(body.username || "").trim().toLowerCase();
    const displayName = String(body.display_name || body.username || "").trim();
    const password = String(body.password || "");
    const businessName = String(body.business_name || "").trim();

    if (username.length < 3) {
      return NextResponse.json(
        {
          error: "El usuario o correo debe tener al menos 3 caracteres.",
        },
        { status: 400 }
      );
    }

    if (password.length < 4) {
      return NextResponse.json(
        { error: "La clave debe tener al menos 4 caracteres." },
        { status: 400 }
      );
    }

    const existing = db
      .prepare("SELECT id FROM users WHERE username = ?")
      .get(username);
    if (existing) {
      return NextResponse.json(
        { error: "Ese nombre de usuario ya existe." },
        { status: 409 }
      );
    }

    const passwordHash = hashPassword(password);
    const res = db
      .prepare(
        "INSERT INTO users (username, display_name, password_hash) VALUES (?, ?, ?)"
      )
      .run(username, displayName || username, passwordHash);

    const userId = Number(res.lastInsertRowid);

    // Initialize the new user's isolated database and set their business name
    const userDb = getUserDb(userId);
    if (businessName) {
      userDb
        .prepare(
          "INSERT INTO settings (key, value) VALUES ('business_name', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
        )
        .run(businessName);
    }

    const token = createSession(userId);
    const response = NextResponse.json(
      {
        user: {
          id: userId,
          username,
          display_name: displayName || username,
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
