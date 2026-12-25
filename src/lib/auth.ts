import crypto from "node:crypto";
import { cookies } from "next/headers";
import { getSupabase } from "./supabase";
import type { AuthUser } from "./types";

export const SESSION_COOKIE_NAME = "finanzapro_session";
const SESSION_DAYS = 30;

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, keyHex] = stored.split(":");
  if (!salt || !keyHex) return false;
  const keyBuf = Buffer.from(keyHex, "hex");
  const derived = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derived.length) return false;
  return crypto.timingSafeEqual(keyBuf, derived);
}

export async function createSession(userId: number): Promise<string> {
  const sb = getSupabase();
  const token = crypto.randomBytes(32).toString("hex");
  const expires = new Date(
    Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000
  ).toISOString();
  const { error } = await sb
    .from("sessions")
    .insert({ token, user_id: userId, expires_at: expires });
  if (error) throw error;
  return token;
}

export async function deleteSession(token: string): Promise<void> {
  const sb = getSupabase();
  await sb.from("sessions").delete().eq("token", token);
}

export async function getCurrentUser(): Promise<AuthUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;

  const sb = getSupabase();
  const { data: session } = await sb
    .from("sessions")
    .select("user_id, expires_at")
    .eq("token", token)
    .maybeSingle();

  if (!session) return null;
  if (new Date(session.expires_at).getTime() < Date.now()) {
    await deleteSession(token);
    return null;
  }

  const { data: user } = await sb
    .from("users")
    .select("id, username, display_name")
    .eq("id", session.user_id)
    .maybeSingle();

  if (!user) return null;

  return {
    id: Number(user.id),
    username: user.username,
    display_name: user.display_name || user.username,
  };
}

export async function getUsersCount(): Promise<number> {
  const sb = getSupabase();
  const { count } = await sb
    .from("users")
    .select("id", { count: "exact", head: true });
  return Number(count || 0);
}
