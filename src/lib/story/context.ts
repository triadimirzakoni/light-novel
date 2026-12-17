// src/lib/story/context.ts
// Menghitung posisi cerita dari database: arc/sub-arc yang sedang ditulis,
// tahap tiap tokoh, rahasia yang sudah terbuka, dan memori chapter sebelumnya.
// Semua status dihitung dari chapter yang sudah FINAL dan berada SEBELUM chapter ini.
import { prisma } from "@/lib/db";
import { renderLoreContext, type LoreMode, type StoryContext } from "@/lib/ai/lore";
import { NOVEL_SEED } from "./seed-data";
import { STAGES, type StageKey } from "./stages";
import { htmlToText } from "@/lib/text";

const MAX_STORY_SO_FAR = 15;

type PosKey = [number, number, number, number];

function compareKeys(a: PosKey, b: PosKey): number {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i];
  return 0;
}

function toStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];
}

export function toAbilities(value: unknown): Partial<Record<StageKey, string>> {
  const out: Partial<Record<StageKey, string>> = {};
  if (value && typeof value === "object") {
    for (const s of STAGES) {
      const v = (value as Record<string, unknown>)[s];
      if (typeof v === "string" && v.trim()) out[s] = v;
    }
  }
  return out;
}

/** Konteks dari data seed, dipakai bila database belum di-seed atau tidak bisa dihubungi. */
export function seedStoryContext(): StoryContext {
  const s = NOVEL_SEED;
  const arc = s.arcs[0];
  return {
    projectTitle: s.title,
    arc: { order: 1, title: arc.title, summary: arc.summary, outline: arc.outline ?? null },
    subArc: null,
    upcomingSubArcs: [],
    upcomingArcs: s.arcs.slice(1).map((a) => a.title),
    sections: s.loreSections.map(({ title, content }) => ({ title, content })),
    characters: s.characters.map((c) => ({
      name: c.name,
      profile: c.profile,
      resonance: c.resonance,
      stage: c.startStage,
      abilities: toAbilities(c.abilities),
    })),
    knownReveals: [],
    lockedReveals: s.reveals,
    storySoFar: [],
    continuity: [],
  };
}

