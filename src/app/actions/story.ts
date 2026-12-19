// src/app/actions/story.ts
"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireAuth } from "@/lib/auth/server";
import { STAGES, stageIndex, type StageKey } from "@/lib/story/stages";
import type {
  BeatDTO,
  ChapterStepKey,
  FinalSuggestion,
  MemoryDTO,
  ReviewLedger,
  ReviewState,
  StateChangeDTO,
} from "@/lib/story/types";
import { getStoryContext } from "@/lib/story/context";
import { detectFinalChanges, generateMemory } from "@/lib/ai/gemini-server";
import { countWords, htmlToParagraphs, htmlToText } from "@/lib/text";
import { languageProblem } from "@/lib/story/checks";
import { id, text } from "@/lib/story/validate";

const STEPS: ChapterStepKey[] = ["PLAN", "DRAFT", "FORGED", "AI_REVIEWED", "AI_REVISED", "AUTHOR_REVIEW", "FINAL"];
const INPUTS = ["DETAIL", "OUTLINE", "AI_SUGGESTED"] as const;

async function assertEditable(chapterId: string) {
  const ch = await prisma.chapter.findUnique({ where: { id: chapterId }, select: { step: true } });
  if (!ch) throw new Error("Chapter tidak ditemukan.");
  if (ch.step === "FINAL") throw new Error("Chapter sudah final. Buka lagi dulu untuk mengedit.");
}

// ---------------- Struktur ----------------

export async function createChapter(subArcIdInput: string): Promise<string> {
  await requireAuth();
  const subArcId = id(subArcIdInput);
  const subArc = await prisma.subArc.findUniqueOrThrow({ where: { id: subArcId }, include: { arc: true } });
  const [last, total] = await Promise.all([
    prisma.chapter.findFirst({ where: { subArcId }, orderBy: { order: "desc" }, select: { order: true } }),
    prisma.chapter.count({ where: { projectId: subArc.arc.projectId } }),
  ]);
  const chapter = await prisma.chapter.create({
    data: {
      title: `Chapter ${total + 1}`,
      draftContent: "",
      proseContent: "",
      projectId: subArc.arc.projectId,
      subArcId,
      order: (last?.order ?? 0) + 1,
      step: "PLAN",
      beats: { create: [{ order: 1, input: "DETAIL", content: "" }] },
    },
  });
  revalidatePath("/workspace");
  return chapter.id;
}

export async function assignChapter(chapterIdInput: string, subArcIdInput: string) {
  await requireAuth();
  const chapterId = id(chapterIdInput);
  const subArcId = id(subArcIdInput);
  const [subArc, chapter] = await Promise.all([
    prisma.subArc.findUniqueOrThrow({ where: { id: subArcId }, include: { arc: true } }),
    prisma.chapter.findUniqueOrThrow({ where: { id: chapterId }, select: { projectId: true } }),
  ]);
  if (chapter.projectId && chapter.projectId !== subArc.arc.projectId) {
    throw new Error("Sub-arc itu milik proyek lain.");
  }
  const last = await prisma.chapter.findFirst({ where: { subArcId }, orderBy: { order: "desc" }, select: { order: true } });
  await prisma.chapter.update({
    where: { id: chapterId },
    data: { subArcId, projectId: subArc.arc.projectId, order: (last?.order ?? 0) + 1 },
  });
  revalidatePath("/workspace");
  revalidatePath(`/workspace/chapter/${chapterId}`);
}

