// Pemeriksa naskah tanpa AI. Naskah lengkap (docs/naskah, tidak ikut ke GitHub) dipakai bila ada.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { findIndonesian, languageProblem, titleIsIndonesian, withLanguageNotes } from "@/lib/story/checks";
import { publishProblems } from "@/lib/text";

const naskah = (file: string) =>
  readFileSync(`docs/naskah/${file}`, "utf8")
    .split("=== CATATAN REVIEW")[0]
    .split(/\n+/)
    .map((p) => p.trim())
    .filter((p) => p && !p.startsWith("==="));
const hasNaskah = existsSync("docs/naskah/ch1-5.txt") && existsSync("docs/naskah/ch6.txt");

test("dialog Indonesia di prosa Inggris tertangkap, prosa Inggris biasa tidak", () => {
  const paragraphs = [
    "Julian spat a thick glob of bile onto the cracked stone.",
    '"Lantai ini akan segera penuh dengan kotoran hitam itu, Hunter," the robed youth said.',
    "Dan stared at Ada across the bridge, and the fog did not move.",
  ];
  const flags = findIndonesian(paragraphs);
  assert.deepEqual(flags.map((f) => f.index), [1]);
  assert.match(flags[0].excerpt, /^"Lantai ini/);
});

test("judul Indonesia tertangkap, judul Inggris tidak", () => {
  assert.equal(titleIsIndonesian("Dinding Besi dan Darah Hitam"), true);
  assert.equal(titleIsIndonesian("Chapter 6: Iron Ribs"), false);
  assert.equal(titleIsIndonesian("Chapter 3: Echoes Across The Dream"), false);
  assert.match(languageProblem("Dinding Besi dan Darah Hitam", ["Fine English."]) ?? "", /judul chapter/);
  assert.equal(languageProblem("Chapter 6: Iron Ribs", ["Fine English."]), null);
});

test("catatan LANGUAGE wajib menggantikan catatan gaya untuk paragraf yang sama", () => {
  const notes = withLanguageNotes(
    [
      { paragraph: 2, category: "PROSE", severity: "medium", issue: "dialog Indonesia", suggestion: "", selected: true },
      { paragraph: 1, category: "POV_LEAK", severity: "high", issue: "nama", suggestion: "", selected: true },
    ],
    ["Fine English prose here.", '"Sebaiknya kau cepat, ini tidak aman," he said.'],
  );
  assert.deepEqual(notes.map((n) => n.category), ["LANGUAGE", "POV_LEAK"]);
  assert.equal(notes[0].severity, "high");
});

test("teks terbit dengan bahasa Indonesia diberi peringatan", () => {
  assert.ok(publishProblems("Chapter 6: Iron Ribs\n\n\"Sebaiknya kau cepat, ini tidak aman.\"\n").some((p) => /Indonesia/.test(p)));
  assert.equal(publishProblems("Chapter 6: Iron Ribs\n\nHe ran.\n").length, 0);
});

test("naskah asli: ch1-5 bersih (0 tanda palsu), ch6 menandai dialog Indonesia", { skip: !hasNaskah }, () => {
  assert.equal(findIndonesian(naskah("ch1-5.txt")).length, 0);
  const ch6 = findIndonesian(naskah("ch6.txt"));
  assert.equal(ch6.length, 1);
  assert.match(ch6[0].excerpt, /Lantai ini/);
});

test("adegan yang mengulang adegan sebelumnya tertangkap (kemiripan atau dialog sama)", async () => {
  const { sceneOverlap, findRepeats } = await import("@/lib/story/checks");
  const previous = [
    "The interior of the iron carriage was a hollowed-out ribcage of rot, its benches split and furred with grey mould.",
    '"That black filth will cover this floor soon enough, hunter," the robed youth said.',
  ];
  const next = [
    "Inside, the iron carriage was a hollowed-out ribcage of rot, the benches split and furred with grey mould and dust.",
    '"That black filth will cover this floor soon enough, hunter," he repeated.',
    "Something heavy landed on the roof.",
  ];
  assert.deepEqual(sceneOverlap(previous, next).map((h) => h.next), [0, 1]);
  const chapter = [...previous, "Julian ran.", "Kael swung.", "Elara hid.", ...next];
  const blocks = findRepeats(chapter);
  assert.equal(blocks.length, 1);
  assert.deepEqual([blocks[0].from, blocks[0].to], [5, 6]);
});

test("naskah asli: tidak ada blok ganda palsu di ch1 dan ch3-5; ch6 sebelum revisi tertangkap", { skip: !hasNaskah }, async () => {
  const { findRepeats } = await import("@/lib/story/checks");
  const all = readFileSync("docs/naskah/ch1-5.txt", "utf8").split(/(?==== Chapter)/);
  const load = (s: string) => s.split(/\n+/).map((p) => p.trim()).filter((p) => p && !p.startsWith("==="));
  for (const i of [0, 2, 3, 4]) assert.equal(findRepeats(load(all[i])).length, 0, `chapter ${i + 1}`);
  const before = load(readFileSync("docs/naskah/ch6.txt", "utf8").split("=== CHAPTER 6 SEBELUM REVISI AI ===")[1]);
  assert.ok(findRepeats(before).length >= 1);
});

test("kata modern tertangkap; naskah penulis ch1-5 bersih", async () => {
  const { findModernWords, quotedSentence } = await import("@/lib/story/checks");
  assert.deepEqual(findModernWords(["The iron bus groaned.", "Julian ran."]), [{ index: 0, words: ["bus"] }]);
  assert.equal(
    quotedSentence('Narator memakai "entirely too fast for a mere scholar" padahal belum tahu.'),
    "entirely too fast for a mere scholar",
  );
  assert.equal(quotedSentence("Tanpa kutipan."), null);
  if (!hasNaskah) return;
  const load = (s: string) => s.split(/\n+/).map((p) => p.trim()).filter((p) => p && !p.startsWith("==="));
  for (const c of readFileSync("docs/naskah/ch1-5.txt", "utf8").split(/(?==== Chapter)/)) {
    assert.deepEqual(findModernWords(load(c)), []);
  }
});
