// src/lib/db.ts
// Satu PrismaClient bersama, agar hot reload saat dev tidak membuka koneksi baru terus-menerus.
import { PrismaClient } from "@prisma/client";

/**
 * Di Vercel tiap instance fungsi punya PrismaClient sendiri. Pooler Supabase mode session (port 5432)
 * hanya menerima 15 klien dan koneksi tertahan selama instance hidup, jadi aplikasi memakai
 * mode transaction (port 6543, host yang sama). Mode transaction menerima banyak klien, jadi tiap
 * instance boleh beberapa koneksi: satu halaman menjalankan beberapa query sekaligus, dan dengan
 * fluid compute beberapa request berbagi satu instance.
 * `prisma db push` saat build tetap memakai DATABASE_URL apa adanya.
 */
function datasourceUrl(): string | undefined {
  const url = process.env.DATABASE_URL;
  if (!url) return undefined;
  try {
    const u = new URL(url);
    if (u.hostname.endsWith(".pooler.supabase.com") && (u.port === "5432" || u.port === "")) {
      u.port = "6543";
      u.searchParams.set("pgbouncer", "true");
    }
    if (!u.searchParams.has("connection_limit")) u.searchParams.set("connection_limit", "5");
    if (!u.searchParams.has("pool_timeout")) u.searchParams.set("pool_timeout", "20");
    // Hanya hostname (tanpa user/password) untuk memeriksa region database.
    console.info(`[db] host ${u.hostname}:${u.port}`);
    return u.toString();
  } catch {
    return url;
  }
}

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma = globalForPrisma.prisma ?? new PrismaClient({ datasourceUrl: datasourceUrl() });

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
