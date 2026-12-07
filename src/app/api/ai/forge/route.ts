// src/app/api/ai/forge/route.ts
import { streamProse } from "@/lib/ai/gemini-server";
import { optionalId, readBody, textStreamHeaders } from "../_shared";

export async function POST(request: Request) {
  const body = await readBody<{ draft: string; previousProse: string; chapterId?: unknown }>(request, ["draft", "previousProse"]);
  if (body instanceof Response) return body;
  return new Response(streamProse(body.draft, body.previousProse, optionalId(body.chapterId)), { headers: textStreamHeaders });
}
