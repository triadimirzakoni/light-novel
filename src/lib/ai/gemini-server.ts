// src/lib/ai/gemini-server.ts
// Hanya dipakai di server (route handler /api/ai/*). API key tidak pernah sampai ke browser.
import { GoogleGenerativeAI, SchemaType, type GenerativeModel, type ModelParams } from "@google/generative-ai";
import {
  ARC_PLAN_SYSTEM_PROMPT,
  BASE_SYSTEM_PROMPT,
  COMMENT_REVISION_SYSTEM_PROMPT,
  FINAL_DETECT_SYSTEM_PROMPT,
  MEMORY_SYSTEM_PROMPT,
  REVIEW_SYSTEM_PROMPT,
  REVISION_SYSTEM_PROMPT,
  SUGGEST_SYSTEM_PROMPT,
  TARGETED_REVISION_SYSTEM_PROMPT,
} from "./prompts";
import { renderLoreContext, type StoryContext } from "./lore";
import type { ScenePosition } from "@/lib/story/forgeSource";
import {
  buildArcPlanContext,
  buildLoreContext,
  getPreviousChapters,
  LoreUnavailableError,
  getPreviousChapterTail,
  getStoryContext,
} from "@/lib/story/context";
import { STAGES, STAGE_LABEL, stageIndex, type StageKey } from "@/lib/story/stages";
import { htmlToText } from "@/lib/text";
import {
  REVIEW_CATEGORIES,
  type BeatInputKey,
  type FinalSuggestion,
  type MemoryDTO,
  type PlannedSubArc,
  type ReviewNote,
  type StateChangeDTO,
  type SuggestionOption,
} from "@/lib/story/types";
import {
  fakeArcPlan,
  fakeFinalDetect,
  fakeMemory,
  fakeProse,
  fakeReview,
  fakeRevision,
  fakeSuggestions,
  isFakeAI,
} from "./fake";

function getClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY belum diset di environment server (.env.local atau Vercel).");
  }
  return new GoogleGenerativeAI(apiKey);
}

// Model cadangan bila model utama sedang penuh (503) atau kena limit sesaat.
const FALLBACK_MODELS = ["gemini-3.5-flash", "gemini-3-flash-preview"];

/** Error sementara dari Gemini (penuh, limit, gangguan server) yang layak dicoba ulang. */
/** Pesan error untuk penulis: error database ditampilkan apa adanya, sisanya pesan umum. */
export function aiErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof LoreUnavailableError) return error.message;
  return isTransientAIError(error) ? "Gemini sedang penuh. Tunggu 1-2 menit lalu coba lagi." : fallback;
}

export function isTransientAIError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error);
  return /\[(429|500|502|503|504)\b|overloaded|unavailable|RESOURCE_EXHAUSTED|high demand/i.test(msg);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Sama seperti getGenerativeModel, tetapi generateContent/generateContentStream
 * dicoba ulang saat error sementara, lalu pindah ke model cadangan.
 */
function resilientModel(params: ModelParams) {
  const models = [params.model, ...FALLBACK_MODELS.filter((m) => m !== params.model)];
  async function run<T>(call: (m: GenerativeModel) => Promise<T>): Promise<T> {
    let last: unknown;
    for (const name of models) {
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          return await call(getClient().getGenerativeModel({ ...params, model: name }));
        } catch (error) {
          last = error;
          if (!isTransientAIError(error)) throw error;
          console.warn(`Gemini ${name} sementara gagal (percobaan ${attempt + 1}), mencoba lagi.`);
          await sleep(1000 * (attempt + 1));
        }
      }
    }
    throw last;
  }
  return {
    generateContent: (prompt: string) => run((m) => m.generateContent(prompt)),
    generateContentStream: (prompt: string) => run((m) => m.generateContentStream(prompt)),
    /** generateContent + parse JSON; dicoba sekali lagi bila JSON rusak atau terpotong. */
    async generateJson(prompt: string): Promise<unknown> {
      try {
        return parseJson((await run((m) => m.generateContent(prompt))).response.text());
      } catch (error) {
        if (!(error instanceof SyntaxError)) throw error;
        console.warn("JSON dari Gemini rusak, mencoba sekali lagi:", error.message);
        return parseJson((await run((m) => m.generateContent(prompt))).response.text());
      }
    },
  };
}

