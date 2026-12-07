// src/app/api/ai/qc/route.ts
import { runLogicQC } from "@/lib/ai/gemini-server";
import { optionalId, readBody } from "../_shared";

export async function POST(request: Request) {
  const body = await readBody<{ draft: string; chapterId?: unknown }>(request, ["draft"]);
  if (body instanceof Response) return body;
  return Response.json({ result: await runLogicQC(body.draft, optionalId(body.chapterId)) });
}