/** Geser chapter satu posisi naik (-1) atau turun (+1) di dalam sub-arcnya. */
export async function moveChapter(chapterIdInput: string, direction: number) {
  await requireAuth();
  const chapter = await prisma.chapter.findUniqueOrThrow({ where: { id: id(chapterIdInput) } });
  if (!chapter.subArcId) return;
  const siblings = await prisma.chapter.findMany({
    where: { subArcId: chapter.subArcId },
    orderBy: [{ order: "asc" }, { createdAt: "asc" }],
    select: { id: true },
  });
  const ids = siblings.map((s) => s.id);
  const from = ids.indexOf(chapter.id);
  const to = from + (direction < 0 ? -1 : 1);
  if (from < 0 || to < 0 || to >= ids.length) return;
  [ids[from], ids[to]] = [ids[to], ids[from]];
  // Nomori ulang 1..n supaya urutan selalu jelas (chapter lama bisa punya order sama).
  await prisma.$transaction(ids.map((cid, i) => prisma.chapter.update({ where: { id: cid }, data: { order: i + 1 } })));
  revalidatePath("/workspace");
  revalidatePath(`/workspace/chapter/${chapter.id}`);
}

export async function renameChapter(chapterIdInput: string, titleInput: string) {
  await requireAuth();
  const title = text(titleInput, 200).trim() || "Untitled Chapter";
  await prisma.chapter.update({ where: { id: id(chapterIdInput) }, data: { title } });
  revalidatePath("/workspace");
}

export async function deleteChapter(chapterIdInput: string) {
  await requireAuth();
  const chapterId = id(chapterIdInput);
  // Chapter final dipakai sebagai memori dan status cerita: harus dibuka lagi dulu sebelum dihapus.
  await assertEditable(chapterId);
  await prisma.chapter.delete({ where: { id: chapterId } });
  revalidatePath("/workspace");
}

// ---------------- Isi chapter ----------------

export async function saveBeats(chapterIdInput: string, beatsInput: BeatDTO[]) {
  await requireAuth();
  const chapterId = id(chapterIdInput);
  await assertEditable(chapterId);
  if (!Array.isArray(beatsInput) || beatsInput.length > 100) throw new Error("Daftar adegan tidak valid.");
  const beats = beatsInput.map((b, i) => ({
    chapterId,
    order: i + 1,
    input: INPUTS.includes(b.input) ? b.input : "DETAIL",
    content: text(b.content),
    forged: text(b.forged),
  }));
  await prisma.$transaction([
    prisma.beat.deleteMany({ where: { chapterId } }),
    prisma.beat.createMany({ data: beats }),
    prisma.chapter.update({ where: { id: chapterId }, data: { updatedAt: new Date() } }),
  ]);
}

/**
 * Menyimpan prosa chapter saat ini.
 * step: pindahkan chapter ke langkah ini. snapshot: simpan juga salinan ke riwayat versi.
 */
export async function saveProse(
  chapterIdInput: string,
  proseInput: string,
  opts: { step?: ChapterStepKey; snapshot?: ChapterStepKey; note?: string } = {},
) {
  await requireAuth();
  const chapterId = id(chapterIdInput);
  await assertEditable(chapterId);
  const prose = text(proseInput);
  const step = opts.step && STEPS.includes(opts.step) && opts.step !== "FINAL" ? opts.step : undefined;
  const snapshot = opts.snapshot && STEPS.includes(opts.snapshot) ? opts.snapshot : undefined;
  // Hasil AI (forge/revisi) akan menimpa prosa: simpan dulu prosa yang sekarang bila belum ada di riwayat,
  // supaya editan penulis sebelumnya selalu bisa dipulihkan.
  if (snapshot) await snapshotCurrent(chapterId, prose, "Sebelum ditimpa");
  await prisma.$transaction([
    prisma.chapter.update({ where: { id: chapterId }, data: { proseContent: prose, ...(step ? { step } : {}) } }),
    ...(snapshot
      ? [
          prisma.chapterVersion.create({
            data: { chapterId, step: snapshot, content: prose, note: opts.note ? text(opts.note, 500) : null },
          }),
        ]
      : []),
  ]);
}

// ---------------- Riwayat versi ----------------

/** Versi yang berisi prosa (AI_REVIEWED menyimpan JSON review, bukan prosa). */
const PROSE_VERSION = { step: { not: "AI_REVIEWED" as const } };
const MAX_VERSIONS = 40;

