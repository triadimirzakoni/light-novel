// src/app/api/ai/review/route.ts
import { isTransientAIError, reviewChapter } from "@/lib/ai/gemini-server";
import { htmlToParagraphs } from "@/lib/text";
import { optionalId, readBody } from "../_shared";

// Panggilan Gemini bisa lama (chapter panjang, Gemini penuh): beri batas 5 menit, bukan bawaan platform.
export const maxDuration = 300;

export async function POST(request: Request) {
  const body = await readBody<{ prose: string; chapterId?: unknown }>(request, ["prose"]);
  if (body instanceof Response) return body;
  const paragraphs = htmlToParagraphs(body.prose);
  if (!paragraphs.length) return Response.json({ error: "Chapter masih kosong." }, { status: 400 });
  try {
    return Response.json({ notes: await reviewChapter(paragraphs, optionalId(body.chapterId)) });
  } catch (error) {
    console.error("Gagal review chapter:", error);
    return Response.json({ error: isTransientAIError(error) ? "Gemini sedang penuh. Tunggu 1-2 menit lalu coba lagi." : "Review AI gagal. Coba lagi." }, { status: 502 });
  }
}
