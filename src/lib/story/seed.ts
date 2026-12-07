// src/lib/story/seed.ts
// Mengisi lore awal (dari papan tulis Canva) ke database. Dipakai oleh `npm run db:seed`
// dan tombol "Isi lore awal" di /workspace. Bila proyek sudah berisi arc, lore tidak disentuh.
import type { PrismaClient } from "@prisma/client";
import { NOVEL_SEED } from "./seed-data";

async function seedLore(prisma: PrismaClient, projectId: string) {
  const s = NOVEL_SEED;
  for (const [i, sec] of s.loreSections.entries()) {
    await prisma.loreSection.upsert({
      where: { projectId_key: { projectId: projectId, key: sec.key } },
      update: {},
      create: { projectId: projectId, key: sec.key, order: i + 1, title: sec.title, content: sec.content },
    });
  }

  for (const [i, c] of s.characters.entries()) {
    await prisma.character.upsert({
      where: { projectId_key: { projectId: projectId, key: c.key } },
      update: {},
      create: {
        projectId: projectId,
        key: c.key,
        order: i + 1,
        name: c.name,
        profile: c.profile,
        resonance: c.resonance,
        startStage: c.startStage,
        abilities: c.abilities,
      },
    });
  }

  for (const [i, text] of s.reveals.entries()) {
    await prisma.reveal.upsert({
      where: { projectId_order: { projectId: projectId, order: i + 1 } },
      update: {},
      create: { projectId: projectId, order: i + 1, text },
    });
  }

  for (const [i, a] of s.arcs.entries()) {
    const arc = await prisma.arc.upsert({
      where: { projectId_order: { projectId: projectId, order: i + 1 } },
      update: {},
      create: {
        projectId: projectId,
        order: i + 1,
        title: a.title,
        summary: a.summary,
        outline: a.outline ?? null,
        status: i === 0 ? "IN_PROGRESS" : "PLANNED",
      },
    });
    for (const [j, sa] of a.subArcs.entries()) {
      await prisma.subArc.upsert({
        where: { arcId_order: { arcId: arc.id, order: j + 1 } },
        update: {},
        create: { arcId: arc.id, order: j + 1, title: sa.title, goal: sa.goal },
      });
    }
  }
}

/** Membuat proyek dan lore awal bila belum ada; menautkan chapter lama. Mengembalikan ringkasan. */
export async function seedProject(prisma: PrismaClient): Promise<string> {
  const s = NOVEL_SEED;
  const project = await prisma.project.upsert({
    where: { slug: s.slug },
    update: {},
    create: { slug: s.slug, title: s.title },
  });
  const alreadySeeded = (await prisma.arc.count({ where: { projectId: project.id } })) > 0;
  if (!alreadySeeded) await seedLore(prisma, project.id);

  // Chapter lama (sebelum ada proyek) ditautkan ke proyek ini. Isinya tidak diubah.
  const linked = await prisma.chapter.updateMany({ where: { projectId: null }, data: { projectId: project.id } });

  const counts = await Promise.all([
    prisma.loreSection.count({ where: { projectId: project.id } }),
    prisma.character.count({ where: { projectId: project.id } }),
    prisma.reveal.count({ where: { projectId: project.id } }),
    prisma.arc.count({ where: { projectId: project.id } }),
    prisma.subArc.count({ where: { arc: { projectId: project.id } } }),
  ]);
  return `${alreadySeeded ? "Lore sudah ada, dilewati. " : ""}Proyek "${project.title}": ${counts[0]} bagian lore, ${counts[1]} tokoh, ${counts[2]} rahasia, ${counts[3]} arc, ${counts[4]} sub-arc. ${linked.count} chapter lama ditautkan.`;
}
