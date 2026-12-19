import { test } from "node:test";
import assert from "node:assert/strict";
import { anchorOf, applyPatch } from "@/lib/story/patch";

const html = "<p>Julian ran across the <em>broken</em> bridge without looking back.</p><p>\"Sebaiknya kau cepat,\" the youth said quietly to him.</p><p>The fog swallowed them both.</p>";
const p2 = '"Sebaiknya kau cepat," the youth said quietly to him.';

test("anchor cocok: hanya paragraf itu yang berubah, format paragraf lain utuh", () => {
  const r = applyPatch(html, [{ paragraph: 2, anchor: anchorOf(p2), replacement: '"You had better hurry," the youth said quietly to him.' }], [2]);
  assert.ok(r.ok);
  assert.match(r.html, /<em>broken<\/em>/);
  assert.match(r.html, /You had better hurry/);
  assert.deepEqual(r.changed, [2]);
});

test("anchor tidak cocok: seluruh patch ditolak", () => {
  const r = applyPatch(html, [{ paragraph: 2, anchor: "the fog swallowed them both", replacement: "Something else entirely here." }], [2]);
  assert.equal(r.ok, false);
});

test("paragraf di luar daftar dan percobaan hapus ditolak", () => {
  assert.equal(applyPatch(html, [{ paragraph: 3, anchor: "The fog swallowed them", replacement: "New fog." }], [2]).ok, false);
  assert.equal(applyPatch(html, [{ paragraph: 2, anchor: anchorOf(p2), replacement: "" }], [2]).ok, false);
});