/** Simpan prosa yang ada di database sebagai versi, bila berbeda dari isi baru dan dari versi terakhir. */
async function snapshotCurrent(chapterId: string, incoming: string | null, note: string) {
  const [chapter, newest] = await Promise.all([
    prisma.chapter.findUnique({ where: { id: chapterId }, select: { proseContent: true, step: true } }),
    prisma.chapterVersion.findFirst({ where: { chapterId, ...PROSE_VERSION }, orderBy: { createdAt: "desc" }, select: { content: true } }),
  ]);
  const current = chapter?.proseContent ?? "";
  if (!chapter || !htmlToText(current).trim() || current === incoming || current === newest?.content) return;
  await prisma.chapterVersion.create({
    data: { chapterId, step: chapter.step === "FINAL" ? "AUTHOR_REVIEW" : chapter.step, content: current, note },
  });
  await pruneVersions(chapterId);
}

/** Simpan paling banyak MAX_VERSIONS versi prosa; versi FINAL tidak pernah dihapus. */
async function pruneVersions(chapterId: string) {
  const old = await prisma.chapterVersion.findMany({
    where: { chapterId, step: { notIn: ["AI_REVIEWED", "FINAL"] } },
    orderBy: { createdAt: "desc" },
    skip: MAX_VERSIONS,
    select: { id: true },
  });
  if (old.length) await prisma.chapterVersion.deleteMany({ where: { id: { in: old.map((v) => v.id) } } });
}

export type VersionSummary = { id: string; step: ChapterStepKey; note: string | null; createdAt: string; words: number };

export async function listVersions(chapterIdInput: string): Promise<VersionSummary[]> {
  await requireAuth();
  const versions = await prisma.chapterVersion.findMany({
    where: { chapterId: id(chapterIdInput), ...PROSE_VERSION },
    orderBy: { createdAt: "desc" },
    take: MAX_VERSIONS + 10,
  });
  return versions.map((v) => ({
    id: v.id,
    step: v.step,
    note: v.note,
    createdAt: v.createdAt.toISOString(),
    words: countWords(v.content),
  }));
}

export async function getVersionContent(versionIdInput: string): Promise<string> {
  await requireAuth();
  const v = await prisma.chapterVersion.findUniqueOrThrow({ where: { id: id(versionIdInput) } });
  if (v.step === "AI_REVIEWED") throw new Error("Versi ini bukan prosa.");
  return v.content;
}

/** Pulihkan prosa dari sebuah versi. Prosa saat ini disimpan dulu sebagai versi "sebelum dipulihkan". */
export async function restoreVersion(chapterIdInput: string, versionIdInput: string): Promise<string> {
  await requireAuth();
  const chapterId = id(chapterIdInput);
  await assertEditable(chapterId);
  const v = await prisma.chapterVersion.findUniqueOrThrow({ where: { id: id(versionIdInput) } });
  if (v.chapterId !== chapterId || v.step === "AI_REVIEWED") throw new Error("Versi tidak cocok dengan chapter ini.");
  await snapshotCurrent(chapterId, v.content, "Sebelum dipulihkan");
  await prisma.chapter.update({ where: { id: chapterId }, data: { proseContent: v.content } });
  return v.content;
}

export async function setChapterStep(chapterIdInput: string, step: ChapterStepKey) {
  await requireAuth();
  const chapterId = id(chapterIdInput);
  await assertEditable(chapterId);
  if (!STEPS.includes(step) || step === "FINAL") throw new Error("Langkah tidak valid.");
  await prisma.chapter.update({ where: { id: chapterId }, data: { step } });
}

