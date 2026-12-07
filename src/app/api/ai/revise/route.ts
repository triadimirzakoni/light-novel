// src/app/api/ai/revise/route.ts
import { streamRevision } from "@/lib/ai/gemini-server";
import { optionalId, readBody, textStreamHeaders } from "../_shared";

export async function POST(request: Request) {
  const body = await readBody<{ prose: string; chapterId?: unknown; notes?: unknown }>(request, ["prose"]);
  if (body instanceof Response) return body;
  const notes = Array.isArray(body.notes)
    ? body.notes.filter((n): n is string => typeof n === "string" && n.trim().length > 0).slice(0, 40).map((n) => n.slice(0, 3000))
    : [];
  return new Response(streamRevision(body.prose, optionalId(body.chapterId), notes), { headers: textStreamHeaders });
}
