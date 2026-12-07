// src/lib/db.ts
// Satu PrismaClient bersama, agar hot reload saat dev tidak membuka koneksi baru terus-menerus.
import { PrismaClient } from "@prisma/client";

/**
 * Di Vercel tiap instance fungsi punya PrismaClient sendiri. Pooler Supabase (session mode)
 * hanya menerima 15 klien, jadi tiap instance dibatasi 1 koneksi kecuali URL sudah menentukannya.
 */
function datasourceUrl(): string | undefined {
  const url = process.env.DATABASE_URL;
  if (!url) return undefined;
  try {
    const u = new URL(url);
    if (!u.searchParams.has("connection_limit")) u.searchParams.set("connection_limit", "1");
    return u.toString();
  } catch {
    return url;
  }
}

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma = globalForPrisma.prisma ?? new PrismaClient({ datasourceUrl: datasourceUrl() });

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
