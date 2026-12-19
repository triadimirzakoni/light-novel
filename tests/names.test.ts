// Buku nama POV (tanpa database).
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { findNameLeaks, firstName, nameLeakNotes, parseLabel, spokenNames, stripBracketNames } from "@/lib/story/names";

test("nama depan dan sebutan dari Lore", () => {
  assert.equal(firstName("JULIAN VANCE (main POV)"), "Julian");
  assert.equal(parseLabel("Angkuh.\nSebutan: the armored knight\nLain."), "the armored knight");
  assert.equal(parseLabel("Tanpa sebutan."), null);
});

test("nama di narasi sebelum diucapkan = bocor; setelah diucapkan dalam dialog = dikenal", () => {
  const paragraphs = [
    "Kael raised his shield.",
    '"Kael, hold the line!" the girl shouted.',
    "Kael held. Lyra did not move.",
  ];
  const leaks = findNameLeaks(paragraphs, ["Kael", "Lyra"], []);
  assert.deepEqual(leaks, [
    { name: "Kael", paragraphs: [0] },
    { name: "Lyra", paragraphs: [2] },
  ]);
  assert.deepEqual(findNameLeaks(paragraphs, ["Kael", "Lyra"], ["Kael", "Lyra"]), []);
  assert.deepEqual(spokenNames(paragraphs.join("\n"), ["Kael", "Lyra"]), ["Kael"]);
  const notes = nameLeakNotes(leaks, "Julian", { Kael: "the armored knight", Lyra: null }, paragraphs);
  assert.equal(notes[0].name, "Kael");
  assert.match(notes[0].suggestion, /the armored knight/);
});

test("nama dalam kurung dibuang dari beat usulan", () => {
  assert.equal(stripBracketNames("Gadis bergaun beludru (Lyra) menunjuk.", ["Lyra"]), "Gadis bergaun beludru menunjuk.");
});

const hasNaskah = existsSync("docs/naskah/ch1-5.txt") && existsSync("docs/naskah/ch6.txt");
test("naskah asli: POV Julian bersih di ch1, ch2, ch4, ch5; ch6 menandai Kael, Sebastian, Elara, Lyra", { skip: !hasNaskah }, () => {
  const load = (s: string) => s.split(/\n+/).map((p) => p.trim()).filter((p) => p && !p.startsWith("==="));
  const names = ["Elara", "Lyra", "Sebastian", "Kael"];
  const chs = readFileSync("docs/naskah/ch1-5.txt", "utf8").split(/(?==== Chapter)/).map(load);
  const known = new Set<string>();
  chs.forEach((p, i) => {
    // Chapter 3 memakai POV tiap tokoh bergantian (buku nama dilewati untuk chapter multi-POV).
    if (i !== 2) assert.equal(findNameLeaks(p, names, known).length, 0, `chapter ${i + 1}`);
    spokenNames(p.join("\n"), names).forEach((n) => known.add(n));
  });
  const ch6 = load(readFileSync("docs/naskah/ch6.txt", "utf8").split("=== CATATAN REVIEW")[0]);
  assert.deepEqual(findNameLeaks(ch6, names, known).map((l) => l.name).sort(), ["Elara", "Kael", "Lyra", "Sebastian"]);
});
