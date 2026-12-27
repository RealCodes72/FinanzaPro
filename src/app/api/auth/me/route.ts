import { connection, NextResponse } from "next/server";
import { getCurrentUser, getUsersCount } from "@/lib/auth";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
};

export async function GET() {
  await connection();
  try {
    const user = await getCurrentUser();
    const count = await getUsersCount();
    return NextResponse.json(
      {
        user,
        hasUsers: count > 0,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    console.error("GET /api/auth/me error:", error);
    return NextResponse.json(
      { user: null, hasUsers: false },
      { headers: NO_STORE_HEADERS }
    );
  }
}
