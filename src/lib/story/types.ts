// src/lib/story/types.ts
// Bentuk data yang dikirim dari server ke halaman chapter (aman untuk client).
import type { StageKey } from "./stages";

export type BeatInputKey = "DETAIL" | "OUTLINE" | "AI_SUGGESTED";
export type ChapterStepKey = "PLAN" | "DRAFT" | "FORGED" | "AI_REVIEWED" | "AI_REVISED" | "AUTHOR_REVIEW" | "FINAL";

export type BeatDTO = { input: BeatInputKey; content: string; forged: string };

export type ReviewCategory =
  | "LORE"
  | "STAGE_LIMIT"
  | "OOC"
  | "SPOILER"
  | "CONTINUITY"
  | "POV_LEAK"
  | "LANGUAGE"
  | "PACING"
  | "PROSE";
export type ReviewSeverity = "high" | "medium" | "low";

export type ReviewNote = {
  paragraph: number | null;
  category: ReviewCategory;
  severity: ReviewSeverity;
  issue: string;
  suggestion: string;
  selected: boolean;
  /** Kutipan awal paragraf yang dimaksud, diambil saat review dibuat. */
  quote?: string;
  /** Sudah diterapkan Revisi AI: tidak dikirim lagi kecuali penulis mencentangnya ulang. */
  applied?: boolean;
  /** Catatan bocor nama: nama tokoh yang dimaksud (untuk tombol "Sudah dikenal"). */
  name?: string;
};

export type ReviewState = {
  notes: ReviewNote[];
  extra: string;
  /** Nama yang menurut penulis sudah dikenal tokoh POV di chapter ini (tidak ditandai bocor lagi). */
  knownNames?: string[];
  /** Buku nama POV saat Review (untuk memeriksa ulang bocor nama setelah revisi). */
  ledger?: ReviewLedger;
};

export type ReviewLedger = {
  pov: string;
  names: string[];
  /** Dikenal sebelum chapter ini dimulai. */
  known: string[];
  labels: Record<string, string | null>;
};

export type StateChangeDTO = {
  stages: { characterId: string; stage: StageKey }[];
  revealIds: string[];
  notes: string[];
};

export type ChapterDTO = {
  id: string;
  title: string;
  step: ChapterStepKey;
  prose: string;
  legacyDraft: string;
  arc: { order: number; title: string } | null;
  subArc: { order: number; title: string; goal: string } | null;
  beats: BeatDTO[];
  /** Isi chapter saat terakhir selesai forge (pembanding di Review Kamu). */
  forgedSnapshot: string | null;
  review: ReviewState | null;
  stateChanges: StateChangeDTO;
  memory: { summary: string; facts: string[] } | null;
};

/** Isian formulir Final yang diusulkan AI, beserta alasannya untuk dicek penulis. */
export type FinalSuggestion = { changes: StateChangeDTO; reasons: string[] };

export type FinalOptions = {
  characters: { id: string; name: string; stage: StageKey }[];
  lockedReveals: { id: string; order: number; text: string }[];
  knownReveals: string[];
};

export type SubArcOption = { id: string; label: string };

export const REVIEW_CATEGORIES: ReviewCategory[] = [
  "LORE",
  "STAGE_LIMIT",
  "OOC",
  "SPOILER",
  "CONTINUITY",
  "POV_LEAK",
  "LANGUAGE",
  "PACING",
  "PROSE",
];
/** Kategori yang boleh direvisi otomatis oleh Autopilot. PACING/PROSE (gaya) diserahkan ke penulis. */
export const AUTO_REVISE_CATEGORIES: ReviewCategory[] = ["LORE", "STAGE_LIMIT", "OOC", "SPOILER", "CONTINUITY", "POV_LEAK", "LANGUAGE"];

export type SuggestionOption = {
  title: string;
  /** Judul chapter berbahasa Inggris (novelnya berbahasa Inggris); title = judul usulan untuk penulis. */
  chapterTitle?: string;
  pitch: string;
  beats: string[];
};

export type MemoryDTO = { summary: string; facts: string[] };

// ---------------- Halaman Lore ----------------

export type PlanStatusKey = "PLANNED" | "IN_PROGRESS" | "DONE";
export const PLAN_STATUSES: PlanStatusKey[] = ["PLANNED", "IN_PROGRESS", "DONE"];
export const PLAN_STATUS_LABEL: Record<PlanStatusKey, string> = {
  PLANNED: "Rencana",
  IN_PROGRESS: "Sedang ditulis",
  DONE: "Selesai",
};

/** Usulan sub-arc dari Arc Planner. */
export type PlannedSubArc = { title: string; goal: string };

export type LoreSectionDTO = { id: string; title: string; content: string };
export type CharacterDTO = {
  id: string;
  name: string;
  profile: string;
  resonance: string;
  startStage: StageKey;
  abilities: Partial<Record<StageKey, string>>;
  /** Jumlah perubahan tahap tercatat di chapter final. */
  stageChanges: number;
};
export type RevealDTO = { id: string; order: number; text: string; revealedIn: string[] };
export type SubArcDTO = { id: string; order: number; title: string; goal: string; status: PlanStatusKey; chapters: number };
export type ArcDTO = {
  id: string;
  order: number;
  title: string;
  summary: string;
  outline: string;
  status: PlanStatusKey;
  subArcs: SubArcDTO[];
};
export type LoreBoardData = {
  projectTitle: string;
  sections: LoreSectionDTO[];
  characters: CharacterDTO[];
  reveals: RevealDTO[];
  arcs: ArcDTO[];
};
