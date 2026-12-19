// src/lib/ai/gemini-server.ts
// Hanya dipakai di server (route handler /api/ai/*). API key tidak pernah sampai ke browser.
import { spokenNames, splitPov, stripBracketNames } from "@/lib/story/names";
import type { PatchEdit, PatchItem } from "@/lib/story/patch";
export { splitPov };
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
  PATCH_REVISION_SYSTEM_PROMPT,
} from "./prompts";
import { renderLoreContext, type StoryContext } from "./lore";
import { aiErrorMessage, isTransientAIError } from "./errors";
import type { ScenePosition } from "@/lib/story/forgeSource";
import { CHAPTER_WORDS, sceneTargetWords } from "@/lib/story/length";
import {
  buildArcPlanContext,
  buildLoreContext,
  getPreviousChapters,
  getPreviousChapterTail,
  getStoryContext,
  getNameLedger,
  type NameLedger,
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
  fakePatch,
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

export { aiErrorMessage, isTransientAIError } from "./errors";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Sama seperti getGenerativeModel, tetapi generateContent/generateContentStream
 * dicoba ulang saat error sementara, lalu pindah ke model cadangan.
 */
type Usage =
  | { promptTokenCount?: number; candidatesTokenCount?: number; totalTokenCount?: number; thoughtsTokenCount?: number }
  | undefined;

/**
 * Catat pemakaian per panggilan di log server (Vercel Logs), satu baris JSON: token (termasuk
 * token "berpikir" bila model memakainya), durasi, dan apakah model cadangan yang menjawab.
 */
function logUsage(task: string, model: string, usage: Usage, started: number, primary: string) {
  console.info(
    JSON.stringify({
      ai_usage: task,
      model,
      fallback: model.replace(/^models\//, "") !== primary,
      ms: Date.now() - started,
      prompt: usage?.promptTokenCount ?? 0,
      output: usage?.candidatesTokenCount ?? 0,
      thoughts: usage?.thoughtsTokenCount ?? 0,
      total: usage?.totalTokenCount ?? 0,
    }),
  );
}

/** Nama tugas dari awal system prompt, untuk log pemakaian. */
function taskName(params: ModelParams): string {
  const sys = typeof params.systemInstruction === "string" ? params.systemInstruction : "";
  if (sys.startsWith(BASE_SYSTEM_PROMPT.slice(0, 40))) return "forge";
  if (sys.startsWith(REVIEW_SYSTEM_PROMPT.slice(0, 40))) return "review";
  if (sys.startsWith(MEMORY_SYSTEM_PROMPT.slice(0, 40))) return "memory";
  if (sys.startsWith(SUGGEST_SYSTEM_PROMPT.slice(0, 40))) return "suggest";
  if (sys.startsWith(COMMENT_REVISION_SYSTEM_PROMPT.slice(0, 40))) return "comment-revision";
  if (sys.startsWith(TARGETED_REVISION_SYSTEM_PROMPT.slice(0, 40)) || sys.startsWith(REVISION_SYSTEM_PROMPT.slice(0, 40))) return "revision";
  return "other";
}

function resilientModel(params: ModelParams) {
  const models = [params.model, ...FALLBACK_MODELS.filter((m) => m !== params.model)];
  const task = taskName(params);
  const generateLogged = (prompt: string) =>
    run(async (m) => {
      const started = Date.now();
      const r = await m.generateContent(prompt);
      logUsage(task, m.model, r.response.usageMetadata, started, params.model);
      return r;
    });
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
    generateContent: generateLogged,
    generateContentStream: (prompt: string) =>
      run(async (m) => {
        const started = Date.now();
        const r = await m.generateContentStream(prompt);
        // Jumlah token baru diketahui setelah stream selesai.
        r.response.then((res) => logUsage(task, m.model, res.usageMetadata, started, params.model)).catch(() => {});
        return r;
      }),
    /** generateContent + parse JSON; dicoba sekali lagi bila JSON rusak atau terpotong. */
    async generateJson(prompt: string): Promise<unknown> {
      try {
        return parseJson((await generateLogged(prompt)).response.text());
      } catch (error) {
        if (!(error instanceof SyntaxError)) throw error;
        console.warn("JSON dari Gemini rusak, mencoba sekali lagi:", error.message);
        return parseJson((await generateLogged(prompt)).response.text());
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
          const shown = aiErrorMessage(error, errorMessage);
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
  "[NEW BEAT — OUTLINE ONLY. The author gave a rough outline, usually in Indonesian. Build a complete scene from it: blocking, dialogue in each character's voice, sensory detail. Write everything in English: translate any Indonesian dialogue or phrase from the outline, never copy it. Modern objects in the outline (bus, mobil, aspal) are described the way a medieval POV sees them (iron carriage, grey stone). Do NOT add major events beyond the outline]";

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
  // Webnovel: chapter ±2.000–2.500 kata, dibagi rata ke adegan.
  lines.push(
    `[LENGTH]: Aim for about ${sceneTargetWords(position.total)} words for this scene (the whole chapter targets ${CHAPTER_WORDS.min}-${CHAPTER_WORDS.max} words). Do not pad with filler or invent events to reach it; a tighter scene is better than a padded one.`,
  );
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

/** Aturan nama untuk Forge/usulan: siapa yang sudah dikenal POV dan sebutan untuk yang belum. */
function nameBlock(ledger: NameLedger, spokenInChapter: string[]): string {
  const known = new Set([...ledger.known, ...spokenInChapter]);
  const unknown = ledger.names.filter((n) => !known.has(n));
  if (!unknown.length) return "";
  return `[NAME LEDGER — ${ledger.pov}'s point of view. Names ${ledger.pov} already knows: ${
    [...known].join(", ") || "none"
  }. Names ${ledger.pov} does NOT know yet: ${unknown
    .map((n) => (ledger.labels[n] ? `${n} (until then always "${ledger.labels[n]}")` : n))
    .join(", ")}. Never write an unknown name in narration or thought. It becomes known only once it is spoken aloud in dialogue on the page (the beat may plan this as "PERKENALAN"). Use ONE fixed label per unknown character (the one given, or a short physical description you keep identical), then he/she/they; do not repeat the label more than about four times per scene.]\n\n`;
}

export function povBlock(pov: string): string {
  if (!pov) return "";
  return `[POV CHARACTER OF THIS SCENE]: ${pov}. Write in close third person through ${pov} only. The narrator knows only what ${pov} has seen, heard or been told; everyone else is shown from the outside. Never write the word "POV" or this instruction in the prose.\n\n`;
}

/** Dua paragraf terakhir adegan sebelumnya: adegan baru mulai tepat setelahnya, tanpa mengulang. */
function continueBlock(previousProse: string): string {
  const paras = previousProse.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  if (!paras.length) return "";
  return `[CONTINUE FROM — the previous scene of this chapter ended with these lines]:\n${paras.slice(-2).join("\n\n")}\n\nStart this scene right AFTER them. Do not re-describe the setting, re-introduce anyone, or replay any action, sound, wound or line of dialogue already shown in the story above. Their physical consequences (injuries, exhaustion, damage) must still be felt.\n\n---\n\n`;
}

/** Percobaan ulang setelah Forge mengulang kejadian lama: tunjukkan bagian yang tidak boleh ditulis lagi. */
function repeatBlock(repeated: string[]): string {
  if (!repeated.length) return "";
  return `[YOUR FIRST ATTEMPT AT THIS SCENE REPEATED EVENTS THAT ALREADY HAPPENED. These passages are already in the story; do NOT write them, or any variation of them, again]:\n${repeated
    .map((r) => `- ${r}`)
    .join("\n")}\n\n---\n\n`;
}

export function streamProse(
  draft: string,
  previousProse: string,
  chapterId?: string,
  input: BeatInputKey = "DETAIL",
  position?: ScenePosition,
  repeated: string[] = [],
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

    // Adegan berikutnya di chapter yang sama: adegan-adegan sebelumnya (6000 karakter terakhir).
    // Adegan pertama: akhir chapter sebelumnya, lebih panjang (8000) supaya luka dan posisi tokoh terbawa.
    const sameChapter = previousProse.trim();
    const context = sameChapter || (chapterId ? await getPreviousChapterTail(chapterId, 8000) : "");
    const scene = splitPov(draft);
    const ledger = chapterId ? await getNameLedger(chapterId).catch(() => null) : null;
    const names = ledger ? nameBlock(ledger, sameChapter ? spokenNames(sameChapter, ledger.names) : []) : "";
    const beat = `${positionBlock(position)}${povBlock(scene.pov)}${names}${sameChapter ? continueBlock(sameChapter) : ""}${repeatBlock(repeated)}${BEAT_HEADERS[input]}:\n${scene.draft}`;
    const finalPrompt = context.trim()
      ? `[PREVIOUS STORY CONTEXT - DO NOT REWRITE THIS, JUST READ FOR FLOW AND CONTINUITY]:\n${context.slice(sameChapter ? -6000 : -8000)}\n\n---\n\n${beat}`
      : beat;

    const result = await model.generateContentStream(finalPrompt);
    for await (const chunk of result.stream) yield chunk.text();
  }, "Forge gagal karena error yang tidak dikenali. Coba lagi; bila berulang, cek Logs di Vercel.");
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
  }, "Revisi AI gagal karena error yang tidak dikenali. Coba lagi; bila berulang, cek Logs di Vercel.");
}

/**
 * Revisi tambal: AI hanya mengembalikan suntingan untuk paragraf yang didaftar (output jauh lebih kecil
 * dari revisi penuh). Penerapan dan pagarnya di browser (applyPatch).
 */
export async function patchRevision(paragraphs: string[], items: PatchItem[], chapterId?: string): Promise<PatchEdit[]> {
  if (isFakeAI()) return fakePatch(paragraphs, items);
  const model = resilientModel({
    model: "gemini-3.5-flash",
    systemInstruction: PATCH_REVISION_SYSTEM_PROMPT + "\n\n" + (await buildLoreContext("revision", chapterId)),
    generationConfig: {
      temperature: 0.3,
      responseMimeType: "application/json",
      responseSchema: {
        type: SchemaType.OBJECT,
        properties: {
          edits: {
            type: SchemaType.ARRAY,
            items: {
              type: SchemaType.OBJECT,
              properties: {
                paragraph: { type: SchemaType.INTEGER },
                anchor: { type: SchemaType.STRING },
                replacement: { type: SchemaType.STRING },
              },
              required: ["paragraph", "anchor", "replacement"],
            },
          },
        },
        required: ["edits"],
      },
    },
  });
  // Paragraf yang boleh disunting + satu paragraf di kiri-kanannya sebagai konteks.
  const wanted = new Set(items.flatMap((it) => it.paragraphs.flatMap((p) => [p - 1, p, p + 1])));
  const shown = paragraphs.map((p, i) => (wanted.has(i + 1) ? `[${i + 1}] ${p}` : "")).filter(Boolean).join("\n\n");
  const prompt = `[PROBLEMS TO FIX]:\n${items
    .map((it, i) => `${i + 1}. Paragraphs ${it.paragraphs.join(", ")}: ${it.issue}${it.suggestion ? ` → ${it.suggestion}` : ""}`)
    .join("\n")}\n\n[PARAGRAPHS]:\n${shown}`;
  const raw = (await model.generateJson(prompt)) as { edits?: unknown };
  return (Array.isArray(raw.edits) ? raw.edits : []).flatMap((e): PatchEdit[] => {
    if (!e || typeof e !== "object") return [];
    const r = e as Record<string, unknown>;
    return typeof r.paragraph === "number" && typeof r.anchor === "string" && typeof r.replacement === "string"
      ? [{ paragraph: r.paragraph, anchor: r.anchor, replacement: r.replacement }]
      : [];
  });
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
  }, "Revisi AI gagal karena error yang tidak dikenali. Coba lagi; bila berulang, cek Logs di Vercel.");
}

