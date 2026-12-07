// src/lib/story/stages.ts
// Daftar tahap kekuatan. Nilainya sama dengan enum Stage di prisma/schema.prisma.

export const STAGES = ["SEEKER", "SHALLOW", "DEEP", "ABYSSAL", "ETERNAL"] as const;
export type StageKey = (typeof STAGES)[number];

export const STAGE_LABEL: Record<StageKey, string> = {
  SEEKER: "Seeker",
  SHALLOW: "Shallow",
  DEEP: "Deep",
  ABYSSAL: "Abyssal",
  ETERNAL: "Eternal",
};

export function stageIndex(stage: StageKey): number {
  return STAGES.indexOf(stage);
}