export async function saveReview(chapterIdInput: string, review: ReviewState, moveStep: boolean) {
  await requireAuth();
  const chapterId = id(chapterIdInput);
  await assertEditable(chapterId);
  const knownNames = (review.knownNames ?? []).filter((n) => typeof n === "string").slice(0, 50).map((n) => text(n, 80));
  const ledger = cleanLedger(review.ledger);
  const content = text(JSON.stringify({ notes: review.notes, extra: text(review.extra, 10_000), knownNames, ledger }));
  // Satu versi AI_REVIEWED terbaru per chapter sudah cukup: perbarui bila ada.
  const existing = await prisma.chapterVersion.findFirst({
    where: { chapterId, step: "AI_REVIEWED" },
    orderBy: { createdAt: "desc" },
  });
  await prisma.$transaction([
    existing && !moveStep
      ? prisma.chapterVersion.update({ where: { id: existing.id }, data: { content } })
      : prisma.chapterVersion.create({ data: { chapterId, step: "AI_REVIEWED", content } }),
    ...(moveStep ? [prisma.chapter.update({ where: { id: chapterId }, data: { step: "AI_REVIEWED" } })] : []),
  ]);
}

// ---------------- Final ----------------

export async function finalizeChapter(chapterIdInput: string, changes: StateChangeDTO) {
  await requireAuth();
  const chapterId = id(chapterIdInput);
  const chapter = await prisma.chapter.findUniqueOrThrow({ where: { id: chapterId } });
  if (chapter.step === "FINAL") return { memory: null, memoryError: null };
  if (!chapter.subArcId) throw new Error("Tempatkan chapter ini ke sebuah sub-arc dulu sebelum difinalkan.");
  const proseContent = chapter.proseContent;
  // Gerbang keras: novel terbit dalam bahasa Inggris.
  const language = languageProblem(chapter.title, htmlToParagraphs(proseContent));
  if (language) throw new Error(language);

  // Tahap tokoh hanya boleh naik dibanding tahapnya sebelum chapter ini.
  const before = await getStoryContext(chapterId);
  const stageBefore = new Map(before.characters.map((c) => [c.id, c.stage]));
  const stages = (changes.stages ?? []).filter((s) => {
    if (!STAGES.includes(s.stage as StageKey)) return false;
    const prev = stageBefore.get(s.characterId);
    return !prev || stageIndex(s.stage as StageKey) > stageIndex(prev);
  });
  const revealIds = (changes.revealIds ?? []).map(id);
  const notes = (changes.notes ?? []).map((n) => text(n, 2000).trim()).filter(Boolean);

  // Kunci step di dalam transaksi: klik ganda "Finalkan" hanya menghasilkan satu versi FINAL
  // dan satu panggilan memori.
  const claimed = await prisma.$transaction(async (tx) => {
    const lock = await tx.chapter.updateMany({ where: { id: chapterId, step: { not: "FINAL" } }, data: { step: "FINAL" } });
    if (lock.count === 0) return false;
    await tx.stateChange.deleteMany({ where: { chapterId } });
    await tx.stateChange.createMany({
      data: [
        ...stages.map((s) => ({ chapterId, kind: "STAGE" as const, characterId: id(s.characterId), stage: s.stage })),
        ...revealIds.map((revealId) => ({ chapterId, kind: "REVEAL" as const, revealId })),
        ...notes.map((note) => ({ chapterId, kind: "NOTE" as const, note })),
      ],
    });
    await tx.chapterVersion.create({ data: { chapterId, step: "FINAL", content: proseContent } });
    return true;
  }, { maxWait: 10_000, timeout: 20_000 });
  if (!claimed) return { memory: null, memoryError: null };
  // Memori dibuat setelah status tersimpan; bila AI gagal, chapter tetap final dan memori bisa dibuat ulang.
  const memory = await buildMemory(chapterId).catch((error) => {
    console.error("Gagal membuat memori chapter:", error);
    return null;
  });
  revalidatePath("/workspace");
  return { memory, memoryError: memory ? null : "Memori chapter gagal dibuat. Coba tombol Buat ulang memori." };
}