export async function getStoryContext(chapterId?: string): Promise<StoryContext> {
  const chapter = chapterId
    ? await prisma.chapter.findUnique({
        where: { id: chapterId },
        select: {
          projectId: true,
          subArcId: true,
          order: true,
          createdAt: true,
          subArc: { select: { arcId: true, order: true, arc: { select: { order: true } } } },
        },
      })
    : null;

  const project = await prisma.project.findFirst({
    where: chapter?.projectId ? { id: chapter.projectId } : undefined,
    orderBy: { createdAt: "asc" },
    include: {
      loreSections: { orderBy: { order: "asc" } },
      characters: { orderBy: { order: "asc" } },
      reveals: { orderBy: { order: "asc" } },
      arcs: { orderBy: { order: "asc" }, include: { subArcs: { orderBy: { order: "asc" } } } },
    },
  });
  if (!project || project.arcs.length === 0) return seedStoryContext();

  const chapters = await prisma.chapter.findMany({
    where: {
      projectId: project.id,
      subArcId: { not: null },
      step: "FINAL",
      ...(chapterId ? { id: { not: chapterId } } : {}),
    },
    select: {
      title: true,
      order: true,
      createdAt: true,
      subArc: { select: { order: true, arc: { select: { order: true } } } },
      memory: { select: { summary: true, facts: true } },
      stateChanges: { select: { kind: true, characterId: true, stage: true, revealId: true, note: true } },
    },
  });
  const keyOf = (c: { order: number; createdAt: Date; subArc: { order: number; arc: { order: number } } | null }) =>
    c.subArc ? ([c.subArc.arc.order, c.subArc.order, c.order, c.createdAt.getTime()] as PosKey) : null;

  // Posisi saat ini: dari sub-arc chapter ini, atau arc pertama yang belum selesai.
  const currentArc =
    (chapter?.subArc && project.arcs.find((a) => a.id === chapter.subArc!.arcId)) ||
    project.arcs.find((a) => a.status !== "DONE") ||
    project.arcs[project.arcs.length - 1];
  const currentSubArc = chapter?.subArc ? currentArc.subArcs.find((s) => s.id === chapter.subArcId) ?? null : null;
  const currentKey = chapter ? keyOf(chapter) : null;

  const priorFinals = chapters
    .map((c) => ({ c, key: keyOf(c)! }))
    .filter(({ key }) => !currentKey || compareKeys(key, currentKey) < 0)
    .sort((a, b) => compareKeys(a.key, b.key))
    .map(({ c }) => c);

  // Terapkan perubahan status dari chapter final secara berurutan.
  const stageById = new Map(project.characters.map((ch) => [ch.id, ch.startStage as StageKey]));
  const knownRevealIds = new Set<string>();
  for (const c of priorFinals) {
    for (const sc of c.stateChanges) {
      if (sc.kind === "STAGE" && sc.characterId && sc.stage) stageById.set(sc.characterId, sc.stage as StageKey);
      if (sc.kind === "REVEAL" && sc.revealId) knownRevealIds.add(sc.revealId);
    }
  }

  const withMemory = priorFinals.filter((c) => c.memory);
  const lastFinal = priorFinals.at(-1);
  // Fakta kontinuitas = memori AI chapter final terakhir + catatan penulis di chapter itu.
  const continuity = [
    ...toStringArray(lastFinal?.memory?.facts),
    ...(lastFinal?.stateChanges.filter((sc) => sc.kind === "NOTE" && sc.note).map((sc) => sc.note!) ?? []),
  ];

  return {
    projectTitle: project.title,
    arc: {
      order: currentArc.order,
      title: currentArc.title,
      summary: currentArc.summary,
      outline: currentArc.outline,
    },
    subArc: currentSubArc ? { order: currentSubArc.order, title: currentSubArc.title, goal: currentSubArc.goal } : null,
    upcomingSubArcs: currentSubArc
      ? currentArc.subArcs.filter((s) => s.order > currentSubArc.order).map((s) => s.title)
      : [],
    upcomingArcs: project.arcs.filter((a) => a.order > currentArc.order).map((a) => a.title),
    sections: project.loreSections.map(({ title, content }) => ({ title, content })),
    characters: project.characters.map((ch) => ({
      id: ch.id,
      name: ch.name,
      profile: ch.profile,
      resonance: ch.resonance,
      stage: stageById.get(ch.id) ?? "SEEKER",
      abilities: toAbilities(ch.abilities),
    })),
    knownReveals: project.reveals.filter((r) => knownRevealIds.has(r.id)).map((r) => r.text),
    lockedReveals: project.reveals.filter((r) => !knownRevealIds.has(r.id)).map((r) => r.text),
    lockedRevealItems: project.reveals
      .filter((r) => !knownRevealIds.has(r.id))
      .map(({ id, order, text }) => ({ id, order, text })),
    storySoFar: withMemory.slice(-MAX_STORY_SO_FAR).map((c) => ({ title: c.title, summary: c.memory!.summary })),
    continuity: [...new Set(continuity)],
  };
}

/** Teks lore siap pakai untuk AI. Bila database bermasalah, memakai data seed. */
export async function buildLoreContext(mode: LoreMode, chapterId?: string): Promise<string> {
  let ctx: StoryContext;
  try {
    ctx = await getStoryContext(chapterId);
  } catch (error) {
    console.error("Gagal membaca lore dari database, memakai data seed:", error);
    ctx = seedStoryContext();
  }
  return renderLoreContext(ctx, mode);
}

/**
 * Akhir prosa chapter sebelumnya (berdasarkan posisi di sub-arc), untuk menyambung
 * adegan pertama chapter ini dengan mulus. Kosong bila tidak ada.
 */
export async function getPreviousChapterTail(chapterId: string, maxChars = 3000): Promise<string> {
  const chapter = await prisma.chapter.findUnique({
    where: { id: chapterId },
    include: { subArc: { include: { arc: true } } },
  });
  if (!chapter?.subArc || !chapter.projectId) return "";
  const chapters = await prisma.chapter.findMany({
    where: { projectId: chapter.projectId, subArcId: { not: null }, id: { not: chapterId } },
    select: { proseContent: true, order: true, createdAt: true, subArc: { select: { order: true, arc: { select: { order: true } } } } },
  });
  const key = (c: { order: number; createdAt: Date; subArc: { order: number; arc: { order: number } } | null }) =>
    [c.subArc!.arc.order, c.subArc!.order, c.order, c.createdAt.getTime()] as PosKey;
  const current = key(chapter);
  const previous = chapters
    .filter((c) => c.proseContent.trim() && compareKeys(key(c), current) < 0)
    .sort((a, b) => compareKeys(key(a), key(b)))
    .at(-1);
  if (!previous) return "";
  return htmlToText(previous.proseContent).slice(-maxChars);
}

