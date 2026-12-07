// src/app/api/ai/revise/route.ts
import { streamRevision } from "@/lib/ai/gemini-server";
import { readBody, textStreamHeaders } from "../_shared";

export async function POST(request: Request) {
  const body = await readBody<{ prose: string }>(request, ["prose"]);
  if (body instanceof Response) return body;
  return new Response(streamRevision(body.prose), { headers: textStreamHeaders });
}
