// src/lib/ai/fake.ts
// AI tiruan untuk menguji tampilan tanpa memakai kuota Gemini.
// Hanya aktif bila AI_FAKE=1 DAN bukan production, jadi tidak pernah jalan di Vercel.
import type { MemoryDTO, PlannedSubArc, ReviewNote, SuggestionOption } from "@/lib/story/types";

export function isFakeAI(): boolean {
  return process.env.AI_FAKE === "1" && process.env.NODE_ENV !== "production";
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function* chunked(text: string) {
  for (const part of text.match(/[\s\S]{1,40}/g) ?? []) {
    await sleep(15);
    yield part;
  }
}

export async function* fakeProse(draft: string) {
  const firstLine = draft.trim().split("\n")[0]?.slice(0, 80) || "the beat";
  yield* chunked(
    `Fog pressed against the rusted iron carriages like a held breath, swallowing the distant lanterns along the bridge.\n\n*Count the exits. There are none.*\n\n[FAKE AI] Scene expanded from: "${firstLine}". Julian kept his hand near his coat pocket while the wind rattled the chains.\n\nSebastian clicked his tongue. "Blasphemous."`,
  );
}

export async function* fakeRevision(prose: string, notes: string[]) {
  const head = notes.length ? `<p><em>[FAKE AI] ${notes.length} catatan diterapkan.</em></p>` : "<p><em>[FAKE AI] Revisi menyeluruh.</em></p>";
  yield* chunked(head + prose);
}

export function fakeReview(paragraphs: string[]): ReviewNote[] {
  return [
    {
      paragraph: 1,
      category: "OOC",
      severity: "high",
      issue: "[FAKE AI] Sebastian terlalu pendiam di paragraf ini.",
      suggestion: "Tambahkan satu sindiran pendek dari Sebastian.",
      selected: true,
    },
    {
      paragraph: Math.min(2, paragraphs.length) || null,
      category: "PROSE",
      severity: "low",
      issue: "[FAKE AI] Kalimat pembuka berulang.",
      suggestion: "Variasikan subjek kalimat.",
      selected: false,
    },
  ];
}

export function fakeMemory(prose: string, authorNotes: string[]): MemoryDTO {
  return {
    summary: `[FAKE AI] Ringkasan chapter (${prose.length} karakter).`,
    facts: ["[FAKE AI] Kelima tokoh masih di jembatan.", ...authorNotes],
  };
}

export function fakeSuggestions(guidance: string): SuggestionOption[] {
  return [1, 2, 3].map((n) => ({
    title: `[FAKE AI] Usulan ${n}`,
    chapterTitle: `Fake Title ${n}`,
    pitch: guidance ? `Mengikuti arahan: ${guidance}` : "Usulan tiruan untuk pengujian.",
    beats: [`Adegan ${n}a: Julian mengamati kabut`, `Adegan ${n}b: Sebastian menyindir Kael`],
  }));
}

export function fakeFinalDetect(names: string[]): {
  stages: { character: string; stage: string; reason: string }[];
  reveals: { number: number; reason: string }[];
  notes: string[];
} {
  return {
    stages: names[0] ? [{ character: names[0], stage: "SHALLOW", reason: "[FAKE AI] Contoh: menembus tahap berikutnya." }] : [],
    reveals: [{ number: 2, reason: "[FAKE AI] Contoh: rahasia dinyatakan langsung." }],
    notes: ["[FAKE AI] Julian kelelahan setelah pertarungan."],
  };
}

export function fakeArcPlan(arcTitle: string, guidance: string): PlannedSubArc[] {
  return ["Pembuka", "Titik Balik", "Harga yang Dibayar"].map((t, i) => ({
    title: `[FAKE AI] ${t}`,
    goal: `Sub-arc tiruan ${i + 1} untuk ${arcTitle}.${guidance ? ` Arahan: ${guidance}` : ""}`,
  }));
}

/** Revisi tambal tiruan: tiap paragraf yang didaftar diberi akhiran penanda. */
export function fakePatch(paragraphs: string[], items: { paragraphs: number[] }[]): { paragraph: number; anchor: string; replacement: string }[] {
  const nums = [...new Set(items.flatMap((it) => it.paragraphs))].filter((n) => paragraphs[n - 1]);
  return nums.map((n) => ({
    paragraph: n,
    anchor: paragraphs[n - 1].split(/\s+/).slice(0, 8).join(" "),
    replacement: `${paragraphs[n - 1]} [FAKE AI: ditambal]`,
  }));
}
