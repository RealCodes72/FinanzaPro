import { NextResponse } from "next/server";
import { getCurrentUser, getUsersCount } from "@/lib/auth";

export async function GET() {
  try {
    const [user, count] = await Promise.all([
      getCurrentUser(),
      getUsersCount(),
    ]);
    return NextResponse.json({
      user,
      hasUsers: count > 0,
    });
  } catch (error) {
    console.error("GET /api/auth/me error:", error);
    return NextResponse.json({ user: null, hasUsers: false });
  }
}
