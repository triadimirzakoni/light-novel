// prisma/seed.ts
// Mengisi database dengan lore awal dari papan tulis Canva.
// Aman dijalankan berulang: bila proyek sudah berisi arc, lore tidak disentuh sama sekali
// (editan, urutan, dan hapusan dari halaman /lore tidak akan dihidupkan lagi).
// Jalankan: npm run db:seed
import { PrismaClient } from "@prisma/client";
import { seedProject } from "../src/lib/story/seed";

const prisma = new PrismaClient();

async function main() {
  console.log(await seedProject(prisma));
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
