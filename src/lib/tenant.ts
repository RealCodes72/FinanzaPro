import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getCurrentUser } from "./auth";
import { getSupabase } from "./supabase";
import type { AuthUser } from "./types";

export type TenantContext =
  | { ok: true; user: AuthUser; userId: number; sb: SupabaseClient }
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
    userId: user.id,
    sb: getSupabase(),
  };
}
