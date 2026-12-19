// src/lib/text.ts
import { languageProblem } from "@/lib/story/checks";
// Utilitas teks prosa: konversi keluaran AI ke HTML yang aman, dan sebaliknya.

const ALLOWED_TAGS = new Set(["p", "em", "strong", "br", "h1", "h2", "h3", "h4", "blockquote", "ul", "ol", "li", "hr", "code", "pre", "i", "b"]);

export function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** Hanya menyisakan tag format dasar tanpa atribut. */
export function sanitizeHtml(html: string): string {
  return html
    .replace(/<(script|style|iframe|object|embed)[\s\S]*?<\/\1>/gi, "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<\/?([a-zA-Z0-9]+)(?:\s[^>]*)?\/?>/g, (m, tag: string) => {
      const t = tag.toLowerCase();
      if (!ALLOWED_TAGS.has(t)) return "";
      if (t === "br" || t === "hr") return `<${t}>`;
      return m.startsWith("</") ? `</${t}>` : `<${t}>`;
    });
}

function inlineMarkdown(escaped: string): string {
  return escaped
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[^*])\*(?!\s)(.+?)(?<!\s)\*(?!\*)/g, "$1<em>$2</em>")
    .replace(/(^|\W)_(?!\s)(.+?)(?<!\s)_(?=\W|$)/g, "$1<em>$2</em>");
}

/** Keluaran AI (teks biasa/markdown ringan atau HTML) menjadi HTML paragraf yang aman. */
export function textToHtml(text: string): string {
  const t = text.replace(/^\s*```[a-z]*\s*$/gim, "").trim();
  if (!t) return "";
  if (/<(p|h[1-6]|blockquote|ul|ol)[\s>]/i.test(t)) return sanitizeHtml(t);
  return t
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => `<p>${inlineMarkdown(escapeHtml(l))}</p>`)
    .join("");
}

function decodeEntities(s: string): string {
  return s
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&");
}

/** HTML menjadi daftar paragraf teks biasa (untuk diberi nomor saat review). */
export function htmlToParagraphs(html: string): string[] {
  return html
    .split(/<\/(?:p|h[1-6]|li|blockquote)>|<br\s*\/?>/i)
    .map((chunk) => decodeEntities(chunk.replace(/<[^>]+>/g, "")).trim())
    .filter(Boolean);
}

export function htmlToText(html: string): string {
  return htmlToParagraphs(html).join("\n\n");
}

export function countWords(html: string): number {
  const t = htmlToText(html);
  return t ? t.split(/\s+/).length : 0;
}

/** Validasi hasil stream Forge: tolak bila ada [ERROR: atau kurang dari 30 kata setelah strip HTML. */
export function validateForgeStream(
  raw: string,
): { ok: true; html: string; words: number } | { ok: false; error: string } {
  if (!raw.trim() || raw.includes("[ERROR:")) {
    return { ok: false, error: "Hasil Forge terputus atau mengandung error AI. Prosa lama tidak diubah." };
  }
  const html = textToHtml(raw);
  const words = countWords(html);
  if (words < 30) {
    return { ok: false, error: `Hasil Forge terlalu pendek (${words} kata, minimal 30 kata). Prosa lama tidak diubah.` };
  }
  return { ok: true, html, words };
}

/**
 * Validasi hasil stream Revisi: tolak keras bila ada [ERROR: atau menyusut >50%.
 * Bila menyusut 25-50%, tetap simpan dengan peringatan.
 */
/** Bagian paragraf hasil revisi yang tidak ada (persis) di naskah asli, 0..1. */
export function changedParagraphRatio(beforeHtml: string, afterHtml: string): number {
  const norm = (p: string) => p.replace(/\s+/g, " ").trim();
  const before = new Set(htmlToParagraphs(beforeHtml).map(norm));
  const after = htmlToParagraphs(afterHtml).map(norm);
  // Chapter sangat pendek: memecah satu paragraf saja sudah terlihat "banyak berubah".
  if (after.length < MIN_PARAGRAPHS_FOR_GUARD) return 0;
  return after.filter((p) => !before.has(p)).length / after.length;
}

/** Revisi terarah dengan sedikit catatan seharusnya tidak mengubah sebagian besar paragraf. */
const FEW_NOTES = 5;
const MIN_PARAGRAPHS_FOR_GUARD = 8;
const MAX_CHANGED_FOR_FEW_NOTES = 0.35;

export function validateRevisionStream(
  raw: string,
  originalHtml: string,
  noteCount = 0,
): { ok: true; html: string; words: number; warning?: string } | { ok: false; error: string } {
  if (!raw.trim() || raw.includes("[ERROR:")) {
    return { ok: false, error: "Hasil revisi terputus atau mengandung error AI. Prosa lama tidak diubah." };
  }
  const html = textToHtml(raw);
  const words = countWords(html);
  if (words === 0) {
    return { ok: false, error: "Hasil revisi kosong. Prosa lama tidak diubah." };
  }
  const warnings: string[] = [];
  const origWords = countWords(originalHtml);
  if (origWords > 0) {
    const ratio = words / origWords;
    if (ratio < 0.5) {
      const pct = Math.round((1 - ratio) * 100);
      return {
        ok: false,
        error: `Hasil revisi menyusut ${pct}% (${words} dari ${origWords} kata). Ditolak agar naskah tidak terpotong.`,
      };
    }
    if (ratio < 0.75) {
      const pct = Math.round((1 - ratio) * 100);
      warnings.push(`Hasil revisi menyusut ${pct}% (${words} dari ${origWords} kata).`);
    }
  }
  if (noteCount > 0 && noteCount <= FEW_NOTES) {
    const changed = changedParagraphRatio(originalHtml, html);
    if (changed > MAX_CHANGED_FOR_FEW_NOTES) {
      warnings.push(
        `Revisi mengubah ${Math.round(changed * 100)}% paragraf padahal hanya ada ${noteCount} catatan; gaya tulisanmu mungkin ikut berubah.`,
      );
    }
  }
  return warnings.length
    ? { ok: true, html, words, warning: `${warnings.join(" ")} Periksa di mode bandingkan.` }
    : { ok: true, html, words };
}

/** Teks polos siap tempel ke Webnovel: judul, lalu paragraf dipisah baris kosong. */
export function toPublishText(title: string, html: string): string {
  return `${title.trim()}\n\n${htmlToText(html)}\n`;
}

/** Sisa yang tidak boleh ikut terbit (baris POV, penanda AI, tag). */
export function publishProblems(text: string): string[] {
  const problems: string[] = [];
  if (/^\s*POV:/im.test(text)) problems.push('Ada baris "POV:" di teks.');
  if (text.includes("[[CHANGES]]") || text.includes("[ERROR:")) problems.push("Ada penanda AI ([[CHANGES]] atau [ERROR]) di teks.");
  if (/<\/?[a-z][^>]*>/i.test(text)) problems.push("Ada sisa tag HTML di teks.");
  if (/\[(SCENE|POV|NEW BEAT|LATER SCENES)/i.test(text)) problems.push("Ada instruksi AI yang ikut tertulis.");
  const [title, ...body] = text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  const language = languageProblem(title ?? "", body);
  if (language) problems.push(language.replace(/ Terjemahkan.*$/, ""));
  return problems;
}
