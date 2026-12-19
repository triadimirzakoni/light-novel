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