function normalizeNotes(raw: unknown): ReviewNote[] {
  const list: unknown[] =
    raw && typeof raw === "object" && Array.isArray((raw as { notes?: unknown }).notes)
      ? (raw as { notes: unknown[] }).notes
      : Array.isArray(raw)
        ? raw
        : [];
  const notes = list.flatMap((n): ReviewNote[] => {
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
  return orderNotes(notes);
}

const CATEGORY_PRIORITY: ReviewNote["category"][] = [
  "LORE",
  "SPOILER",
  "STAGE_LIMIT",
  "CONTINUITY",
  "POV_LEAK",
  "LANGUAGE",
  "OOC",
  "PACING",
  "PROSE",
];
const SEVERITY_PRIORITY = { high: 0, medium: 1, low: 2 } as const;
const MAX_NOTES = 8;
const MAX_PROSE_NOTES = 3;

/** Aturan review dijamin di kode, bukan hanya diminta di prompt: masalah cerita dulu, maks 8, gaya maks 3. */
export function orderNotes(notes: ReviewNote[]): ReviewNote[] {
  const sorted = [...notes].sort(
    (a, b) =>
      SEVERITY_PRIORITY[a.severity] - SEVERITY_PRIORITY[b.severity] ||
      CATEGORY_PRIORITY.indexOf(a.category) - CATEGORY_PRIORITY.indexOf(b.category),
  );
  const story = sorted.filter((n) => n.category !== "PROSE" && n.category !== "PACING");
  const style = sorted.filter((n) => n.category === "PACING" || n.category === "PROSE");
  const prose = style.filter((n) => n.category === "PROSE").slice(0, MAX_PROSE_NOTES);
  const pacing = style.filter((n) => n.category === "PACING");
  return [...story, ...pacing, ...prose].slice(0, MAX_NOTES);
}

export async function reviewChapter(paragraphs: string[], chapterId?: string, rejected: string[] = []): Promise<ReviewNote[]> {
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
  // Chapter sebelumnya dikirim utuh (sampai 30.000 karakter per chapter): luka, posisi, dan siapa yang
  // sudah dikenal sering ada di tengah chapter, bukan di awal atau akhir.
  const previous = chapterId ? await getPreviousChapters(chapterId, 2, 30_000) : [];
  const prevBlock = previous.length
    ? `[PREVIOUS CHAPTERS — for continuity (injuries, positions, weapons, who is where) and the POV knowledge boundary. The chapter under review must continue exactly from where the last one ends]:\n\n${previous
        .map((c) => `### ${c.title}\n${c.text}`)
        .join("\n\n")}\n\n`
    : "";
  const numbered = paragraphs.map((p, i) => `[P${i + 1}] ${p}`).join("\n\n");
  // Catatan yang dimatikan penulis di review sebelumnya: jangan diulang.
  const rejectedBlock = rejected.length
    ? `[NOTES THE AUTHOR ALREADY REJECTED — do not raise these again, even reworded]:\n${rejected.map((r) => `- ${r}`).join("\n")}\n\n`
    : "";
  return normalizeNotes(await model.generateJson(`${prevBlock}${rejectedBlock}CHAPTER TO REVIEW:\n${numbered}`));
}

function parseJson(text: string): unknown {
  return JSON.parse(text.replace(/^\s*```(?:json)?|```\s*$/g, ""));
}

const PERMANENT = /^\s*\[PERMANEN\]/i;
const MAX_FACTS = 20;
const MAX_PERMANENT = 30;

/**
 * Fakta [PERMANEN] tidak ikut jatah 20 dan tidak boleh hilang: yang dari memori sebelumnya
 * dipasang lagi bila AI lupa menyalinnya. Penulis tetap bisa menghapusnya lewat Edit memori.
 */
export function limitFacts(facts: string[], previousFacts: string[]): string[] {
  const permanent = [...new Set([...previousFacts.filter((f) => PERMANENT.test(f)), ...facts.filter((f) => PERMANENT.test(f))])];
  const rest = facts.filter((f) => !PERMANENT.test(f));
  return [...permanent.slice(0, MAX_PERMANENT), ...rest.slice(0, MAX_FACTS)];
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
  return { summary: typeof raw.summary === "string" ? raw.summary.trim() : "", facts: limitFacts(facts, args.previousFacts) };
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
                chapterTitle: { type: SchemaType.STRING },
                pitch: { type: SchemaType.STRING },
                beats: { type: SchemaType.ARRAY, items: { type: SchemaType.STRING } },
              },
              required: ["title", "chapterTitle", "pitch", "beats"],
            },
          },
        },
        required: ["options"],
      },
    },
  });
  const [previous, ledger] = await Promise.all([getPreviousChapters(chapterId), getNameLedger(chapterId)]);
  const prompt = [
    ledger ? nameBlock(ledger, []) : "",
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
    // "(Lyra)" di beat untuk tokoh yang belum dikenal POV membuat Forge membocorkan namanya.
    if (ledger) beats.forEach((b, i) => (beats[i] = stripBracketNames(b, ledger.names.filter((n) => !ledger.known.includes(n)))));
    const chapterTitle = typeof r.chapterTitle === "string" ? r.chapterTitle.replace(/^Chapter\s+\d+\s*:?\s*/i, "").trim().slice(0, 80) : "";
    return [{ title: String(r.title ?? "Usulan"), chapterTitle: chapterTitle || undefined, pitch: String(r.pitch ?? ""), beats }];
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
