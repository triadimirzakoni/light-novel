// Test fungsi teks: validator stream, pengaman revisi, teks terbit.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  changedParagraphRatio,
  htmlToParagraphs,
  publishProblems,
  textToHtml,
  toPublishText,
  validateForgeStream,
  validateRevisionStream,
} from "@/lib/text";

const tenParagraphs = Array.from({ length: 10 }, (_, i) => `<p>Paragraf ${i} asli.</p>`).join("");

test("textToHtml membungkus baris jadi paragraf dan membuang tag berbahaya", () => {
  assert.equal(textToHtml("Satu\n\nDua *miring*"), "<p>Satu</p><p>Dua <em>miring</em></p>");
  assert.equal(textToHtml('<p onclick="x">Hai</p><script>alert(1)</script>'), "<p>Hai</p>");
});

test("validateForgeStream menolak error AI dan hasil terlalu pendek", () => {
  assert.equal(validateForgeStream("Halo [ERROR: gagal]").ok, false);
  assert.equal(validateForgeStream("terlalu pendek").ok, false);
  assert.equal(validateForgeStream(Array.from({ length: 40 }, () => "kata").join(" ")).ok, true);
});

test("validateRevisionStream menolak revisi yang menyusut lebih dari separuh", () => {
  const r = validateRevisionStream("Paragraf 0 asli.", tenParagraphs);
  assert.equal(r.ok, false);
});

test("pengaman revisi: banyak paragraf berubah dengan sedikit catatan memberi peringatan", () => {
  const raw = Array.from({ length: 10 }, (_, i) => (i < 5 ? `Paragraf ${i} diubah.` : `Paragraf ${i} asli.`)).join("\n\n");
  const r = validateRevisionStream(raw, tenParagraphs, 2);
  assert.ok(r.ok && r.warning?.includes("50% paragraf"));
  const noNotes = validateRevisionStream(raw, tenParagraphs, 0);
  assert.ok(noNotes.ok && !noNotes.warning);
});

test("pengaman revisi tidak berlaku untuk chapter pendek", () => {
  assert.equal(changedParagraphRatio("<p>A.</p><p>B.</p>", "<p>A!</p><p>B!</p>"), 0);
});

test("teks terbit polos dan masalahnya terdeteksi", () => {
  const text = toPublishText("Chapter 1: Kabut", "<p>Satu <em>dua</em>.</p><p>Tiga.</p>");
  assert.equal(text, "Chapter 1: Kabut\n\nSatu dua.\n\nTiga.\n");
  assert.deepEqual(publishProblems(text), []);
  assert.equal(publishProblems("POV: Kael\nIsi").length, 1);
  assert.equal(htmlToParagraphs("<p>a</p><p></p><p>b</p>").length, 2);
});
