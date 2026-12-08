// src/app/api/ai/revise/route.ts
import { streamCommentRevision, streamRevision } from "@/lib/ai/gemini-server";
import { optionalId, readBody, textStreamHeaders } from "../_shared";

export async function POST(request: Request) {
  const body = await readBody<{ prose: string; chapterId?: unknown; notes?: unknown; comment?: unknown }>(request, ["prose"]);
  if (body instanceof Response) return body;
  const notes = Array.isArray(body.notes)
    ? body.notes.filter((n): n is string => typeof n === "string" && n.trim().length > 0).slice(0, 40).map((n) => n.slice(0, 3000))
    : [];
  const chapterId = optionalId(body.chapterId);
  const comment = typeof body.comment === "string" ? body.comment.trim().slice(0, 4000) : "";
  if (comment) {
    if (!chapterId) return Response.json({ error: "chapterId wajib." }, { status: 400 });
    return new Response(streamCommentRevision(body.prose, chapterId, comment), { headers: textStreamHeaders });
  }
  return new Response(streamRevision(body.prose, chapterId, notes), { headers: textStreamHeaders });
}
