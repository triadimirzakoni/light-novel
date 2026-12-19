// src/app/api/ai/suggest/route.ts
import { isTransientAIError, suggestBeats } from "@/lib/ai/gemini-server";
import { optionalId, readBody } from "../_shared";

// Panggilan Gemini bisa lama (chapter panjang, Gemini penuh): beri batas 5 menit, bukan bawaan platform.
export const maxDuration = 300;

export async function POST(request: Request) {
  const body = await readBody<{ guidance: string; chapterId?: unknown }>(request, ["guidance"]);
  if (body instanceof Response) return body;
  const chapterId = optionalId(body.chapterId);
  if (!chapterId) return Response.json({ error: "chapterId wajib." }, { status: 400 });
  try {
    return Response.json({ options: await suggestBeats(chapterId, body.guidance) });
  } catch (error) {
    console.error("Gagal membuat usulan:", error);
    return Response.json({ error: isTransientAIError(error) ? "Gemini sedang penuh. Tunggu 1-2 menit lalu coba lagi." : "Usulan AI gagal. Coba lagi." }, { status: 502 });
  }
}
