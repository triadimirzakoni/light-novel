// Status catatan review: yang sudah diterapkan tidak terkirim lagi dan tidak membuat review basi.
import { test } from "node:test";
import assert from "node:assert/strict";
import { isReviewStale, markApplied } from "@/lib/story/review";
import type { ReviewNote, ReviewState } from "@/lib/story/types";

const note = (issue: string, quote: string, selected = true): ReviewNote => ({
  paragraph: 1,
  category: "CONTINUITY",
  severity: "high",
  issue,
  suggestion: "",
  selected,
  quote,
});

test("markApplied melepas centang catatan yang diterapkan", () => {
  const review: ReviewState = { notes: [note("hapus P67-P83", "The interior"), note("gaya", "Lantai ini", true)], extra: "" };
  const next = markApplied(review, ["hapus P67-P83"]);
  assert.equal(next.notes[0].selected, false);
  assert.equal(next.notes[0].applied, true);
  assert.equal(next.notes[1].selected, true);
  assert.equal(next.notes[1].applied, undefined);
});

test("review tidak basi hanya karena paragraf catatan yang sudah diterapkan berubah", () => {
  const review = markApplied({ notes: [note("a", "Old sentence that was fixed")], extra: "" }, ["a"]);
  assert.equal(isReviewStale(review, ["New sentence after revision"]), false);
  const pending: ReviewState = { notes: [note("b", "Paragraph that the author rewrote")], extra: "" };
  assert.equal(isReviewStale(pending, ["Something else entirely"]), true);
  assert.equal(isReviewStale(pending, ["Paragraph that the author rewrote, still here"]), false);
});
