// src/lib/story/queries.ts
// Pembaca data untuk halaman (server saja).
import { prisma } from "@/lib/db";
import { getStoryContext, toAbilities } from "./context";
import { STAGES, type StageKey } from "./stages";
import { countWords } from "@/lib/text";
import {
  REVIEW_CATEGORIES,
  type BeatInputKey,
  type ChapterDTO,
  type ChapterStepKey,
  type FinalOptions,
  type LoreBoardData,
  type ReviewLedger,
  type ReviewNote,
  type ReviewState,
  type SubArcOption,
} from "./types";

export async function getDefaultProject() {
  return prisma.project.findFirst({ orderBy: { createdAt: "asc" } });
}

/** Peta cerita: arc -> sub-arc -> chapter, plus chapter yang belum ditempatkan. */
export async function getStoryTree() {
  const project = await getDefaultProject();
  if (!project) return null;
  const [arcs, unassigned] = await Promise.all([
    prisma.arc.findMany({
      where: { projectId: project.id },
      orderBy: { order: "asc" },
      include: {
        subArcs: {
          orderBy: { order: "asc" },
          include: {
            chapters: {
              orderBy: [{ order: "asc" }, { createdAt: "asc" }],
              select: { id: true, title: true, step: true, updatedAt: true, proseContent: true, memory: { select: { chapterId: true } } },
            },
          },
        },
      },
    }),
    prisma.chapter.findMany({
      where: { OR: [{ projectId: project.id }, { projectId: null }], subArcId: null },
      orderBy: { updatedAt: "desc" },
      select: { id: true, title: true, step: true, updatedAt: true },
    }),
  ]);
  // Prosa hanya dipakai untuk menghitung kata di server; yang dikirim ke halaman cuma angkanya.
  const shaped = arcs.map((arc) => ({
    ...arc,
    subArcs: arc.subArcs.map((sa) => ({
      ...sa,
      chapters: sa.chapters.map(({ proseContent, memory, ...c }) => ({
        ...c,
        words: countWords(proseContent),
        needsMemory: c.step === "FINAL" && !memory,
      })),
    })),
  }));
  return { project, arcs: shaped, unassigned };
}

export async function getSubArcOptions(projectId: string): Promise<SubArcOption[]> {
  const arcs = await prisma.arc.findMany({
    where: { projectId },
    orderBy: { order: "asc" },
    include: { subArcs: { orderBy: { order: "asc" } } },
  });
  return arcs.flatMap((a) => a.subArcs.map((s) => ({ id: s.id, label: `${a.order}.${s.order} ${s.title}` })));
}

function parseReview(content: string | undefined): ReviewState | null {
  if (!content) return null;
  try {
    const raw = JSON.parse(content) as { notes?: unknown; extra?: unknown; knownNames?: unknown; ledger?: ReviewLedger };
    const notes: ReviewNote[] = Array.isArray(raw.notes)
      ? raw.notes.flatMap((n): ReviewNote[] => {
          if (!n || typeof n !== "object") return [];
          const o = n as Record<string, unknown>;
          if (typeof o.issue !== "string") return [];
          return [
            {
              paragraph: typeof o.paragraph === "number" ? o.paragraph : null,
              category: REVIEW_CATEGORIES.includes(o.category as never) ? (o.category as ReviewNote["category"]) : "PROSE",
              severity: o.severity === "high" || o.severity === "low" ? o.severity : "medium",
              issue: o.issue,
              suggestion: typeof o.suggestion === "string" ? o.suggestion : "",
              selected: o.selected !== false,
              quote: typeof o.quote === "string" ? o.quote : undefined,
              applied: o.applied === true ? true : undefined,
              name: typeof o.name === "string" ? o.name : undefined,
            },
          ];
        })
      : [];
    const knownNames = Array.isArray(raw.knownNames) ? raw.knownNames.filter((n: unknown): n is string => typeof n === "string") : [];
    const ledger = raw.ledger && typeof raw.ledger.pov === "string" && Array.isArray(raw.ledger.names) ? raw.ledger : undefined;
    return { notes, extra: typeof raw.extra === "string" ? raw.extra : "", knownNames, ledger };
  } catch {
    return null;
  }
}

