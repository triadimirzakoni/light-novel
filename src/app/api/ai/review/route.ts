// src/app/api/ai/review/route.ts
import { aiErrorMessage, reviewChapter } from "@/lib/ai/gemini-server";
import { htmlToParagraphs } from "@/lib/text";
import { getNameLedger } from "@/lib/story/context";
import { findNameLeaks, nameLeakNotes } from "@/lib/story/names";
import type { ReviewNote } from "@/lib/story/types";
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
    const chapterId = optionalId(body.chapterId);
    const [notes, ledger] = await Promise.all([
      reviewChapter(paragraphs, chapterId, rejected),
      chapterId ? getNameLedger(chapterId).catch(() => null) : null,
    ]);
    return Response.json({ notes: withNameNotes(notes, paragraphs, ledger), ledger });
  } catch (error) {
    console.error("Gagal review chapter:", error);
    return Response.json({ error: aiErrorMessage(error, "Review AI gagal. Coba lagi.") }, { status: 502 });
  }
}

/**
 * Bocor nama dicek tanpa AI untuk seluruh chapter (AI hanya menangkap sebagian): satu catatan per nama.
 * Catatan POV_LEAK dari AI yang hanya soal nama yang sama dibuang supaya tidak dobel.
 */
function withNameNotes(
  notes: ReviewNote[],
  paragraphs: string[],
  ledger: Awaited<ReturnType<typeof getNameLedger>>,
): ReviewNote[] {
  if (!ledger) return notes;
  const leaks = findNameLeaks(paragraphs, ledger.names, ledger.known);
  if (!leaks.length) return notes;
  const leaked = leaks.map((l) => l.name);
  const rest = notes.filter((n) => n.category !== "POV_LEAK" || !leaked.some((name) => new RegExp(`\\b${name}\\b`).test(n.issue)));
  return [...nameLeakNotes(leaks, ledger.pov, ledger.labels, paragraphs), ...rest];
}
