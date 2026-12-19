// src/app/api/ai/review/route.ts
import { aiErrorMessage, reviewChapter } from "@/lib/ai/gemini-server";
import { htmlToParagraphs } from "@/lib/text";
import { optionalId, readBody } from "../_shared";

// Panggilan Gemini bisa lama (chapter panjang, Gemini penuh): beri batas 5 menit, bukan bawaan platform.
export const maxDuration = 300;

export async function POST(request: Request) {
  const body = await readBody<{ prose: string; chapterId?: unknown; rejected?: unknown }>(request, ["prose"]);
  if (body instanceof Response) return body;
  const paragraphs = htmlToParagraphs(body.prose);
  if (!paragraphs.length) return Response.json({ error: "Chapter masih kosong." }, { status: 400 });
  try {
    const rejected = Array.isArray(body.rejected)
      ? body.rejected.filter((n): n is string => typeof n === "string" && n.trim().length > 0).slice(0, 20).map((n) => n.slice(0, 500))
      : [];
    return Response.json({ notes: await reviewChapter(paragraphs, optionalId(body.chapterId), rejected) });
  } catch (error) {
    console.error("Gagal review chapter:", error);
    return Response.json({ error: aiErrorMessage(error, "Review AI gagal. Coba lagi.") }, { status: 502 });
  }
}
