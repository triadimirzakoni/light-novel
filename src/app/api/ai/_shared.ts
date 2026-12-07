// src/app/api/ai/_shared.ts
import { isAuthenticated } from "@/lib/auth/server";

export const MAX_INPUT_CHARS = 60_000;

// Baca body JSON, cek login dan batas panjang. Mengembalikan Response bila ditolak.
export async function readBody<T extends Record<string, unknown>>(
  request: Request,
  fields: (keyof T)[],
): Promise<T | Response> {
  if (!(await isAuthenticated())) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Body harus JSON." }, { status: 400 });
  }
  for (const f of fields) {
    const v = body[f as string];
    if (typeof v !== "string") {
      return Response.json({ error: `Field "${String(f)}" wajib berupa teks.` }, { status: 400 });
    }
    if (v.length > MAX_INPUT_CHARS) {
      return Response.json({ error: `Field "${String(f)}" terlalu panjang.` }, { status: 413 });
    }
  }
  return body as T;
}

export const textStreamHeaders = {
  "Content-Type": "text/plain; charset=utf-8",
  "Cache-Control": "no-store",
};
