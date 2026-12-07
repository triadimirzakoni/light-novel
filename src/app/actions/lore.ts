// src/app/actions/lore.ts
// Server action halaman /lore: lore dunia, tokoh, rahasia, arc, sub-arc, dan Arc Planner AI.
"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireAuth } from "@/lib/auth/server";
import { STAGES } from "@/lib/story/stages";
import { getDefaultProject } from "@/lib/story/queries";
import { planSubArcs } from "@/lib/ai/gemini-server";
import { id, oneOf, text } from "@/lib/story/validate";
import { PLAN_STATUSES, type PlannedSubArc, type PlanStatusKey } from "@/lib/story/types";

const MAX_TITLE = 200;
const MAX_BLOCK = 50_000;

function title(value: unknown): string {
  const t = text(value, MAX_TITLE).trim();
  if (!t) throw new Error("Judul tidak boleh kosong.");
  return t;
}

function refresh() {
  revalidatePath("/lore");
  revalidatePath("/workspace", "layout");
}

async function projectId(): Promise<string> {
  const project = await getDefaultProject();
  if (!project) throw new Error("Proyek belum ada. Jalankan npm run db:seed dulu.");
  return project.id;
}

function newKey(prefix: string) {
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

// ---------------- Lore dunia ----------------

export async function saveLoreSection(sectionId: string, sectionTitle: string, content: string) {
  await requireAuth();
  await prisma.loreSection.update({
    where: { id: id(sectionId) },
    data: { title: title(sectionTitle), content: text(content, MAX_BLOCK) },
  });
  refresh();
}

export async function addLoreSection(sectionTitle: string) {
  await requireAuth();
  const pid = await projectId();
  const last = await prisma.loreSection.findFirst({ where: { projectId: pid }, orderBy: { order: "desc" } });
  await prisma.loreSection.create({
    data: { projectId: pid, key: newKey("bagian"), order: (last?.order ?? 0) + 1, title: title(sectionTitle), content: "" },
  });
  refresh();
}

export async function deleteLoreSection(sectionId: string) {
  await requireAuth();
  await prisma.loreSection.delete({ where: { id: id(sectionId) } });
  refresh();
}

// ---------------- Tokoh ----------------

export async function saveCharacter(
  characterId: string,
  data: { name: string; profile: string; resonance: string; startStage: string; abilities: Record<string, string> },
) {
  await requireAuth();
  const abilities: Record<string, string> = {};
  for (const s of STAGES) {
    const v = text(data.abilities?.[s] ?? "", MAX_BLOCK).trim();
    if (v) abilities[s] = v;
  }
  await prisma.character.update({
    where: { id: id(characterId) },
    data: {
      name: title(data.name),
      profile: text(data.profile, MAX_BLOCK),
      resonance: text(data.resonance, MAX_BLOCK),
      startStage: oneOf(data.startStage, STAGES, "Tahap"),
      abilities,
    },
  });
  refresh();
}

export async function addCharacter(name: string) {
  await requireAuth();
  const pid = await projectId();
  const last = await prisma.character.findFirst({ where: { projectId: pid }, orderBy: { order: "desc" } });
  await prisma.character.create({
    data: {
      projectId: pid,
      key: newKey("tokoh"),
      order: (last?.order ?? 0) + 1,
      name: title(name),
      profile: "",
      resonance: "",
      abilities: {},
    },
  });
  refresh();
}

export async function deleteCharacter(characterId: string) {
  await requireAuth();
  await prisma.character.delete({ where: { id: id(characterId) } });
  refresh();
}

// ---------------- Rahasia (urutan = rencana urutan terbuka) ----------------

export async function saveReveal(revealId: string, content: string) {
  await requireAuth();
  const t = text(content, MAX_BLOCK).trim();
  if (!t) throw new Error("Rahasia tidak boleh kosong.");
  await prisma.reveal.update({ where: { id: id(revealId) }, data: { text: t } });
  refresh();
}

export async function addReveal(content: string) {
  await requireAuth();
  const t = text(content, MAX_BLOCK).trim();
  if (!t) throw new Error("Rahasia tidak boleh kosong.");
  const pid = await projectId();
  const last = await prisma.reveal.findFirst({ where: { projectId: pid }, orderBy: { order: "desc" } });
  await prisma.reveal.create({ data: { projectId: pid, order: (last?.order ?? 0) + 1, text: t } });
  refresh();
}

export async function moveReveal(revealId: string, direction: number) {
  await requireAuth();
  const r = await prisma.reveal.findUniqueOrThrow({ where: { id: id(revealId) } });
  const up = direction < 0;
  const other = await prisma.reveal.findFirst({
    where: { projectId: r.projectId, order: up ? { lt: r.order } : { gt: r.order } },
    orderBy: { order: up ? "desc" : "asc" },
  });
  if (!other) return;
  // Tukar lewat nilai sementara supaya tidak melanggar @@unique(projectId, order).
  await prisma.$transaction([
    prisma.reveal.update({ where: { id: r.id }, data: { order: -1 } }),
    prisma.reveal.update({ where: { id: other.id }, data: { order: r.order } }),
    prisma.reveal.update({ where: { id: r.id }, data: { order: other.order } }),
  ]);
  refresh();
}

export async function deleteReveal(revealId: string) {
  await requireAuth();
  await prisma.$transaction(async (tx) => {
    const r = await tx.reveal.delete({ where: { id: id(revealId) } });
    const rest = await tx.reveal.findMany({
      where: { projectId: r.projectId, order: { gt: r.order } },
      orderBy: { order: "asc" },
    });
    for (const x of rest) await tx.reveal.update({ where: { id: x.id }, data: { order: x.order - 1 } });
  });
  refresh();
}

// ---------------- Arc ----------------

export async function saveArc(
  arcId: string,
  data: { title: string; summary: string; outline: string; status: string },
) {
  await requireAuth();
  const outline = text(data.outline, MAX_BLOCK).trim();
  await prisma.arc.update({
    where: { id: id(arcId) },
    data: {
      title: title(data.title),
      summary: text(data.summary, MAX_BLOCK),
      outline: outline || null,
      status: oneOf<PlanStatusKey>(data.status, PLAN_STATUSES, "Status"),
    },
  });
  refresh();
}

export async function addArc(arcTitle: string) {
  await requireAuth();
  const pid = await projectId();
  const last = await prisma.arc.findFirst({ where: { projectId: pid }, orderBy: { order: "desc" } });
  await prisma.arc.create({ data: { projectId: pid, order: (last?.order ?? 0) + 1, title: title(arcTitle), summary: "" } });
  refresh();
}

export async function moveArc(arcId: string, direction: number) {
  await requireAuth();
  const a = await prisma.arc.findUniqueOrThrow({ where: { id: id(arcId) } });
  const up = direction < 0;
  const other = await prisma.arc.findFirst({
    where: { projectId: a.projectId, order: up ? { lt: a.order } : { gt: a.order } },
    orderBy: { order: up ? "desc" : "asc" },
  });
  if (!other) return;
  await prisma.$transaction([
    prisma.arc.update({ where: { id: a.id }, data: { order: -1 } }),
    prisma.arc.update({ where: { id: other.id }, data: { order: a.order } }),
    prisma.arc.update({ where: { id: a.id }, data: { order: other.order } }),
  ]);
  refresh();
}

/** Sub-arc ikut terhapus; chapter di dalamnya tidak dihapus, hanya jadi "belum ditempatkan". */
export async function deleteArc(arcId: string) {
  await requireAuth();
  await prisma.$transaction(async (tx) => {
    const a = await tx.arc.delete({ where: { id: id(arcId) } });
    const rest = await tx.arc.findMany({
      where: { projectId: a.projectId, order: { gt: a.order } },
      orderBy: { order: "asc" },
    });
    for (const x of rest) await tx.arc.update({ where: { id: x.id }, data: { order: x.order - 1 } });
  });
  refresh();
}

// ---------------- Sub-arc ----------------

export async function saveSubArc(subArcId: string, data: { title: string; goal: string; status: string }) {
  await requireAuth();
  await prisma.subArc.update({
    where: { id: id(subArcId) },
    data: {
      title: title(data.title),
      goal: text(data.goal, MAX_BLOCK),
      status: oneOf<PlanStatusKey>(data.status, PLAN_STATUSES, "Status"),
    },
  });
  refresh();
}

/** Menambah sub-arc di akhir arc (manual atau dari Arc Planner). */
export async function addSubArcs(arcId: string, items: PlannedSubArc[]) {
  await requireAuth();
  if (!Array.isArray(items) || items.length === 0 || items.length > 20) throw new Error("Daftar sub-arc tidak valid.");
  const clean = items.map((it) => ({ title: title(it?.title), goal: text(it?.goal ?? "", MAX_BLOCK) }));
  const aid = id(arcId);
  await prisma.$transaction(async (tx) => {
    const last = await tx.subArc.findFirst({ where: { arcId: aid }, orderBy: { order: "desc" } });
    let order = last?.order ?? 0;
    for (const it of clean) await tx.subArc.create({ data: { arcId: aid, order: ++order, ...it } });
  });
  refresh();
}

export async function moveSubArc(subArcId: string, direction: number) {
  await requireAuth();
  const s = await prisma.subArc.findUniqueOrThrow({ where: { id: id(subArcId) } });
  const up = direction < 0;
  const other = await prisma.subArc.findFirst({
    where: { arcId: s.arcId, order: up ? { lt: s.order } : { gt: s.order } },
    orderBy: { order: up ? "desc" : "asc" },
  });
  if (!other) return;
  await prisma.$transaction([
    prisma.subArc.update({ where: { id: s.id }, data: { order: -1 } }),
    prisma.subArc.update({ where: { id: other.id }, data: { order: s.order } }),
    prisma.subArc.update({ where: { id: s.id }, data: { order: other.order } }),
  ]);
  refresh();
}

/** Chapter di dalamnya tidak dihapus, hanya jadi "belum ditempatkan". */
export async function deleteSubArc(subArcId: string) {
  await requireAuth();
  await prisma.$transaction(async (tx) => {
    const s = await tx.subArc.delete({ where: { id: id(subArcId) } });
    const rest = await tx.subArc.findMany({ where: { arcId: s.arcId, order: { gt: s.order } }, orderBy: { order: "asc" } });
    for (const x of rest) await tx.subArc.update({ where: { id: x.id }, data: { order: x.order - 1 } });
  });
  refresh();
}

// ---------------- Arc Planner (AI) ----------------

export async function proposeSubArcs(
  arcId: string,
  guidance: string,
): Promise<{ items?: PlannedSubArc[]; error?: string }> {
  await requireAuth();
  const arc = await prisma.arc.findUniqueOrThrow({ where: { id: id(arcId) }, select: { id: true, title: true } });
  try {
    const items = await planSubArcs(arc, text(guidance, 5_000));
    return items.length ? { items } : { error: "AI tidak memberi usulan. Coba lagi." };
  } catch (error) {
    console.error("Arc Planner gagal:", error);
    return { error: "Arc Planner gagal. Coba lagi." };
  }
}
