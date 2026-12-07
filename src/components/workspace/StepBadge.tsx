import type { ChapterStepKey } from "@/lib/story/types";

export const STEP_LABEL: Record<ChapterStepKey, string> = {
  PLAN: "Rencana",
  DRAFT: "Draf",
  FORGED: "Sudah forge",
  AI_REVIEWED: "Direview AI",
  AI_REVISED: "Direvisi AI",
  AUTHOR_REVIEW: "Review kamu",
  FINAL: "Final",
};

export function StepBadge({ step }: { step: ChapterStepKey }) {
  const color =
    step === "FINAL"
      ? "bg-emerald-900/60 text-emerald-300"
      : step === "PLAN" || step === "DRAFT"
        ? "bg-zinc-800 text-zinc-400"
        : "bg-sky-900/50 text-sky-300";
  return <span className={`ml-2 rounded px-1.5 py-0.5 text-[10px] font-medium ${color}`}>{STEP_LABEL[step]}</span>;
}