async function buildMemory(chapterId: string): Promise<MemoryDTO> {
  const chapter = await prisma.chapter.findUniqueOrThrow({ where: { id: chapterId }, include: { stateChanges: true } });
  const ctx = await getStoryContext(chapterId);
  const memory = await generateMemory(
    {
      prose: htmlToText(chapter.proseContent),
      previousFacts: ctx.continuity,
      authorNotes: chapter.stateChanges.filter((s) => s.kind === "NOTE" && s.note).map((s) => s.note!),
    },
    chapterId,
    ctx,
  );
  if (!memory.summary) throw new Error("AI tidak mengembalikan ringkasan.");
  await prisma.chapterMemory.upsert({
    where: { chapterId },
    update: { summary: memory.summary, facts: memory.facts },
    create: { chapterId, summary: memory.summary, facts: memory.facts },
  });
  return memory;
}

export async function regenerateMemory(chapterIdInput: string): Promise<MemoryDTO> {
  await requireAuth();
  const chapterId = id(chapterIdInput);
  const memory = await buildMemory(chapterId);
  revalidatePath(`/workspace/chapter/${chapterId}`);
  return memory;
}

export async function updateMemory(chapterIdInput: string, summaryInput: string, factsInput: string[]) {
  await requireAuth();
  const chapterId = id(chapterIdInput);
  const summary = text(summaryInput, 10_000).trim();
  if (!Array.isArray(factsInput) || factsInput.length > 60) throw new Error("Daftar fakta tidak valid.");
  const ch = await prisma.chapter.findUnique({ where: { id: chapterId }, select: { step: true } });
  if (ch?.step !== "FINAL") throw new Error("Memori hanya untuk chapter yang sudah final.");
  const facts = factsInput.map((f) => text(f, 1000).trim()).filter(Boolean);
  await prisma.chapterMemory.upsert({
    where: { chapterId },
    update: { summary, facts },
    create: { chapterId, summary, facts },
  });
}

export async function reopenChapter(chapterIdInput: string) {
  await requireAuth();
  const chapterId = id(chapterIdInput);
  await prisma.chapter.update({ where: { id: chapterId }, data: { step: "AUTHOR_REVIEW" } });
  revalidatePath("/workspace");
}

/** AI mengusulkan isi formulir Final dari teks chapter. Penulis tetap yang memfinalkan. */
export async function suggestFinalChanges(
  chapterIdInput: string,
  proseInput: string,
): Promise<{ suggestion?: FinalSuggestion; error?: string }> {
  await requireAuth();
  const chapterId = id(chapterIdInput);
  const prose = text(proseInput);
  if (!prose.trim()) return { error: "Chapter masih kosong." };
  try {
    return { suggestion: await detectFinalChanges(chapterId, prose) };
  } catch (error) {
    console.error("Isi Final otomatis gagal:", error);
    return { error: "AI gagal membaca chapter. Coba lagi." };
  }
}

/** Mengisi lore awal bila database masih kosong (tombol di /workspace). */
export async function seedInitialLore(): Promise<string> {
  await requireAuth();
  const { seedProject } = await import("@/lib/story/seed");
  const summary = await seedProject(prisma);
  revalidatePath("/workspace", "layout");
  revalidatePath("/lore");
  return summary;
}

/** Buku nama dari browser: hanya string pendek, sisanya dibuang. */
function cleanLedger(raw: unknown): ReviewLedger | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as Record<string, unknown>;
  const list = (v: unknown) =>
    Array.isArray(v) ? v.filter((n): n is string => typeof n === "string").slice(0, 50).map((n) => n.slice(0, 80)) : [];
  if (typeof r.pov !== "string") return undefined;
  const names = list(r.names);
  const labels: Record<string, string | null> = {};
  const rawLabels = r.labels && typeof r.labels === "object" ? (r.labels as Record<string, unknown>) : {};
  for (const n of names) labels[n] = typeof rawLabels[n] === "string" ? (rawLabels[n] as string).slice(0, 120) : null;
  return { pov: r.pov.slice(0, 80), names, known: list(r.known), labels };
}
