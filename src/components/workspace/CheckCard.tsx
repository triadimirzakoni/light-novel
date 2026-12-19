"use client";

import { useMemo, useState } from "react";
import { Check, ChevronLeft, ChevronRight, ClipboardCheck, Loader2, Sparkles, X } from "lucide-react";
import { requestPatch } from "@/lib/ai/api-client";
import { findIndonesian, findModernWords, findRepeats, quotedSentence, titleIsIndonesian } from "@/lib/story/checks";
import { findNameLeaks } from "@/lib/story/names";
import { applyPatch, type PatchItem } from "@/lib/story/patch";
import type { ReviewState } from "@/lib/story/types";
import { htmlToParagraphs } from "@/lib/text";

type CheckItem = {
  key: string;
  title: string;
  detail?: string;
  /** 1-based. */
  paragraphs: number[];
  /** Bisa diperbaiki dengan revisi tambal. */
  fix?: PatchItem;
  /** Wajib beres sebelum Final. */
  blocking?: boolean;
};

const norm = (s: string) => s.replace(/\s+/g, " ").trim();

/** Semua yang masih perlu dicek penulis, dihitung ulang dari teks sekarang. */
export function collectChecks(title: string, prose: string, review: ReviewState | null): CheckItem[] {
  const paragraphs = htmlToParagraphs(prose);
  const items: CheckItem[] = [];
  if (titleIsIndonesian(title)) {
    items.push({ key: "title", title: "Judul chapter masih berbahasa Indonesia", detail: "Ganti judulnya di bagian atas halaman.", paragraphs: [], blocking: true });
  }
  const language = findIndonesian(paragraphs);
  if (language.length) {
    const ps = language.map((l) => l.index + 1);
    items.push({
      key: "language",
      title: `Bahasa Indonesia tertinggal di ${ps.length} paragraf`,
      detail: language.map((l) => `P${l.index + 1}: "${l.excerpt}"`).join(" · "),
      paragraphs: ps,
      blocking: true,
      fix: {
        paragraphs: ps,
        issue: "These paragraphs still contain Indonesian words or dialogue.",
        suggestion: "Translate every Indonesian word into natural English in the character's voice. Change nothing else.",
      },
    });
  }
  for (const b of findRepeats(paragraphs)) {
    items.push({
      key: `repeat-${b.from}`,
      title: `Paragraf ${b.from + 1}–${b.to + 1} mengulang paragraf ${b.sourceFrom + 1}–${b.sourceTo + 1}`,
      detail: "Adegan tertulis dua kali. Pindahkan bagian yang hanya ada di ulangan ke blok pertama, lalu hapus ulangannya.",
      paragraphs: Array.from({ length: b.to - b.from + 1 }, (_, i) => b.from + 1 + i),
    });
  }
  // Bocor nama dihitung ulang dari buku nama, untuk SEMUA nama: revisi bisa membuat bocor baru
  // (mis. nama dibuang dari dialog tapi narasi masih memakainya).
  const ledger = review?.ledger;
  if (ledger) {
    const known = [...ledger.known, ...(review?.knownNames ?? [])];
    for (const leak of findNameLeaks(paragraphs, ledger.names, known)) {
      const ps = leak.paragraphs.map((i) => i + 1);
      const label = ledger.labels[leak.name];
      const suggestion = `Di paragraf ${ps.join(", ")}: ganti "${leak.name}" dengan ${
        label ? `"${label}"` : `sebutan dari apa yang dilihat ${ledger.pov}`
      }, lalu he/she/they. Biarkan dialog apa adanya.`;
      items.push({
        key: `name-${leak.name}`,
        title: `"${leak.name}" disebut narator di ${ps.length} paragraf, padahal ${ledger.pov} belum pernah mendengar nama itu`,
        detail: suggestion,
        paragraphs: ps,
        fix: {
          paragraphs: ps,
          issue: `The narrator (limited POV of ${ledger.pov}) uses the name "${leak.name}", which ${ledger.pov} has not heard spoken yet.`,
          suggestion: `Replace "${leak.name}" in narration and thoughts with ${label ? `"${label}"` : "a short physical description"} or he/she. Do not change dialogue.`,
        },
      });
    }
  }
  const modern = findModernWords(paragraphs);
  if (modern.length) {
    const ps = modern.map((m) => m.index + 1);
    const words = [...new Set(modern.flatMap((m) => m.words))];
    items.push({
      key: "modern",
      title: `Kata modern di ${ps.length} paragraf: ${words.join(", ")}`,
      detail: "Tokoh POV hidup di dunia abad pertengahan. Ganti dengan cara mereka melihat benda itu.",
      paragraphs: ps,
      fix: {
        paragraphs: ps,
        issue: `Modern words the medieval POV would never use: ${words.join(", ")}.`,
        suggestion: 'Replace each with how a medieval character would see it (e.g. bus → "iron carriage", retinas → "eyes"). Change nothing else.',
      },
    });
  }
  for (const n of review?.notes ?? []) {
    if (n.category === "LANGUAGE") continue; // sudah dihitung ulang di atas
    if (n.name && ledger) continue; // sudah dihitung ulang dari buku nama
    if (n.name) {
      if ((review?.knownNames ?? []).includes(n.name)) continue;
      const leak = findNameLeaks(paragraphs, [n.name], [])[0];
      if (!leak) continue;
      const ps = leak.paragraphs.map((i) => i + 1);
      items.push({
        key: `name-${n.name}`,
        title: `"${n.name}" masih disebut narator di ${ps.length} paragraf`,
        detail: n.suggestion,
        paragraphs: ps,
        fix: { paragraphs: ps, issue: n.issue, suggestion: n.suggestion },
      });
      continue;
    }
    if (n.severity === "low") continue;
    // Sudah diterapkan: tampil lagi hanya bila kalimat yang dikutip di catatan masih ada persis.
    // (Awal paragraf tidak dipakai: revisi sering hanya mengubah ujung kalimat.)
    const quote = quotedSentence(n.issue);
    const found = quote ? paragraphs.findIndex((p) => norm(p).includes(norm(quote))) : -1;
    if (n.applied && found < 0) continue;
    if (!n.applied && n.selected) continue; // akan/sudah ikut revisi biasa
    const at = found >= 0 ? found + 1 : n.paragraph;
    items.push({
      key: `note-${n.category}-${n.issue.slice(0, 40)}`,
      title: n.issue,
      detail: n.applied ? `Sudah direvisi, tapi kalimatnya masih ada. ${n.suggestion}` : n.suggestion,
      paragraphs: at ? [at] : [],
      fix: at ? { paragraphs: [at], issue: n.issue, suggestion: n.suggestion } : undefined,
    });
  }
  return items;
}

