// src/app/api/ai/forge/route.ts
import { streamProse } from "@/lib/ai/gemini-server";
import type { BeatInputKey } from "@/lib/story/types";
import type { ScenePosition } from "@/lib/story/forgeSource";
import { optionalId, readBody, textStreamHeaders } from "../_shared";

// Panggilan Gemini bisa lama (chapter panjang, Gemini penuh): beri batas 5 menit, bukan bawaan platform.
export const maxDuration = 300;

const INPUTS: BeatInputKey[] = ["DETAIL", "OUTLINE", "AI_SUGGESTED"];

export async function POST(request: Request) {
  const body = await readBody<{
    draft: string;
    previousProse: string;
    chapterId?: unknown;
    input?: unknown;
    position?: unknown;
    repeated?: unknown;
  }>(request, [
    "draft",
    "previousProse",
  ]);
  if (body instanceof Response) return body;
  const input = INPUTS.includes(body.input as BeatInputKey) ? (body.input as BeatInputKey) : "DETAIL";
  const repeated = Array.isArray(body.repeated)
    ? body.repeated.filter((r): r is string => typeof r === "string").slice(0, 6).map((r) => r.slice(0, 400))
    : [];
  return new Response(streamProse(body.draft, body.previousProse, optionalId(body.chapterId), input, readPosition(body.position), repeated), {
    headers: textStreamHeaders,
  });
}

/** Posisi adegan dari browser: hanya diterima bila bentuknya wajar. */
function readPosition(value: unknown): ScenePosition | undefined {
  if (!value || typeof value !== "object") return undefined;
  const { index, total, upcoming } = value as Record<string, unknown>;
  if (!Number.isInteger(index) || !Number.isInteger(total)) return undefined;
  const i = index as number;
  const t = total as number;
  if (i < 1 || t < i || t > 100) return undefined;
  const list = Array.isArray(upcoming) ? upcoming.filter((u): u is string => typeof u === "string") : [];
  return { index: i, total: t, upcoming: list.slice(0, 20).map((u) => u.slice(0, 1200)) };
}
