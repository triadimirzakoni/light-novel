// src/lib/story/checks.ts
import type { ReviewNote } from "./types";
// Pemeriksa naskah tanpa AI (gratis, cepat, bisa dites). Hasilnya peringatan untuk penulis
// dan catatan wajib untuk Revisi AI; pemeriksa ini tidak pernah mengubah prosa sendiri.

/**
 * Kata fungsi bahasa Indonesia yang hampir tidak pernah muncul di prosa Inggris.
 * Dicocokkan huruf kecil saja, supaya nama seperti "Dan" atau "Ada" tidak ikut.
 */
const ID_WORDS = new Set([
  "yang", "dan", "ini", "itu", "dengan", "untuk", "tidak", "akan", "sudah", "belum", "kamu", "aku", "kau",
  "kita", "kami", "mereka", "jika", "karena", "tapi", "sebaiknya", "segera", "juga", "saja", "bisa", "harus",
  "sekarang", "siapa", "di", "ke", "dari", "pada", "lagi", "hitam", "jangan", "sini", "sana", "kotoran",
]);

/** Kata Indonesia yang ditemukan di satu potong teks (unik, urut kemunculan). */
export function indonesianWords(text: string): string[] {
  const found: string[] = [];
  for (const m of text.matchAll(/[a-z]+/g)) {
    const w = m[0];
    if (ID_WORDS.has(w) && !found.includes(w)) found.push(w);
  }
  return found;
}

export type LanguageFlag = { index: number; words: string[]; excerpt: string };

/** Paragraf yang memuat bahasa Indonesia (≥2 kata fungsi berbeda). index = 0-based. */
export function findIndonesian(paragraphs: string[]): LanguageFlag[] {
  return paragraphs.flatMap((p, index) => {
    const words = indonesianWords(p);
    if (words.length < 2) return [];
    // Kutip kalimat/dialog yang memuat kata pertama supaya penulis langsung melihatnya.
    const at = p.search(new RegExp(`\\b${words[0]}\\b`));
    const start = Math.max(0, p.lastIndexOf('"', at) >= 0 ? p.lastIndexOf('"', at) : at - 40);
    return [{ index, words, excerpt: p.slice(start, start + 140).trim() }];
  });
}

/** Judul chapter berbahasa Indonesia (satu kata fungsi sudah cukup: judul pendek). */
export function titleIsIndonesian(title: string): boolean {
  const body = title.replace(/^Chapter\s+\d+\s*:?\s*/i, "");
  return indonesianWords(body).length >= 1;
}

/**
 * Catatan wajib (kategori LANGUAGE) untuk paragraf berbahasa Indonesia, digabung dengan catatan AI.
 * Catatan gaya bahasa dari AI untuk paragraf yang sama dibuang supaya tidak dobel.
 */
export function withLanguageNotes(notes: ReviewNote[], paragraphs: string[]): ReviewNote[] {
  const flags = findIndonesian(paragraphs);
  if (!flags.length) return notes;
  const flagged = new Set(flags.map((f) => f.index + 1));
  const local: ReviewNote[] = flags.map((f) => ({
    paragraph: f.index + 1,
    category: "LANGUAGE",
    severity: "high",
    issue: `Paragraf ini memuat bahasa Indonesia (${f.words.slice(0, 4).join(", ")}): "${f.excerpt}"`,
    suggestion:
      "Terjemahkan semua teks non-Inggris di paragraf ini, termasuk dialog, ke bahasa Inggris dengan suara tokoh yang sama. Jangan ubah isi lainnya.",
    selected: true,
    quote: paragraphs[f.index].slice(0, 160),
  }));
  const rest = notes.filter((n) => !(n.category === "PROSE" && n.paragraph !== null && flagged.has(n.paragraph)));
  return [...local, ...rest];
}

/** Gerbang keras Final: teks non-Inggris di judul atau prosa. null = aman. */
export function languageProblem(title: string, paragraphs: string[]): string | null {
  const flags = findIndonesian(paragraphs);
  const badTitle = titleIsIndonesian(title);
  if (!flags.length && !badTitle) return null;
  const parts = [
    badTitle ? "judul chapter" : "",
    flags.length ? `paragraf ${flags.map((f) => f.index + 1).slice(0, 6).join(", ")}${flags.length > 6 ? ", …" : ""}` : "",
  ].filter(Boolean);
  return `Masih ada bahasa Indonesia di ${parts.join(" dan ")}. Terjemahkan ke bahasa Inggris dulu (di Review Kamu, atau minta Revisi AI) sebelum Final.`;
}
