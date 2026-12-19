// src/lib/ai/forgeScene.ts
// Forge satu adegan dari browser (dipakai langkah Forge dan Autopilot), dengan satu kali percobaan
// ulang bila hasilnya mengulang kejadian adegan sebelumnya di chapter yang sama.
import { streamBeat } from "./api-client";
import { streamErrorText } from "./errors";
import { htmlToParagraphs, htmlToText, validateForgeStream } from "@/lib/text";
import { sceneOverlap } from "@/lib/story/checks";
import { scenePosition } from "@/lib/story/forgeSource";
import type { BeatDTO } from "@/lib/story/types";

export type ForgeSceneResult =
  | { ok: true; html: string; words: number; retried: boolean; stillRepeats: boolean }
  | { ok: false; error: string };

/** Paragraf adegan baru yang mengulang adegan sebelumnya (kutipan pendek untuk percobaan ulang). */
function repeatedPassages(previousHtml: string, html: string): string[] {
  const previous = htmlToParagraphs(previousHtml);
  return sceneOverlap(previous, htmlToParagraphs(html)).map((h) => previous[h.previous].slice(0, 300));
}

export async function forgeScene(
  beats: BeatDTO[],
  index: number,
  chapterId: string,
  onText?: (text: string) => void,
): Promise<ForgeSceneResult> {
  const beat = beats[index];
  const previousHtml = beats
    .slice(0, index)
    .map((b) => b.forged)
    .join("");
  const previousProse = htmlToText(previousHtml);
  const position = scenePosition(beats, index);

  const attempt = async (repeated: string[]) => {
    let out = "";
    onText?.("");
    const ok = await streamBeat({ draft: beat.content, previousProse, chapterId, input: beat.input, position, repeated }, (c) => {
      out += c;
      onText?.(out);
    });
    if (!ok) return { ok: false as const, error: streamErrorText(out) ?? "penyebab tidak diketahui" };
    return validateForgeStream(out);
  };

  const first = await attempt([]);
  if (!first.ok) return first;
  const repeated = previousHtml ? repeatedPassages(previousHtml, first.html) : [];
  if (!repeated.length) return { ...first, retried: false, stillRepeats: false };

  // Forge mengulang kejadian adegan sebelumnya: coba sekali lagi dengan daftar bagian yang dilarang.
  const second = await attempt(repeated.slice(0, 6));
  if (!second.ok) return { ...first, retried: true, stillRepeats: true };
  const still = repeatedPassages(previousHtml, second.html).length > 0;
  return { ...second, retried: true, stillRepeats: still };
}
