// src/lib/auth/session.ts
// Sesi sederhana satu-password: cookie berisi "kedaluwarsa.tanda-tangan-HMAC".
// Memakai Web Crypto agar bisa jalan di proxy.ts maupun di server biasa.

export const SESSION_COOKIE = "forge_session";
export const SESSION_MAX_AGE = 60 * 60 * 24 * 30; // 30 hari (detik)

const encoder = new TextEncoder();

function getSecret(): string | null {
  // AUTH_SECRET wajib di production; APP_PASSWORD sendiri tidak dipakai sebagai kunci tanda tangan.
  const secret = process.env.AUTH_SECRET;
  return secret && secret.length >= 16 ? secret : null;
}

async function hmacHex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, encoder.encode(message));
  return Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, "0")).join("");
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export function isAuthConfigured(): boolean {
  return Boolean(process.env.APP_PASSWORD) && getSecret() !== null;
}

// Bandingkan password lewat HMAC agar waktu pembandingan tidak membocorkan isinya.
export async function checkPassword(input: string): Promise<boolean> {
  const secret = getSecret();
  const expected = process.env.APP_PASSWORD;
  if (!secret || !expected) return false;
  const [a, b] = await Promise.all([hmacHex(secret, `pw:${input}`), hmacHex(secret, `pw:${expected}`)]);
  return safeEqual(a, b);
}

export async function createSessionToken(): Promise<string> {
  const secret = getSecret();
  if (!secret) throw new Error("AUTH_SECRET belum diset (minimal 16 karakter).");
  const expires = Math.floor(Date.now() / 1000) + SESSION_MAX_AGE;
  return `${expires}.${await hmacHex(secret, `session:${expires}`)}`;
}

export async function verifySessionToken(token: string | undefined): Promise<boolean> {
  const secret = getSecret();
  if (!secret || !token) return false;
  const [expiresStr, sig] = token.split(".");
  const expires = Number(expiresStr);
  if (!sig || !Number.isFinite(expires) || expires < Date.now() / 1000) return false;
  return safeEqual(sig, await hmacHex(secret, `session:${expires}`));
}
