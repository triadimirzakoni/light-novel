// src/lib/story/patch.ts
// Revisi tambal: AI mengembalikan suntingan per paragraf, kode yang menerapkannya dengan pagar ketat.
import { htmlToParagraphs, textToHtml } from "@/lib/text";

export type PatchEdit = { paragraph: number; anchor: string; replacement: string };
/** Satu butir yang perlu diperbaiki: paragraf yang boleh disentuh (1-based) dan instruksinya. */
export type PatchItem = { paragraphs: number[]; issue: string; suggestion: string };

const words = (s: string) => s.toLowerCase().match(/[\p{L}\p{N}']+/gu) ?? [];
export const anchorOf = (paragraph: string, n = 8) => words(paragraph).slice(0, n).join(" ");

/** Cocok bila kata-kata anchor sama dengan awal paragraf asli (tanda baca dan huruf besar diabaikan). */
function anchorMatches(anchor: string, paragraph: string): boolean {
  const a = words(anchor);
  return a.length > 0 && a.join(" ") === words(paragraph).slice(0, a.length).join(" ") && a.length >= Math.min(4, words(paragraph).length);
}

export type PatchResult = { ok: true; html: string; changed: number[] } | { ok: false; error: string };

/**
 * Terapkan suntingan ke HTML prosa. Seluruh patch ditolak bila satu suntingan saja:
 * menunjuk paragraf di luar daftar yang diizinkan, anchor-nya tidak cocok, atau mengosongkan paragraf.
 * Paragraf lain tidak disentuh sama sekali (format miring/tebal tetap).
 */
export function applyPatch(html: string, edits: PatchEdit[], allowed: Iterable<number>): PatchResult {
  const paragraphs = htmlToParagraphs(html);
  const blocks = html.match(/<(p|h[1-6]|blockquote|li)\b[^>]*>[\s\S]*?<\/\1>|<hr>/gi) ?? [];
  // Blok berisi teks, urut sama dengan nomor paragraf review (blok kosong dilewati).
  const textBlocks = blocks.map((b, i) => ({ b, i })).filter(({ b }) => htmlToParagraphs(b).length > 0);
  // Pemetaan blok -> paragraf hanya aman bila tiap blok tepat satu paragraf.
  if (textBlocks.length !== paragraphs.length || textBlocks.some(({ b }) => htmlToParagraphs(b).length !== 1)) {
    return { ok: false, error: "Format naskah tidak bisa ditambal (ada baris yang tidak berupa paragraf biasa)." };
  }
  const ok = new Set(allowed);
  const out = [...blocks];
  const changed: number[] = [];
  for (const e of edits) {
    const i = e.paragraph - 1;
    if (!Number.isInteger(e.paragraph) || i < 0 || i >= paragraphs.length) return { ok: false, error: `Paragraf ${e.paragraph} tidak ada.` };
    if (!ok.has(e.paragraph)) return { ok: false, error: `AI mencoba mengubah paragraf ${e.paragraph} yang tidak didaftar.` };
    if (!anchorMatches(e.anchor, paragraphs[i])) return { ok: false, error: `Awal paragraf ${e.paragraph} dari AI tidak cocok dengan naskah.` };
    if (words(e.replacement).length < Math.min(3, words(paragraphs[i]).length)) {
      return { ok: false, error: `AI mencoba menghapus paragraf ${e.paragraph}.` };
    }
    if (changed.includes(e.paragraph)) return { ok: false, error: `Paragraf ${e.paragraph} disunting dua kali.` };
    out[textBlocks[i].i] = textToHtml(e.replacement.replace(/\n+/g, " "));
    changed.push(e.paragraph);
  }
  return { ok: true, html: out.join(""), changed };
}
