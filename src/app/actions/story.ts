// src/app/actions/story.ts
"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireAuth } from "@/lib/auth/server";
import { STAGES, type StageKey } from "@/lib/story/stages";
import type { BeatDTO, ChapterStepKey, ReviewState, StateChangeDTO } from "@/lib/story/types";

const MAX_TEXT = 200_000;
const STEPS: ChapterStepKey[] = ["PLAN", "DRAFT", "FORGED", "AI_REVIEWED", "AI_REVISED", "AUTHOR_REVIEW", "FINAL"];
const INPUTS = ["DETAIL", "OUTLINE", "AI_SUGGESTED"] as const;

function text(value: unknown, max = MAX_TEXT): string {
  if (typeof value !== "string") throw new Error("Input tidak valid.");
  if (value.length > max) throw new Error("Teks terlalu panjang.");
  return value;
}

function id(value: unknown): string {
  return text(value, 100);
}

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
  const subArc = await prisma.subArc.findUniqueOrThrow({ where: { id: subArcId }, include: { arc: true } });
  const last = await prisma.chapter.findFirst({ where: { subArcId }, orderBy: { order: "desc" }, select: { order: true } });
  await prisma.chapter.update({
    where: { id: chapterId },
    data: { subArcId, projectId: subArc.arc.projectId, order: (last?.order ?? 0) + 1 },
  });
  revalidatePath("/workspace");
  revalidatePath(`/workspace/chapter/${chapterId}`);
}

export async function renameChapter(chapterIdInput: string, titleInput: string) {
  await requireAuth();
  const title = text(titleInput, 200).trim() || "Untitled Chapter";
  await prisma.chapter.update({ where: { id: id(chapterIdInput) }, data: { title } });
  revalidatePath("/workspace");
}

export async function deleteChapter(chapterIdInput: string) {
  await requireAuth();
  await prisma.chapter.delete({ where: { id: id(chapterIdInput) } });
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
  const content = text(JSON.stringify({ notes: review.notes, extra: text(review.extra, 10_000) }));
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
  if (chapter.step === "FINAL") return;
  if (!chapter.subArcId) throw new Error("Tempatkan chapter ini ke sebuah sub-arc dulu sebelum difinalkan.");

  const stages = (changes.stages ?? []).filter((s) => STAGES.includes(s.stage as StageKey));
  const revealIds = (changes.revealIds ?? []).map(id);
  const notes = (changes.notes ?? []).map((n) => text(n, 2000).trim()).filter(Boolean);

  await prisma.$transaction([
    prisma.stateChange.deleteMany({ where: { chapterId } }),
    prisma.stateChange.createMany({
      data: [
        ...stages.map((s) => ({ chapterId, kind: "STAGE" as const, characterId: id(s.characterId), stage: s.stage })),
        ...revealIds.map((revealId) => ({ chapterId, kind: "REVEAL" as const, revealId })),
        ...notes.map((note) => ({ chapterId, kind: "NOTE" as const, note })),
      ],
    }),
    prisma.chapterVersion.create({ data: { chapterId, step: "FINAL", content: chapter.proseContent } }),
    prisma.chapter.update({ where: { id: chapterId }, data: { step: "FINAL" } }),
  ]);
  revalidatePath("/workspace");
}

export async function reopenChapter(chapterIdInput: string) {
  await requireAuth();
  const chapterId = id(chapterIdInput);
  await prisma.chapter.update({ where: { id: chapterId }, data: { step: "AUTHOR_REVIEW" } });
  revalidatePath("/workspace");
}
