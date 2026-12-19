// src/lib/ai/lore.ts
// Merangkai teks lore untuk AI dari posisi cerita (StoryContext).
// Fungsi murni tanpa database; datanya disiapkan oleh src/lib/story/context.ts.
import { STAGES, STAGE_LABEL, stageIndex, type StageKey } from "@/lib/story/stages";

export type LoreMode = "prose" | "qc" | "revision";

export type StoryContext = {
  projectTitle: string;
  arc: { order: number; title: string; summary: string; outline: string | null };
  subArc: { order: number; title: string; goal: string } | null;
  upcomingSubArcs: string[];
  upcomingArcs: string[];
  sections: { title: string; content: string }[];
  characters: {
    /** Kosong bila konteks berasal dari data seed. */
    id?: string;
    name: string;
    profile: string;
    resonance: string;
    stage: StageKey;
    abilities: Partial<Record<StageKey, string>>;
  }[];
  knownReveals: string[];
  lockedReveals: string[];
  /** Rahasia terkunci beserta id-nya (untuk formulir Final). Kosong bila dari data seed. */
  lockedRevealItems?: { id: string; order: number; text: string }[];
  /** Ringkasan chapter final sebelumnya (paling lama dulu). */
  storySoFar: { title: string; summary: string }[];
  /** Fakta kontinuitas dari memori terakhir + fakta jangka panjang beberapa memori sebelumnya. */
  continuity: string[];
  /** Judul chapter final terbaru yang belum punya memori (untuk peringatan di UI). */
  memoryGaps?: string[];
};

function characterBlock(c: StoryContext["characters"][number]): string {
  const idx = stageIndex(c.stage);
  const unlocked = STAGES.slice(0, idx + 1)
    .filter((s) => c.abilities[s])
    .map((s) => `  - [${STAGE_LABEL[s]}] ${c.abilities[s]}`);
  const locked = STAGES.slice(idx + 1).filter((s) => c.abilities[s]);
  return [
    `--- ${c.name} (current stage: ${STAGE_LABEL[c.stage]}) ---`,
    c.profile,
    `- Resonance: ${c.resonance}`,
    `- Abilities AVAILABLE NOW (cumulative up to ${STAGE_LABEL[c.stage]}):`,
    ...unlocked,
    locked.length
      ? `- NOT AVAILABLE YET (stages ${locked.map((s) => STAGE_LABEL[s]).join(", ")}): anything beyond the list above.`
      : "",
  ]
    .filter(Boolean)
    .join("\n");
}

/**
 * - prose: tanpa daftar rahasia terkunci (supaya tidak bocor ke teks).
 * - qc / revision: ikut daftar rahasia terkunci agar bisa menandai kebocoran.
 */
export function renderLoreContext(ctx: StoryContext, mode: LoreMode): string {
  const position = [
    `- Arc ${ctx.arc.order}: ${ctx.arc.title} — ${ctx.arc.summary}`,
    ctx.subArc ? `- Sub-arc ${ctx.arc.order}.${ctx.subArc.order}: ${ctx.subArc.title} — ${ctx.subArc.goal}` : "",
    ctx.upcomingSubArcs.length
      ? `- Later sub-arcs in this arc (do NOT pull their events forward): ${ctx.upcomingSubArcs.join(" -> ")}`
      : "",
    ctx.upcomingArcs.length ? `- Upcoming arcs (do NOT pull their events forward): ${ctx.upcomingArcs.join(" -> ")}` : "",
  ].filter(Boolean);

  const parts = [
    `=== CURRENT STORY POSITION ===\n${position.join("\n")}`,
    ctx.arc.outline ? `=== CURRENT ARC OUTLINE (author's plan) ===\n${ctx.arc.outline}` : "",
    ctx.storySoFar.length
      ? `=== STORY SO FAR (finalized chapters) ===\n${ctx.storySoFar.map((c) => `- ${c.title}: ${c.summary}`).join("\n")}`
      : "",
    ctx.continuity.length
      ? `=== CONTINUITY FACTS (state at the end of the previous chapter) ===\n${ctx.continuity.map((f) => `- ${f}`).join("\n")}`
      : "",
    ...ctx.sections.map((s) => `=== ${s.title} ===\n${s.content}`),
    `=== MAIN CHARACTERS ===\n${ctx.characters.map(characterBlock).join("\n\n")}`,
    `=== INFORMATION ALREADY REVEALED (may be stated or referenced) ===\n${
      ctx.knownReveals.map((r) => `- ${r}`).join("\n") || "- (nothing yet)"
    }`,
  ];

  if (ctx.lockedReveals.length) {
    parts.push(
      mode === "prose"
        ? "=== MYSTERY RULE ===\nThere are deeper truths about the nature of this world that the reader must NOT learn yet. Never explain what the world, the Fragments, the Church or The Dreamer really are. Only describe what the characters physically experience."
        : `=== LOCKED SECRETS (author-only; flag ANY statement or heavy hint of these as a spoiler) ===\n${ctx.lockedReveals
            .map((r) => `- ${r}`)
            .join("\n")}`,
    );
  }

  return parts.filter(Boolean).join("\n\n");
}