/**
 * Konteks untuk Arc Planner: lore lengkap (termasuk rahasia terkunci, hanya untuk penulis),
 * arc yang direncanakan, arc-arc sebelumnya beserta sub-arcnya, dan sub-arc yang sudah ada.
 */
export async function buildArcPlanContext(arcId: string): Promise<string> {
  const arc = await prisma.arc.findUniqueOrThrow({
    where: { id: arcId },
    include: { subArcs: { orderBy: { order: "asc" } } },
  });
  const arcs = await prisma.arc.findMany({
    where: { projectId: arc.projectId },
    orderBy: { order: "asc" },
    include: { subArcs: { orderBy: { order: "asc" } } },
  });
  const base = await getStoryContext();
  const ctx: StoryContext = {
    ...base,
    arc: { order: arc.order, title: arc.title, summary: arc.summary, outline: arc.outline },
    subArc: null,
    upcomingSubArcs: [],
    upcomingArcs: arcs.filter((a) => a.order > arc.order).map((a) => `${a.title} (${a.summary})`),
  };
  const earlier = arcs
    .filter((a) => a.order < arc.order)
    .map((a) =>
      [`- Arc ${a.order}: ${a.title} — ${a.summary}`, ...a.subArcs.map((s) => `  - ${a.order}.${s.order} ${s.title}: ${s.goal}`)].join(
        "\n",
      ),
    );
  const existing = arc.subArcs.map((s) => `- ${arc.order}.${s.order} ${s.title}: ${s.goal}`);
  return [
    renderLoreContext(ctx, "qc"),
    earlier.length ? `=== EARLIER ARCS AND THEIR SUB-ARCS ===\n${earlier.join("\n")}` : "",
    `=== SUB-ARCS ALREADY IN THE ARC BEING PLANNED ===\n${existing.join("\n") || "- (none yet)"}`,
  ]
    .filter(Boolean)
    .join("\n\n");
}

/**
 * Teks lengkap beberapa chapter tepat sebelum chapter ini (urut posisi, yang terlama dulu),
 * apa pun statusnya. Dipakai AI usulan supaya tahu persis apa yang sudah terjadi.
 */
export async function getPreviousChapters(
  chapterId: string,
  count = 3,
  maxCharsEach = 15_000,
): Promise<{ title: string; text: string }[]> {
  const chapter = await prisma.chapter.findUnique({
    where: { id: chapterId },
    include: { subArc: { include: { arc: true } } },
  });
  if (!chapter?.subArc || !chapter.projectId) return [];
  const chapters = await prisma.chapter.findMany({
    where: { projectId: chapter.projectId, subArcId: { not: null }, id: { not: chapterId } },
    select: {
      title: true,
      proseContent: true,
      order: true,
      createdAt: true,
      subArc: { select: { order: true, arc: { select: { order: true } } } },
    },
  });
  const key = (c: { order: number; createdAt: Date; subArc: { order: number; arc: { order: number } } | null }) =>
    [c.subArc!.arc.order, c.subArc!.order, c.order, c.createdAt.getTime()] as PosKey;
  const current = key(chapter);
  return chapters
    .filter((c) => c.proseContent.trim() && compareKeys(key(c), current) < 0)
    .sort((a, b) => compareKeys(key(a), key(b)))
    .slice(-count)
    .map((c) => {
      const text = htmlToText(c.proseContent);
      // Bila terlalu panjang, simpan awal dan (terutama) akhir chapter.
      const clipped =
        text.length > maxCharsEach
          ? `${text.slice(0, Math.floor(maxCharsEach * 0.3))}\n[...]\n${text.slice(-Math.floor(maxCharsEach * 0.7))}`
          : text;
      return { title: c.title, text: clipped };
    });
}
