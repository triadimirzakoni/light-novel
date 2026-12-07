// src/lib/auth/server.ts
// Pemeriksaan sesi untuk server action dan route handler (lapisan kedua setelah proxy.ts).
import { cookies } from "next/headers";
import { SESSION_COOKIE, verifySessionToken } from "./session";

export async function isAuthenticated(): Promise<boolean> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return verifySessionToken(token);
}

export async function requireAuth(): Promise<void> {
  if (!(await isAuthenticated())) throw new Error("Unauthorized");
}
