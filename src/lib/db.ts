// src/lib/db.ts
// Satu PrismaClient bersama, agar hot reload saat dev tidak membuka koneksi baru terus-menerus.
import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma = globalForPrisma.prisma ?? new PrismaClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
