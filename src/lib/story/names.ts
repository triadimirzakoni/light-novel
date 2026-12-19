// src/lib/story/names.ts
// Buku nama per POV: nama tokoh yang sudah didengar tokoh POV, dan sebutan tetap untuk yang belum.
// Murni (tanpa database) supaya bisa dites; datanya disiapkan di server (context.ts).
import type { ReviewNote } from "./types";

/** "JULIAN VANCE (main POV)" -> "Julian". */
export function firstName(name: string): string {
  const w = name.replace(/\(.*?\)/g, "").trim().split(/\s+/)[0] ?? "";
  return w ? w[0].toUpperCase() + w.slice(1).toLowerCase() : "";
}

/**
 * Sebutan tetap sebelum namanya dikenal POV, dari baris profil tokoh di Lore:
 * "Sebutan: the armored knight". null bila belum diisi.
 */
export function parseLabel(profile: string): string | null {
  const m = profile.match(/^\s*(?:Sebutan|Label)[^:\n]*:\s*(.+)$/im);
  return m ? m[1].trim().replace(/^["“]|["”]$/g, "") : null;
}

const quoted = (text: string) => [...text.matchAll(/["“]([^"”]*)["”]/g)].map((m) => m[1]).join(" \n ");
const narration = (text: string) => text.replace(/["“][^"”]*["”]/g, " ");
const has = (text: string, name: string) => new RegExp(`\\b${name}\\b`).test(text);

/** Nama yang diucapkan dalam dialog (di dalam tanda kutip) di sebuah teks. */
export function spokenNames(text: string, names: string[]): string[] {
  const q = quoted(text);
  return names.filter((n) => has(q, n));
}

export type NameLeak = { name: string; paragraphs: number[] };

/**
 * Nama yang disebut narator sebelum POV mengenalnya. Nama jadi dikenal begitu diucapkan dalam dialog
 * di chapter ini. paragraphs = 0-based.
 */
export function findNameLeaks(paragraphs: string[], names: string[], known: Iterable<string>): NameLeak[] {
  const knownSet = new Set(known);
  const leaks = new Map<string, number[]>();
  paragraphs.forEach((p, i) => {
    for (const name of names) {
      if (knownSet.has(name)) continue;
      // Diucapkan di paragraf ini: sejak di sini nama itu dikenal (narasi di paragraf yang sama juga boleh).
      if (has(quoted(p), name)) {
        knownSet.add(name);
        continue;
      }
      if (has(narration(p), name)) leaks.set(name, [...(leaks.get(name) ?? []), i]);
    }
  });
  return [...leaks.entries()].map(([name, ps]) => ({ name, paragraphs: ps }));
}

/** Catatan Bocor POV satu per nama, berlaku untuk semua paragraf yang disebut. */
export function nameLeakNotes(
  leaks: NameLeak[],
  pov: string,
  labels: Record<string, string | null>,
  paragraphs: string[],
): ReviewNote[] {
  return leaks.map((l) => {
    const list = l.paragraphs.map((i) => `P${i + 1}`);
    const label = labels[l.name];
    return {
      paragraph: l.paragraphs[0] + 1,
      category: "POV_LEAK",
      severity: "high",
      issue: `Narator menyebut "${l.name}" ${l.paragraphs.length}× (${list.join(", ")}) padahal ${pov} belum pernah mendengar nama itu.`,
      suggestion: `Di paragraf ${list.join(", ")} saja: ganti "${l.name}" dengan ${
        label ? `"${label}"` : `satu sebutan tetap dari apa yang dilihat ${pov}`
      } untuk penyebutan pertama, lalu he/she/they; jangan ulangi sebutannya terlalu sering. Biarkan dialog apa adanya. Atau, bila ceritanya cocok, tambahkan momen nama itu diucapkan dalam dialog.`,
      selected: true,
      quote: paragraphs[l.paragraphs[0]].slice(0, 160),
      name: l.name,
    };
  });
}

/** Ganti "(Lyra)" di beat usulan: nama dalam kurung untuk tokoh yang belum dikenal membuat Forge membocorkannya. */
export function stripBracketNames(beat: string, names: string[]): string {
  return names.reduce((s, n) => s.replace(new RegExp(`\\s*\\(${n}\\)`, "g"), ""), beat);
}

/** Baris "POV: <nama>" di awal adegan (dari usulan AI atau ditulis penulis) jadi aturan POV eksplisit. */
const POV_LINE = /^\s*POV:[ \t]*([^\n]{1,80})\n?/i;

/** Pisahkan baris "POV: <nama>" dari draf: nama jadi aturan POV, barisnya tidak ikut dikirim sebagai isi adegan. */
export function splitPov(draft: string): { pov: string; draft: string } {
  const m = draft.match(POV_LINE);
  if (!m) return { pov: "", draft };
  // "POV: Kael. Kael lari…" (satu baris): nama = sebelum titik pertama yang diikuti spasi.
  // Gelar seperti "Dr. Voss" tidak dipotong: hanya dipisah bila sisa baris berupa kalimat (3+ kata).
  const line = m[1].trim();
  const cut = line.search(/\.\s/);
  const after = cut > 0 ? line.slice(cut + 1).trim() : "";
  const split = after.split(/\s+/).length >= 3;
  const name = (split ? line.slice(0, cut) : line).replace(/\.$/, "").trim();
  const rest = split ? after : "";
  return { pov: name, draft: (rest ? rest + "\n" : "") + draft.slice(m[0].length) };
}
