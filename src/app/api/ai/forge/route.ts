// src/app/api/ai/forge/route.ts
import { streamProse } from "@/lib/ai/gemini-server";
import type { BeatInputKey } from "@/lib/story/types";
import { optionalId, readBody, textStreamHeaders } from "../_shared";

const INPUTS: BeatInputKey[] = ["DETAIL", "OUTLINE", "AI_SUGGESTED"];

export async function POST(request: Request) {
  const body = await readBody<{ draft: string; previousProse: string; chapterId?: unknown; input?: unknown }>(request, [
    "draft",
    "previousProse",
  ]);
  if (body instanceof Response) return body;
  const input = INPUTS.includes(body.input as BeatInputKey) ? (body.input as BeatInputKey) : "DETAIL";
  return new Response(streamProse(body.draft, body.previousProse, optionalId(body.chapterId), input), {
    headers: textStreamHeaders,
  });
}
