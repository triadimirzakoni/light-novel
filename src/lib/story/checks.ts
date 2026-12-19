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

// ---------- Pengulangan adegan ----------

const words = (p: string) => p.toLowerCase().match(/[a-z']+/g) ?? [];

function trigrams(p: string): Set<string> {
  const w = words(p);
  const out = new Set<string>();
  for (let i = 0; i + 2 < w.length; i++) out.add(`${w[i]} ${w[i + 1]} ${w[i + 2]}`);
  return out;
}

function similarity(a: Set<string>, b: Set<string>): number {
  if (!a.size || !b.size) return 0;
  let shared = 0;
  for (const g of a) if (b.has(g)) shared++;
  return shared / Math.min(a.size, b.size);
}

const MIN_WORDS = 12;
const SIMILAR = 0.5;

/** Dialog (isi tanda kutip) minimal 5 kata, dinormalkan, untuk mendeteksi baris yang diucapkan dua kali. */
function dialogLines(p: string): string[] {
  return [...p.matchAll(/["“]([^"”]+)["”]/g)].map((m) => words(m[1]).join(" ")).filter((d) => d.split(" ").length >= 5);
}

/** Paragraf di `next` yang mengulang paragraf di `previous` (kemiripan 3-kata ≥0,5 atau dialog yang sama persis). */
export function sceneOverlap(previous: string[], next: string[]): { next: number; previous: number }[] {
  const prevGrams = previous.map((p) => (words(p).length >= MIN_WORDS ? trigrams(p) : new Set<string>()));
  const prevDialog = new Map<string, number>();
  previous.forEach((p, i) => dialogLines(p).forEach((d) => prevDialog.set(d, i)));
  const hits: { next: number; previous: number }[] = [];
  next.forEach((p, j) => {
    const dup = dialogLines(p).find((d) => prevDialog.has(d));
    if (dup) return hits.push({ next: j, previous: prevDialog.get(dup)! });
    if (words(p).length < MIN_WORDS) return;
    const g = trigrams(p);
    const i = prevGrams.findIndex((pg) => similarity(g, pg) >= SIMILAR);
    if (i >= 0) hits.push({ next: j, previous: i });
  });
  return hits;
}

export type RepeatBlock = { from: number; to: number; sourceFrom: number; sourceTo: number };

/**
 * Blok paragraf yang mengulang bagian lebih awal di chapter yang sama (mis. Forge menulis adegan dua kali).
 * Indeks 0-based. Hanya melapor: penghapusan diputuskan penulis, karena blok ulangan bisa memuat
 * momen yang tidak ada di tempat lain.
 */
export function findRepeats(paragraphs: string[]): RepeatBlock[] {
  const blocks: RepeatBlock[] = [];
  for (let j = 1; j < paragraphs.length; j++) {
    // Bandingkan hanya dengan paragraf minimal 3 posisi sebelumnya (paragraf berdekatan wajar mirip).
    const hit = sceneOverlap(paragraphs.slice(0, Math.max(0, j - 2)), [paragraphs[j]])[0];
    if (!hit) continue;
    const last = blocks[blocks.length - 1];
    if (last && j - last.to <= 2) {
      last.to = j;
      last.sourceTo = Math.max(last.sourceTo, hit.previous);
    } else {
      blocks.push({ from: j, to: j, sourceFrom: hit.previous, sourceTo: hit.previous });
    }
  }
  return blocks;
}

// ---------- Kata yang terlalu sering ----------

const COMMON = new Set(
  "the and that with from into their there then than this those these what when where which while would could should about above after again against before being below between both down during each further have having here more most once only other over same some such through under until very were your yours just like still back around away even though without his her him she they them its it's was had not but for are you all out off one two three eyes face hand hands head voice breath body feet side moment something nothing every another across toward towards against along behind beneath because began never ever upon only said asked through didn't couldn't wasn't wouldn't doesn't hadn't sound bridge stone metal carriage".split(
    " ",
  ),
);

/** Kata isi (≥5 huruf, bukan nama) yang muncul ≥ min kali di satu chapter, terbanyak dulu. */
export function overusedWords(paragraphs: string[], min = 6): { word: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const p of paragraphs) {
    for (const m of p.matchAll(/\b[a-z][a-z-]{4,}\b/g)) {
      const w = m[0];
      if (COMMON.has(w)) continue;
      counts.set(w, (counts.get(w) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .filter(([, c]) => c >= min)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([word, count]) => ({ word, count }));
}

/** Semua catatan lokal: bahasa (wajib, ikut revisi), pengulangan dan kata berulang (untuk penulis). */
export function withLocalNotes(notes: ReviewNote[], paragraphs: string[]): ReviewNote[] {
  const repeats: ReviewNote[] = findRepeats(paragraphs).map((b) => ({
    paragraph: b.from + 1,
    category: "CONTINUITY",
    severity: "high",
    issue: `Paragraf ${b.from + 1}–${b.to + 1} mengulang kejadian di paragraf ${b.sourceFrom + 1}–${b.sourceTo + 1} (adegan tertulis dua kali).`,
    suggestion:
      "Bandingkan kedua blok. Pindahkan kalimat atau dialog yang hanya ada di blok ulangan ke blok pertama, lalu hapus ulangannya. Tidak diubah otomatis.",
    // Penghapusan diputuskan penulis: tidak ikut revisi otomatis.
    selected: false,
    quote: paragraphs[b.from].slice(0, 160),
  }));
  const overused = overusedWords(paragraphs);
  const style: ReviewNote[] = overused.length
    ? [
        {
          paragraph: null,
          category: "PROSE",
          severity: "low",
          issue: `Kata yang sering diulang di chapter ini: ${overused.map((o) => `${o.word}… ${o.count}×`).join(", ")}.`,
          suggestion: "Opsional: ganti sebagian dengan detail lain atau hapus. Tidak diubah otomatis.",
          selected: false,
        },
      ]
    : [];
  return [...withLanguageNotes(notes, paragraphs), ...repeats, ...style];
}

// ---------- Kata modern di dunia abad pertengahan ----------

/** Kata yang tidak dikenal tokoh POV (dunia setingkat abad pertengahan). */
export const MODERN_WORDS = [
  // Kata seperti "seconds" atau "adrenaline" sengaja tidak masuk: dipakai penulis sendiri di ch1-5.
  "bus", "buses", "car", "cars", "bumper", "bumpers", "asphalt", "concrete", "plastic", "foam",
  "engine", "engines", "battery", "batteries", "x-ray", "radio", "phone", "phones", "retina", "retinas",
];

/** Paragraf (0-based) yang memakai kata modern, beserta katanya. Hanya narasi dan dialog biasa, huruf kecil. */
export function findModernWords(paragraphs: string[]): { index: number; words: string[] }[] {
  const re = new RegExp(`\\b(${MODERN_WORDS.join("|")})\\b`, "gi");
  return paragraphs.flatMap((p, index) => {
    const words = [...new Set([...p.matchAll(re)].map((m) => m[1].toLowerCase()))];
    return words.length ? [{ index, words }] : [];
  });
}

/** Kalimat yang dikutip di catatan review ("…"), minimal 20 huruf; null bila tidak ada. */
export function quotedSentence(issue: string): string | null {
  const m = [...issue.matchAll(/["“]([^"”]{20,})["”]/g)].map((x) => x[1].trim());
  return m.length ? m.sort((a, b) => b.length - a.length)[0] : null;
}
