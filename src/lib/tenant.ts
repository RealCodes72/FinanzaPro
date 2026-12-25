import { NextResponse } from "next/server";
import type { DatabaseSync } from "node:sqlite";
import { getCurrentUser } from "./auth";
import { getUserDb } from "./db";
import type { AuthUser } from "./types";

export type TenantContext =
  | { ok: true; user: AuthUser; db: DatabaseSync }
  | { ok: false; response: NextResponse };

export async function requireTenant(): Promise<TenantContext> {
  const user = await getCurrentUser();
  if (!user) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Debes iniciar sesión para acceder a esta función." },
        { status: 401 }
      ),
    };
  }
  return {
    ok: true,
    user,
    db: getUserDb(user.id),
  };
}
