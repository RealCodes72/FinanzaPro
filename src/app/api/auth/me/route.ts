import { NextResponse } from "next/server";
import { getCurrentUser, getUsersCount } from "@/lib/auth";

export async function GET() {
  try {
    const user = await getCurrentUser();
    const hasUsers = getUsersCount() > 0;
    return NextResponse.json({ user, hasUsers });
  } catch (error) {
    console.error("GET /api/auth/me error:", error);
    return NextResponse.json(
      { error: "Error al verificar sesión" },
      { status: 500 }
    );
  }
}