// Mengubah async generator teks menjadi ReadableStream untuk Response.
function toStream(gen: () => AsyncGenerator<string>, errorMessage: string) {
  const encoder = new TextEncoder();
  // Bila penulis menutup tab / membatalkan, browser memutus stream: hentikan juga Gemini
  // (keluar dari for-await menutup iterator Gemini) supaya token tidak terbuang.
  let cancelled = false;
  return new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        for await (const text of gen()) {
          if (cancelled) break;
          controller.enqueue(encoder.encode(text));
        }
      } catch (error) {
        if (!cancelled) {
          console.error(errorMessage, error);
          const shown = error instanceof LoreUnavailableError ? error.message : errorMessage;
          controller.enqueue(encoder.encode(`\n\n[ERROR: ${shown}]`));
        }
      } finally {
        if (!cancelled) controller.close();
      }
    },
    cancel() {
      cancelled = true;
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

/** Blok posisi adegan: Forge tahu ini adegan ke berapa tanpa menulis adegan berikutnya. */
function positionBlock(position?: ScenePosition): string {
  if (!position) return "";
  const lines: string[] = [];
  if (position.total >= 2) {
    lines.push(`[SCENE POSITION]: This is scene ${position.index} of ${position.total} in this chapter. Write ONLY this scene.`);
  }
  if (position.index === 1) {
    lines.push(
      "This scene OPENS the chapter: start inside an action, a sound or a physical sensation within the first two sentences. No weather report, no recap of the previous chapter, no scene-setting paragraph first. Do not change the chronological order of the author's events to achieve this.",
    );
  }
  if (position.upcoming.length) {
    lines.push(
      "[LATER SCENES IN THIS CHAPTER — for pacing only. Do NOT write, start, foreshadow or hint at any of these events. Stop where this scene ends]:",
      ...position.upcoming.map((u) => `- ${u.replace(/\s+/g, " ")}`),
      "End this scene on a concrete beat that leads into the next one. Do not wrap up the chapter here.",
    );
  } else {
    lines.push(
      "This is the FINAL scene of the chapter: end on the least resolved moment of the author's input (an action, a sound, a line of dialogue) so the reader wants the next chapter. If the input already ends on a question or threat, land on it hard. Never invent a new threat or event that is not in the input. Never end on a summary or a reflection.",
    );
  }
  return lines.join("\n") + "\n\n---\n\n";
}

/** Baris "POV: <nama>" di awal adegan (dari usulan AI atau ditulis penulis) jadi aturan POV eksplisit. */
const POV_LINE = /^\s*POV:[ \t]*([^\n]{1,80})\n?/i;

/** Pisahkan baris "POV: <nama>" dari draf: nama jadi aturan POV, barisnya tidak ikut dikirim sebagai isi adegan. */
export function splitPov(draft: string): { pov: string; draft: string } {
  const m = draft.match(POV_LINE);
  if (!m) return { pov: "", draft };
  // "POV: Kael. Kael lari…" (satu baris): nama = sebelum titik pertama yang diikuti spasi.
  // Gelar seperti "Dr. Voss" tidak dipotong: hanya dipisah bila sisa baris berupa kalimat (3+ kata).
  const line = m[1].trim();
  const cut = line.search(/\.\s/);
  const after = cut > 0 ? line.slice(cut + 1).trim() : "";
  const split = after.split(/\s+/).length >= 3;
  const name = (split ? line.slice(0, cut) : line).replace(/\.$/, "").trim();
  const rest = split ? after : "";
  return { pov: name, draft: (rest ? rest + "\n" : "") + draft.slice(m[0].length) };
}

export function povBlock(pov: string): string {
  if (!pov) return "";
  return `[POV CHARACTER OF THIS SCENE]: ${pov}. Write in close third person through ${pov} only. The narrator knows only what ${pov} has seen, heard or been told; everyone else is shown from the outside. Never write the word "POV" or this instruction in the prose.\n\n`;
}

export function streamProse(
  draft: string,
  previousProse: string,
  chapterId?: string,
  input: BeatInputKey = "DETAIL",
  position?: ScenePosition,
) {
  return toStream(async function* () {
    if (isFakeAI()) {
      yield* fakeProse(draft);
      return;
    }
    const model = resilientModel({
      model: "gemini-3-flash-preview",
      systemInstruction: BASE_SYSTEM_PROMPT + "\n" + (await buildLoreContext("prose", chapterId)),
      generationConfig: { temperature: 0.7, topP: 0.9 },
    });

    // Ambil 3000 karakter terakhir agar AI menyambung cerita, bukan mengulang.
    // Adegan pertama sebuah chapter menyambung dari akhir chapter sebelumnya.
    const context = previousProse.trim() || (chapterId ? await getPreviousChapterTail(chapterId) : "");
    const scene = splitPov(draft);
    const beat = `${positionBlock(position)}${povBlock(scene.pov)}${BEAT_HEADERS[input]}:\n${scene.draft}`;
    const finalPrompt = context.trim()
      ? `[PREVIOUS STORY CONTEXT - DO NOT REWRITE THIS, JUST READ FOR FLOW AND CONTINUITY]:\n${context.slice(-3000)}\n\n---\n\n${beat}`
      : beat;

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
    const systemPrompt = notes.length ? TARGETED_REVISION_SYSTEM_PROMPT : REVISION_SYSTEM_PROMPT;
    const model = resilientModel({
      model: "gemini-3.5-flash",
      systemInstruction: systemPrompt + "\n" + (await buildLoreContext("revision", chapterId)),
      generationConfig: { temperature: notes.length ? 0.4 : 0.6, topP: 0.9 },
    });
    const prompt = notes.length
      ? `[EDITOR NOTES TO APPLY — apply ONLY these notes. Copy every paragraph that no note points to EXACTLY as it is, word for word. In the paragraphs you do change, keep the author's sentence rhythm, word choice and voice; change only what the note asks]:\n${notes
          .map((n, i) => `${i + 1}. ${n}`)
          .join("\n")}\n\n[PROSE TO REVISE]:\n${proseToRevise}`
      : `[PROSE TO REVISE AND POLISH]:\n${proseToRevise}`;
    const result = await model.generateContentStream(prompt);
    for await (const chunk of result.stream) yield chunk.text();
  }, "Gagal menghubungi The Editors Panel. Cek koneksi atau limit.");
}

/**
 * Revisi dari satu komentar umum penulis. AI membaca chapter-chapter sebelumnya supaya tahu
 * apa yang sudah diketahui pembaca dan tokoh POV. Output diakhiri [[CHANGES]] + daftar perubahan.
 */
export function streamCommentRevision(proseToRevise: string, chapterId: string, comment: string) {
  return toStream(async function* () {
    if (isFakeAI()) {
      yield* fakeRevision(proseToRevise, [comment]);
      yield `\n[[CHANGES]]\n- [FAKE AI] Komentar diterapkan: ${comment.slice(0, 80)}`;
      return;
    }
    const model = resilientModel({
      model: "gemini-3.5-flash",
      systemInstruction: COMMENT_REVISION_SYSTEM_PROMPT + "\n\n" + (await buildLoreContext("revision", chapterId)),
      generationConfig: { temperature: 0.3, topP: 0.9 },
    });
    const previous = await getPreviousChapters(chapterId, 3, 15_000);
    const prompt = [
      previous.length
        ? `[PREVIOUS CHAPTERS — everything the reader has read so far, oldest first]:\n\n${previous
            .map((c) => `### ${c.title}\n${c.text}`)
            .join("\n\n")}`
        : "[PREVIOUS CHAPTERS]: none. This is the first chapter; the reader knows nothing yet.",
      `[AUTHOR COMMENT]:\n${comment}`,
      `[CHAPTER TO REVISE]:\n${proseToRevise}`,
    ].join("\n\n---\n\n");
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
  return list.slice(0, 10).flatMap((n): ReviewNote[] => {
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
  const model = resilientModel({
    model: "gemini-3.5-flash",
    systemInstruction: REVIEW_SYSTEM_PROMPT + "\n\nLORE CONTEXT:\n" + (await buildLoreContext("qc", chapterId)),
    generationConfig: {
      temperature: 0.2,
      responseMimeType: "application/json",
      responseSchema: {
        type: SchemaType.OBJECT,
        properties: {
          notes: {
            type: SchemaType.ARRAY,
            items: {
              type: SchemaType.OBJECT,
              properties: {
                paragraph: { type: SchemaType.INTEGER, nullable: true },
                category: { type: SchemaType.STRING, format: "enum", enum: [...REVIEW_CATEGORIES] },
                severity: { type: SchemaType.STRING, format: "enum", enum: ["high", "medium", "low"] },
                issue: { type: SchemaType.STRING },
                suggestion: { type: SchemaType.STRING },
              },
              required: ["paragraph", "category", "severity", "issue", "suggestion"],
            },
          },
        },
        required: ["notes"],
      },
    },
  });
  const previous = chapterId ? await getPreviousChapters(chapterId, 2, 8000) : [];
  const prevBlock = previous.length
    ? `[PREVIOUS CHAPTERS — for POV knowledge boundary]:\n\n${previous
        .map((c) => `### ${c.title}\n${c.text}`)
        .join("\n\n")
        .slice(-16_000)}\n\n`
    : "";
  const numbered = paragraphs.map((p, i) => `[P${i + 1}] ${p}`).join("\n\n");
  return normalizeNotes(await model.generateJson(`${prevBlock}CHAPTER TO REVIEW:\n${numbered}`));
}

function parseJson(text: string): unknown {
  return JSON.parse(text.replace(/^\s*```(?:json)?|```\s*$/g, ""));
}

/** Memori chapter final: ringkasan + fakta kontinuitas untuk chapter berikutnya. */
export async function generateMemory(
  args: { prose: string; previousFacts: string[]; authorNotes: string[] },
  chapterId?: string,
  ctx?: StoryContext,
): Promise<MemoryDTO> {
  if (isFakeAI()) return fakeMemory(args.prose, args.authorNotes);
  const model = resilientModel({
    model: "gemini-3.5-flash",
    // Mode prose: memori dibaca Forge, jadi penulis memori tidak boleh melihat daftar rahasia terkunci.
    systemInstruction:
      MEMORY_SYSTEM_PROMPT +
      "\n\nLORE CONTEXT:\n" +
      (ctx ? renderLoreContext(ctx, "prose") : await buildLoreContext("prose", chapterId)),
    generationConfig: {
      temperature: 0.2,
      responseMimeType: "application/json",
      responseSchema: {
        type: SchemaType.OBJECT,
        properties: {
          summary: { type: SchemaType.STRING },
          facts: { type: SchemaType.ARRAY, items: { type: SchemaType.STRING } },
        },
        required: ["summary", "facts"],
      },
    },
  });
  const prompt = [
    `[CONTINUITY FACTS BEFORE THIS CHAPTER]:\n${args.previousFacts.map((f) => `- ${f}`).join("\n") || "- (none)"}`,
    `[AUTHOR'S NOTES FOR THIS CHAPTER]:\n${args.authorNotes.map((f) => `- ${f}`).join("\n") || "- (none)"}`,
    `[FINAL CHAPTER]:\n${args.prose}`,
  ].join("\n\n");
  const raw = (await model.generateJson(prompt)) as Record<string, unknown>;
  const facts = Array.isArray(raw.facts)
    ? raw.facts.filter((f): f is string => typeof f === "string" && f.trim().length > 0)
    : [];
  return { summary: typeof raw.summary === "string" ? raw.summary.trim() : "", facts: facts.slice(0, 20) };
}

/** Tiga usulan isi chapter berikutnya, masing-masing berupa daftar adegan garis besar. */
export async function suggestBeats(chapterId: string, guidance: string): Promise<SuggestionOption[]> {
  if (isFakeAI()) return fakeSuggestions(guidance);
  const model = resilientModel({
    model: "gemini-3.5-flash",
    systemInstruction: SUGGEST_SYSTEM_PROMPT + "\n\nLORE CONTEXT:\n" + (await buildLoreContext("qc", chapterId)),
    generationConfig: {
      temperature: 0.9,
      maxOutputTokens: 8192,
      responseMimeType: "application/json",
      responseSchema: {
        type: SchemaType.OBJECT,
        properties: {
          options: {
            type: SchemaType.ARRAY,
            items: {
              type: SchemaType.OBJECT,
              properties: {
                title: { type: SchemaType.STRING },
                pitch: { type: SchemaType.STRING },
                beats: { type: SchemaType.ARRAY, items: { type: SchemaType.STRING } },
              },
              required: ["title", "pitch", "beats"],
            },
          },
        },
        required: ["options"],
      },
    },
  });
  const previous = await getPreviousChapters(chapterId);
  const prompt = [
    previous.length
      ? `[PREVIOUS CHAPTERS — full text, oldest first. The new chapter starts right after the last one ends]:\n\n${previous
          .map((c) => `### ${c.title}\n${c.text}`)
          .join("\n\n")}`
      : "[This is the first chapter written so far.]",
    guidance.trim() ? `[AUTHOR GUIDANCE]:\n${guidance.trim()}` : "",
    "Propose the next chapter.",
  ]
    .filter(Boolean)
    .join("\n\n");
  const raw = (await model.generateJson(prompt)) as { options?: unknown };
  const options = Array.isArray(raw.options) ? raw.options : [];
  return options.slice(0, 5).flatMap((o): SuggestionOption[] => {
    if (!o || typeof o !== "object") return [];
    const r = o as Record<string, unknown>;
    const beats = Array.isArray(r.beats)
      ? r.beats.filter((b): b is string => typeof b === "string" && b.trim().length > 0)
      : [];
    if (!beats.length) return [];
    return [{ title: String(r.title ?? "Usulan"), pitch: String(r.pitch ?? ""), beats }];
  });
}

/** Arc Planner: usulan sub-arc untuk satu arc dari master plan. */
export async function planSubArcs(arc: { id: string; title: string }, guidance: string): Promise<PlannedSubArc[]> {
  if (isFakeAI()) return fakeArcPlan(arc.title, guidance);
  const model = resilientModel({
    model: "gemini-3.5-flash",
    systemInstruction: ARC_PLAN_SYSTEM_PROMPT + "\n\nLORE CONTEXT:\n" + (await buildArcPlanContext(arc.id)),
    generationConfig: { temperature: 0.8, responseMimeType: "application/json" },
  });
  const prompt = guidance.trim()
    ? `[AUTHOR GUIDANCE]:\n${guidance.trim()}\n\nPlan the sub-arcs for this arc.`
    : "Plan the sub-arcs for this arc.";
  const raw = (await model.generateJson(prompt)) as { subArcs?: unknown };
  const list = Array.isArray(raw.subArcs) ? raw.subArcs : [];
  return list.slice(0, 10).flatMap((o): PlannedSubArc[] => {
    if (!o || typeof o !== "object") return [];
    const r = o as Record<string, unknown>;
    const title = typeof r.title === "string" ? r.title.trim().slice(0, 200) : "";
    const goal = typeof r.goal === "string" ? r.goal.trim().slice(0, 4000) : "";
    return title ? [{ title, goal }] : [];
  });
}

/**
 * Mengisi formulir Final: tahap yang naik, rahasia yang terbuka, catatan kontinuitas.
 * Hasilnya hanya usulan; penulis yang memutuskan.
 */
export async function detectFinalChanges(chapterId: string, proseHtml: string): Promise<FinalSuggestion> {
  const ctx = await getStoryContext(chapterId);
  const characters = ctx.characters.filter((c): c is typeof c & { id: string } => Boolean(c.id));
  const locked = ctx.lockedRevealItems ?? [];

  let raw: unknown;
  if (isFakeAI()) {
    raw = fakeFinalDetect(characters.map((c) => c.name));
  } else {
    const model = resilientModel({
      model: "gemini-3.5-flash",
      systemInstruction: FINAL_DETECT_SYSTEM_PROMPT + "\n\nLORE CONTEXT:\n" + renderLoreContext(ctx, "qc"),
      generationConfig: {
        temperature: 0.1,
        responseMimeType: "application/json",
        responseSchema: {
          type: SchemaType.OBJECT,
          properties: {
            stages: {
              type: SchemaType.ARRAY,
              items: {
                type: SchemaType.OBJECT,
                properties: {
                  character: { type: SchemaType.STRING },
                  stage: { type: SchemaType.STRING, format: "enum", enum: STAGES.filter((s) => s !== "SEEKER") },
                  reason: { type: SchemaType.STRING },
                },
                required: ["character", "stage", "reason"],
              },
            },
            reveals: {
              type: SchemaType.ARRAY,
              items: {
                type: SchemaType.OBJECT,
                properties: {
                  number: { type: SchemaType.INTEGER },
                  reason: { type: SchemaType.STRING },
                },
                required: ["number", "reason"],
              },
            },
            notes: { type: SchemaType.ARRAY, items: { type: SchemaType.STRING } },
          },
          required: ["stages", "reveals", "notes"],
        },
      },
    });
    const prompt = [
      `[CHARACTERS AND CURRENT STAGE]:\n${characters.map((c) => `- ${c.name}: ${STAGE_LABEL[c.stage]}`).join("\n")}`,
      `[LOCKED SECRETS]:\n${locked.map((r) => `${r.order}. ${r.text}`).join("\n") || "(none)"}`,
      `[CHAPTER]:\n${htmlToText(proseHtml)}`,
    ].join("\n\n");
    raw = (await model.generateJson(prompt));
  }

  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const list = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is Record<string, unknown> => Boolean(x) && typeof x === "object") : []);
  const reasons: string[] = [];
  const norm = (s: string) => s.toLowerCase().replace(/\(.*?\)/g, "").trim();

  const stages: StateChangeDTO["stages"] = [];
  for (const s of list(r.stages)) {
    const name = norm(String(s.character ?? ""));
    const target = String(s.stage ?? "").toUpperCase() as StageKey;
    const ch = characters.find((c) => norm(c.name) === name) ?? characters.find((c) => name && norm(c.name).includes(name));
    if (!ch || !STAGES.includes(target) || stageIndex(target) <= stageIndex(ch.stage)) continue;
    if (stages.some((x) => x.characterId === ch.id)) continue;
    stages.push({ characterId: ch.id, stage: target });
    reasons.push(`${ch.name} naik ke ${STAGE_LABEL[target]}: ${String(s.reason ?? "").trim()}`);
  }

  const revealIds: string[] = [];
  for (const v of list(r.reveals)) {
    const item = locked.find((x) => x.order === Number(v.number));
    if (!item || revealIds.includes(item.id)) continue;
    revealIds.push(item.id);
    reasons.push(`Rahasia #${item.order} terbuka: ${String(v.reason ?? "").trim()}`);
  }

  const notes = (Array.isArray(r.notes) ? r.notes : [])
    .filter((n): n is string => typeof n === "string" && n.trim().length > 0)
    .map((n) => n.trim())
    .slice(0, 6);

  return { changes: { stages, revealIds, notes }, reasons };
}
