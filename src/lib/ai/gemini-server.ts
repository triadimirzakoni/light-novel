// src/lib/ai/gemini-server.ts
// Hanya dipakai di server (route handler /api/ai/*). API key tidak pernah sampai ke browser.
import { GoogleGenerativeAI } from "@google/generative-ai";
import { BASE_SYSTEM_PROMPT, REVIEW_SYSTEM_PROMPT, REVISION_SYSTEM_PROMPT } from "./prompts";
import { buildLoreContext } from "@/lib/story/context";
import { REVIEW_CATEGORIES, type BeatInputKey, type ReviewNote } from "@/lib/story/types";
import { fakeProse, fakeReview, fakeRevision, isFakeAI } from "./fake";

function getClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY belum diset di environment server (.env.local atau Vercel).");
  }
  return new GoogleGenerativeAI(apiKey);
}

// Mengubah async generator teks menjadi ReadableStream untuk Response.
function toStream(gen: () => AsyncGenerator<string>, errorMessage: string) {
  const encoder = new TextEncoder();
  return new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        for await (const text of gen()) controller.enqueue(encoder.encode(text));
      } catch (error) {
        console.error(errorMessage, error);
        controller.enqueue(encoder.encode(`\n\n[ERROR: ${errorMessage}]`));
      } finally {
        controller.close();
      }
    },
  });
}

const OUTLINE_HEADER =
  "[NEW BEAT — OUTLINE ONLY. The author gave a rough outline. Build a complete scene from it: blocking, dialogue in each character's voice, sensory detail. Do NOT add major events beyond the outline]";

const BEAT_HEADERS: Record<BeatInputKey, string> = {
  DETAIL:
    "[NEW BEAT — WRITTEN IN DETAIL BY THE AUTHOR. Keep every event, every line of dialogue and their order. Expand and translate it into full prose; do not drop or reorder anything]",
  OUTLINE: OUTLINE_HEADER,
  AI_SUGGESTED: OUTLINE_HEADER,
};

export function streamProse(draft: string, previousProse: string, chapterId?: string, input: BeatInputKey = "DETAIL") {
  return toStream(async function* () {
    if (isFakeAI()) {
      yield* fakeProse(draft);
      return;
    }
    const model = getClient().getGenerativeModel({
      model: "gemini-3-flash-preview",
      systemInstruction: BASE_SYSTEM_PROMPT + "\n" + (await buildLoreContext("prose", chapterId)),
      generationConfig: { temperature: 0.7, topP: 0.9 },
    });

    // Ambil 3000 karakter terakhir agar AI menyambung cerita, bukan mengulang
    const finalPrompt = previousProse.trim()
      ? `[PREVIOUS STORY CONTEXT - DO NOT REWRITE THIS, JUST READ FOR FLOW AND CONTINUITY]:\n${previousProse.slice(-3000)}\n\n---\n\n${BEAT_HEADERS[input]}:\n${draft}`
      : `${BEAT_HEADERS[input]}:\n${draft}`;

    const result = await model.generateContentStream(finalPrompt);
    for await (const chunk of result.stream) yield chunk.text();
  }, "Gagal menghubungi The Forge. Cek koneksi atau API Key.");
}

/** notes kosong = revisi menyeluruh; berisi = hanya terapkan catatan itu. */
export function streamRevision(proseToRevise: string, chapterId?: string, notes: string[] = []) {
  return toStream(async function* () {
    if (isFakeAI()) {
      yield* fakeRevision(proseToRevise, notes);
      return;
    }
    const model = getClient().getGenerativeModel({
      model: "gemini-3.5-flash",
      systemInstruction: REVISION_SYSTEM_PROMPT + "\n" + (await buildLoreContext("revision", chapterId)),
      generationConfig: { temperature: notes.length ? 0.4 : 0.6, topP: 0.9 },
    });
    const prompt = notes.length
      ? `[EDITOR NOTES TO APPLY — apply ONLY these notes. Keep every other sentence as close to the original as possible; do not restyle untouched paragraphs]:\n${notes
          .map((n, i) => `${i + 1}. ${n}`)
          .join("\n")}\n\n[PROSE TO REVISE]:\n${proseToRevise}`
      : `[PROSE TO REVISE AND POLISH]:\n${proseToRevise}`;
    const result = await model.generateContentStream(prompt);
    for await (const chunk of result.stream) yield chunk.text();
  }, "Gagal menghubungi The Editors Panel. Cek koneksi atau limit.");
}

function normalizeNotes(raw: unknown): ReviewNote[] {
  const list: unknown[] =
    raw && typeof raw === "object" && Array.isArray((raw as { notes?: unknown }).notes)
      ? (raw as { notes: unknown[] }).notes
      : Array.isArray(raw)
        ? raw
        : [];
  return list.slice(0, 20).flatMap((n): ReviewNote[] => {
    if (!n || typeof n !== "object") return [];
    const o = n as Record<string, unknown>;
    if (typeof o.issue !== "string" || !o.issue.trim()) return [];
    const category = String(o.category ?? "").toUpperCase();
    const severity = String(o.severity ?? "").toLowerCase();
    return [
      {
        paragraph: typeof o.paragraph === "number" && o.paragraph > 0 ? Math.floor(o.paragraph) : null,
        category: REVIEW_CATEGORIES.includes(category as never) ? (category as ReviewNote["category"]) : "PROSE",
        severity: severity === "high" || severity === "low" ? severity : "medium",
        issue: o.issue.trim(),
        suggestion: typeof o.suggestion === "string" ? o.suggestion.trim() : "",
        selected: severity !== "low",
      },
    ];
  });
}

export async function reviewChapter(paragraphs: string[], chapterId?: string): Promise<ReviewNote[]> {
  if (isFakeAI()) return fakeReview(paragraphs);
  const model = getClient().getGenerativeModel({
    model: "gemini-3.5-flash",
    systemInstruction: REVIEW_SYSTEM_PROMPT + "\n\nLORE CONTEXT:\n" + (await buildLoreContext("qc", chapterId)),
    generationConfig: { temperature: 0.2, responseMimeType: "application/json" },
  });
  const numbered = paragraphs.map((p, i) => `[P${i + 1}] ${p}`).join("\n\n");
  const response = await model.generateContent(`CHAPTER TO REVIEW:\n${numbered}`);
  const raw = response.response.text().replace(/^\s*```(?:json)?|```\s*$/g, "");
  return normalizeNotes(JSON.parse(raw));
}
