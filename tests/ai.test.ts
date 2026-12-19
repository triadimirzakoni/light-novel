// Test logika AI tanpa memanggil Gemini: pemisah POV, urutan catatan review, fakta permanen.
process.env.AI_FAKE = "1";
import { test } from "node:test";
import assert from "node:assert/strict";
import { limitFacts, orderNotes, splitPov } from "@/lib/ai/gemini-server";
import type { ReviewNote } from "@/lib/story/types";

test("splitPov memisahkan baris POV dari draf", () => {
  assert.deepEqual(splitPov("POV: Kael\nKael lari."), { pov: "Kael", draft: "Kael lari." });
  assert.deepEqual(splitPov("POV: Kael. Kael lari ke gerbang.\nPintu runtuh."), {
    pov: "Kael",
    draft: "Kael lari ke gerbang.\nPintu runtuh.",
  });
  assert.equal(splitPov("POV: Dr. Voss\nIa menunggu.").pov, "Dr. Voss");
  assert.equal(splitPov("Tanpa POV.").pov, "");
});

const note = (category: ReviewNote["category"], severity: ReviewNote["severity"]): ReviewNote => ({
  paragraph: 1,
  category,
  severity,
  issue: `${category} ${severity}`,
  suggestion: "",
  selected: true,
});

test("orderNotes: masalah cerita dulu, maks 8 catatan, gaya bahasa maks 3", () => {
  const notes = [
    ...Array.from({ length: 5 }, () => note("PROSE", "high")),
    note("PACING", "medium"),
    note("LORE", "medium"),
    note("POV_LEAK", "high"),
    note("CONTINUITY", "low"),
  ];
  const out = orderNotes(notes);
  assert.equal(out.length, 7);
  assert.equal(out[0].category, "POV_LEAK");
  assert.equal(out.filter((n) => n.category === "PROSE").length, 3);
  assert.ok(out.findIndex((n) => n.category === "CONTINUITY") < out.findIndex((n) => n.category === "PROSE"));
  assert.equal(orderNotes(Array.from({ length: 12 }, () => note("OOC", "high"))).length, 8);
});

test("limitFacts: fakta permanen tidak hilang dan tidak ikut jatah 20", () => {
  const previous = ["[PERMANEN] Tangan kiri Kael putus.", "[POSISI] Kael di gerbang."];
  const facts = Array.from({ length: 25 }, (_, i) => `[POSISI] fakta ${i}`);
  const out = limitFacts(facts, previous);
  assert.equal(out[0], "[PERMANEN] Tangan kiri Kael putus.");
  assert.equal(out.length, 21);
});
