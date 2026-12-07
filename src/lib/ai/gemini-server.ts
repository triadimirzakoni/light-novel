// src/lib/ai/gemini-server.ts
// Hanya dipakai di server (route handler /api/ai/*). API key tidak pernah sampai ke browser.
import { GoogleGenerativeAI } from "@google/generative-ai";
import { BASE_SYSTEM_PROMPT, QC_SYSTEM_PROMPT, REVISION_SYSTEM_PROMPT } from "./prompts";
import { buildLoreContext } from "@/lib/story/context";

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

export function streamProse(draft: string, previousProse: string, chapterId?: string) {
  return toStream(async function* () {
    const model = getClient().getGenerativeModel({
      model: "gemini-3-flash-preview",
      systemInstruction: BASE_SYSTEM_PROMPT + "\n" + (await buildLoreContext("prose", chapterId)),
      generationConfig: { temperature: 0.7, topP: 0.9 },
    });

    // Ambil 3000 karakter terakhir agar AI menyambung cerita, bukan mengulang
    const finalPrompt = previousProse.trim()
      ? `[PREVIOUS STORY CONTEXT - DO NOT REWRITE THIS, JUST READ FOR FLOW AND CONTINUITY]:\n${previousProse.slice(-3000)}\n\n---\n\n[NEW BEAT TO EXPAND AND CONTINUE]:\n${draft}`
      : `[NEW BEAT TO EXPAND]:\n${draft}`;

    const result = await model.generateContentStream(finalPrompt);
    for await (const chunk of result.stream) yield chunk.text();
  }, "Gagal menghubungi The Forge. Cek koneksi atau API Key.");
}

export function streamRevision(proseToRevise: string, chapterId?: string) {
  return toStream(async function* () {
    const model = getClient().getGenerativeModel({
      model: "gemini-3.5-flash",
      systemInstruction: REVISION_SYSTEM_PROMPT + "\n" + (await buildLoreContext("revision", chapterId)),
      generationConfig: { temperature: 0.6, topP: 0.9 },
    });
    const result = await model.generateContentStream(`[PROSE TO REVISE AND POLISH]:\n${proseToRevise}`);
    for await (const chunk of result.stream) yield chunk.text();
  }, "Gagal menghubungi The Editors Panel. Cek koneksi atau limit.");
}

export async function runLogicQC(draft: string, chapterId?: string): Promise<string> {
  try {
    const model = getClient().getGenerativeModel({
      model: "gemini-3.1-flash-lite",
      systemInstruction: QC_SYSTEM_PROMPT + "\n" + (await buildLoreContext("qc", chapterId)),
      generationConfig: { temperature: 0.1 },
    });
    const response = await model.generateContent(`Draft to analyze:\n${draft}`);
    return response.response.text();
  } catch (error) {
    console.error("Gagal melakukan QC:", error);
    return "Error: Lorekeeper agent is currently sleeping.";
  }
}
