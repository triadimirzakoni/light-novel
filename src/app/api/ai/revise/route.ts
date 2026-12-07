// src/app/api/ai/revise/route.ts
import { streamRevision } from "@/lib/ai/gemini-server";
import { optionalId, readBody, textStreamHeaders } from "../_shared";

export async function POST(request: Request) {
  const body = await readBody<{ prose: string; chapterId?: unknown }>(request, ["prose"]);
  if (body instanceof Response) return body;
  return new Response(streamRevision(body.prose, optionalId(body.chapterId)), { headers: textStreamHeaders });
}
