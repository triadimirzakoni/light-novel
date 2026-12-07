// src/app/api/ai/forge/route.ts
import { streamProse } from "@/lib/ai/gemini-server";
import { readBody, textStreamHeaders } from "../_shared";

export async function POST(request: Request) {
  const body = await readBody<{ draft: string; previousProse: string }>(request, ["draft", "previousProse"]);
  if (body instanceof Response) return body;
  return new Response(streamProse(body.draft, body.previousProse), { headers: textStreamHeaders });
}