/** Gulir editor ke paragraf ke-n (1-based) dan sorot sebentar. */
function jumpTo(root: HTMLElement | null, paragraph: number) {
  const blocks = [...(root?.querySelectorAll(".ProseMirror > *") ?? [])].filter((el) => el.textContent?.trim());
  const el = blocks[paragraph - 1] as HTMLElement | undefined;
  if (!el) return;
  el.scrollIntoView({ behavior: "smooth", block: "center" });
  el.classList.add("check-flash");
  setTimeout(() => el.classList.remove("check-flash"), 1800);
}

export function CheckCard({
  chapterId,
  title,
  prose,
  review,
  locked,
  warning,
  editorRoot,
  beforeFix,
  onFixed,
}: {
  chapterId: string;
  title: string;
  prose: string;
  review: ReviewState | null;
  locked: boolean;
  /** Pesan Autopilot (dulu banner merah). */
  warning?: string | null;
  editorRoot: () => HTMLElement | null;
  beforeFix: () => Promise<void>;
  onFixed: (html: string) => void;
}) {
  const all = useMemo(() => collectChecks(title, prose, review), [title, prose, review]);
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ key: string; text: string; ok: boolean } | null>(null);
  const [current, setCurrent] = useState(0);
  const items = all.filter((it) => it.blocking || !dismissed.has(it.key));
  const pos = items.length ? Math.min(current, items.length - 1) : 0;

  if (!items.length && !warning && !message) return null;

  const fix = async (it: CheckItem) => {
    if (!it.fix) return;
    setBusy(it.key);
    setMessage(null);
    await beforeFix();
    const res = await requestPatch(prose, chapterId, [it.fix]);
    if (res.error || !res.edits) {
      setBusy(null);
      return setMessage({ key: it.key, text: res.error ?? "Perbaikan AI gagal.", ok: false });
    }
    const patched = applyPatch(prose, res.edits, it.fix.paragraphs);
    setBusy(null);
    if (!patched.ok) return setMessage({ key: it.key, text: `${patched.error} Naskah tidak diubah.`, ok: false });
    onFixed(patched.html);
    // "Diterapkan" hanya bila pemeriksaan ulang lolos.
    const still = collectChecks(title, patched.html, review).some((x) => x.key === it.key);
    setMessage({
      key: it.key,
      text: still
        ? `Paragraf ${patched.changed.join(", ")} sudah diubah, tapi masalahnya masih terdeteksi. Cek manual.`
        : `Diterapkan ✓ (paragraf ${patched.changed.join(", ")})`,
      ok: !still,
    });
  };

  const jump = (it: CheckItem) => it.paragraphs[0] && jumpTo(editorRoot(), it.paragraphs[0]);

  return (
    <section className="rounded-xl border border-amber-800/60 bg-amber-950/20 p-3">
      <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-amber-200">
        <ClipboardCheck size={16} /> Yang perlu kamu cek {items.length > 0 && <span className="text-amber-400/80">({items.length})</span>}
      </h3>
      {warning && <p className="mb-2 text-sm text-amber-100/90">{warning}</p>}
      {message && <p className={`mb-2 text-sm ${message.ok ? "text-emerald-300" : "text-red-300"}`}>{message.text}</p>}
      <ul className="space-y-2">
        {items.map((it, i) => (
          <li
            key={it.key}
            className={`rounded-lg border p-2 text-sm ${i === pos ? "border-amber-700/70" : "border-zinc-800"} bg-zinc-950/50`}
          >
            <p className="text-zinc-200">
              {it.blocking && <span className="mr-1 rounded bg-red-950 px-1.5 py-0.5 text-[11px] text-red-300">Wajib sebelum Final</span>}
              {it.title}
            </p>
            {it.detail && <p className="mt-1 line-clamp-3 text-xs text-zinc-400">{it.detail}</p>}
            <div className="mt-2 flex flex-wrap gap-2 text-xs">
              {it.paragraphs.length > 0 && (
                <button
                  onClick={() => {
                    setCurrent(i);
                    jump(it);
                  }}
                  className="rounded border border-zinc-700 px-2 py-1 text-zinc-300 hover:border-zinc-500"
                >
                  Lompat ke P{it.paragraphs[0]}
                </button>
              )}
              {it.fix && !locked && (
                <button
                  onClick={() => fix(it)}
                  disabled={busy !== null}
                  className="flex items-center gap-1 rounded border border-emerald-800 px-2 py-1 text-emerald-300 hover:bg-emerald-950 disabled:opacity-40"
                >
                  {busy === it.key ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} />} Perbaiki dengan AI
                </button>
              )}
              {!it.blocking && (
                <button
                  onClick={() => setDismissed((d) => new Set(d).add(it.key))}
                  className="flex items-center gap-1 rounded px-2 py-1 text-zinc-500 hover:text-zinc-300"
                >
                  <X size={12} /> Abaikan
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
      {items.length === 0 && !message?.ok && <p className="text-sm text-zinc-400">Tidak ada lagi yang perlu dicek.</p>}

      {/* Di HP: bar bawah untuk melompat antar butir sambil membaca. */}
      {items.some((it) => it.paragraphs.length) && (
        <div className="fixed inset-x-0 bottom-0 z-20 flex items-center justify-center gap-3 border-t border-zinc-800 bg-zinc-950/95 px-3 py-2 text-sm backdrop-blur lg:hidden">
          <button
            aria-label="Butir sebelumnya"
            onClick={() => {
              const n = (pos - 1 + items.length) % items.length;
              setCurrent(n);
              jump(items[n]);
            }}
            className="rounded p-2 text-zinc-300"
          >
            <ChevronLeft size={18} />
          </button>
          <button onClick={() => jump(items[pos])} className="min-w-24 text-center text-zinc-200">
            Cek {pos + 1}/{items.length}
          </button>
          <button
            aria-label="Butir berikutnya"
            onClick={() => {
              const n = (pos + 1) % items.length;
              setCurrent(n);
              jump(items[n]);
            }}
            className="rounded p-2 text-zinc-300"
          >
            <ChevronRight size={18} />
          </button>
          {message?.ok && <Check size={16} className="text-emerald-400" />}
        </div>
      )}
    </section>
  );
}
