// src/app/api/ai/patch/route.ts
import { aiErrorMessage, patchRevision } from "@/lib/ai/gemini-server";
import { htmlToParagraphs } from "@/lib/text";
import type { PatchItem } from "@/lib/story/patch";
import { optionalId, readBody } from "../_shared";

export const maxDuration = 300;

export async function POST(request: Request) {
  const body = await readBody<{ prose: string; chapterId?: unknown; items?: unknown }>(request, ["prose"]);
  if (body instanceof Response) return body;
  const paragraphs = htmlToParagraphs(body.prose);
  const items: PatchItem[] = (Array.isArray(body.items) ? body.items : []).slice(0, 20).flatMap((it): PatchItem[] => {
    if (!it || typeof it !== "object") return [];
    const r = it as Record<string, unknown>;
    const ps = Array.isArray(r.paragraphs)
      ? r.paragraphs.filter((p): p is number => Number.isInteger(p) && p >= 1 && p <= paragraphs.length).slice(0, 40)
      : [];
    if (!ps.length || typeof r.issue !== "string") return [];
    return [{ paragraphs: ps, issue: r.issue.slice(0, 2000), suggestion: typeof r.suggestion === "string" ? r.suggestion.slice(0, 2000) : "" }];
  });
  if (!items.length) return Response.json({ error: "Tidak ada paragraf yang perlu ditambal." }, { status: 400 });
  try {
    return Response.json({ edits: await patchRevision(paragraphs, items, optionalId(body.chapterId)) });
  } catch (error) {
    console.error("Gagal revisi tambal:", error);
    return Response.json({ error: aiErrorMessage(error, "Perbaikan AI gagal. Coba lagi.") }, { status: 502 });
  }
}