export async function getChapterPageData(id: string) {
  const chapter = await prisma.chapter.findUnique({
    where: { id },
    include: {
      subArc: { include: { arc: true } },
      beats: { orderBy: { order: "asc" } },
      stateChanges: true,
      memory: true,
    },
  });
  if (!chapter) return null;

  const latest = async (step: ChapterStepKey) =>
    prisma.chapterVersion.findFirst({ where: { chapterId: id, step }, orderBy: { createdAt: "desc" } });
  const [forged, reviewed, ctx] = await Promise.all([latest("FORGED"), latest("AI_REVIEWED"), getStoryContext(id)]);

  const dto: ChapterDTO = {
    id: chapter.id,
    title: chapter.title,
    step: chapter.step,
    prose: chapter.proseContent,
    legacyDraft: chapter.draftContent,
    arc: chapter.subArc ? { order: chapter.subArc.arc.order, title: chapter.subArc.arc.title } : null,
    subArc: chapter.subArc
      ? { order: chapter.subArc.order, title: chapter.subArc.title, goal: chapter.subArc.goal }
      : null,
    beats: chapter.beats.map((b) => ({ input: b.input as BeatInputKey, content: b.content, forged: b.forged })),
    forgedSnapshot: forged?.content ?? null,
    review: parseReview(reviewed?.content),
    stateChanges: {
      stages: chapter.stateChanges
        .filter((s) => s.kind === "STAGE" && s.characterId && s.stage)
        .map((s) => ({ characterId: s.characterId!, stage: s.stage as StageKey })),
      revealIds: chapter.stateChanges.filter((s) => s.kind === "REVEAL" && s.revealId).map((s) => s.revealId!),
      notes: chapter.stateChanges.filter((s) => s.kind === "NOTE" && s.note).map((s) => s.note!),
    },
    memory: chapter.memory
      ? {
          summary: chapter.memory.summary,
          facts: Array.isArray(chapter.memory.facts)
            ? (chapter.memory.facts as unknown[]).filter((f): f is string => typeof f === "string")
            : [],
        }
      : null,
  };

  // Untuk formulir Final: tahap tokoh & rahasia SEBELUM chapter ini
  // (perubahan milik chapter ini sendiri ada di dto.stateChanges dan dipakai sebagai isian awal).
  const finalOptions: FinalOptions = {
    characters: ctx.characters
      .filter((c): c is typeof c & { id: string } => Boolean(c.id))
      .map((c) => ({ id: c.id, name: c.name, stage: STAGES.includes(c.stage) ? c.stage : "SEEKER" })),
    lockedReveals: ctx.lockedRevealItems ?? [],
    knownReveals: ctx.knownReveals,
  };

  const subArcOptions = chapter.projectId ? await getSubArcOptions(chapter.projectId) : [];
  return { chapter: dto, finalOptions, subArcOptions, memoryGaps: chapter.step === "FINAL" ? [] : ctx.memoryGaps ?? [] };
}

/** Semua data untuk halaman /lore. */
export async function getLoreBoardData(): Promise<LoreBoardData | null> {
  const project = await prisma.project.findFirst({
    orderBy: { createdAt: "asc" },
    include: {
      loreSections: { orderBy: { order: "asc" } },
      characters: {
        orderBy: { order: "asc" },
        include: { _count: { select: { stateChanges: true } } },
      },
      reveals: {
        orderBy: { order: "asc" },
        include: { stateChanges: { select: { chapter: { select: { title: true } } } } },
      },
      arcs: {
        orderBy: { order: "asc" },
        include: {
          subArcs: { orderBy: { order: "asc" }, include: { _count: { select: { chapters: true } } } },
        },
      },
    },
  });
  if (!project) return null;
  return {
    projectTitle: project.title,
    sections: project.loreSections.map(({ id, title, content }) => ({ id, title, content })),
    characters: project.characters.map((c) => ({
      id: c.id,
      name: c.name,
      profile: c.profile,
      resonance: c.resonance,
      startStage: c.startStage as StageKey,
      abilities: toAbilities(c.abilities),
      stageChanges: c._count.stateChanges,
    })),
    reveals: project.reveals.map((r) => ({
      id: r.id,
      order: r.order,
      text: r.text,
      revealedIn: [...new Set(r.stateChanges.map((sc) => sc.chapter.title))],
    })),
    arcs: project.arcs.map((a) => ({
      id: a.id,
      order: a.order,
      title: a.title,
      summary: a.summary,
      outline: a.outline ?? "",
      status: a.status,
      subArcs: a.subArcs.map((s) => ({
        id: s.id,
        order: s.order,
        title: s.title,
        goal: s.goal,
        status: s.status,
        chapters: s._count.chapters,
      })),
    })),
  };
}
