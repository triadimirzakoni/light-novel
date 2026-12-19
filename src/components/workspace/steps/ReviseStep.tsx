"use client";

import { useMemo, useState } from "react";
import { Loader2, Wand2 } from "lucide-react";
import { streamRevision } from "@/lib/ai/api-client";
import { streamErrorText } from "@/lib/ai/errors";
import { validateRevisionStream } from "@/lib/text";
import type { ReviewState } from "@/lib/story/types";
import { CATEGORY_LABEL } from "./ReviewStep";

/** Catatan terpilih + catatan tambahan, dalam bentuk yang dikirim ke AI. */
export function buildRevisionNotes(review: ReviewState | null): string[] {
  if (!review) return [];
  const fromAi = review.notes
    .filter((n) => n.selected)
    .map((n) => {
      const where = n.quote ? ` (paragraph starting: "${n.quote.slice(0, 80)}")` : "";
      return `[${CATEGORY_LABEL[n.category]}]${where} ${n.issue} → ${n.suggestion}`;
    });
  const extra = review.extra
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => `[Author] ${l}`);
  return [...fromAi, ...extra];
}

export function ReviseStep({
  chapterId,
  prose,
  review,
  locked,
  beforeRevise,
  onRevised,
  onNext,
}: {
  chapterId: string;
  prose: string;
  review: ReviewState | null;
  locked: boolean;
  beforeRevise: () => Promise<void>;
  onRevised: (html: string, appliedIssues: string[]) => Promise<void>;
  onNext: () => void;
}) {
  const [streaming, setStreaming] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const notes = useMemo(() => buildRevisionNotes(review), [review]);

  const run = async () => {
    if (!notes.length && !confirm("Tidak ada catatan dipilih. Jalankan revisi menyeluruh (AI memoles seluruh chapter)?")) return;
    await beforeRevise();
    setError(null);
    setDone(false);
    let out = "";
    setStreaming("");
    const ok = await streamRevision({ prose, chapterId, notes }, (chunk) => {
      out += chunk;
      setStreaming(out);
    });
    setStreaming(null);
    if (!ok) {
      setError(`Revisi gagal: ${streamErrorText(out) ?? "penyebab tidak diketahui"}. Teks chapter tidak diubah.`);
      return;
    }
    const check = validateRevisionStream(out, prose, notes.length);
    if (!check.ok) {
      setError(check.error);
      return;
    }
    await onRevised(check.html, review?.notes.filter((n) => n.selected).map((n) => n.issue) ?? []);
    if (check.warning) setError(check.warning);
    setDone(true);
  };

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-zinc-800 bg-zinc-900/60 p-3 text-sm">
        {notes.length ? (
          <>
            <p className="mb-2 text-zinc-300">AI hanya akan menerapkan {notes.length} catatan ini:</p>
            <ol className="list-decimal space-y-1 pl-5 text-zinc-400">
              {notes.map((n, i) => (
                <li key={i}>{n}</li>
              ))}
            </ol>
          </>
        ) : (
          <p className="text-zinc-400">
            Belum ada catatan dipilih. Pilih catatan di langkah Review AI, atau jalankan revisi menyeluruh.
          </p>
        )}
      </div>

      {!locked && (
        <div className="flex flex-wrap gap-2">
          <button
            onClick={run}
            disabled={streaming !== null || !prose.trim()}
            className="flex items-center gap-2 rounded-md bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-600 disabled:opacity-40"
          >
            {streaming !== null ? <Loader2 size={14} className="animate-spin" /> : <Wand2 size={14} />}
            {notes.length ? `Revisi dengan ${notes.length} catatan` : "Revisi menyeluruh"}
          </button>
          <button onClick={onNext} disabled={streaming !== null} className="rounded-md px-4 py-2 text-sm text-zinc-400 hover:text-zinc-200">
            Lewati revisi AI
          </button>
        </div>
      )}
      {error && <p className="text-sm text-red-400">{error}</p>}

      {streaming !== null && (
        <div className="rounded-xl border border-zinc-800 p-3">
          <p className="prose-novel whitespace-pre-wrap opacity-80">{streaming || "…"}</p>
        </div>
      )}

      {done && (
        <div className="flex items-center justify-between rounded-lg border border-emerald-900 bg-emerald-950/30 p-3 text-sm text-emerald-300">
          <span>Revisi diterapkan ke chapter. Bandingkan dan edit di langkah berikutnya.</span>
          <button onClick={onNext} className="rounded-md bg-emerald-700 px-3 py-1.5 text-white hover:bg-emerald-600">
            Review Kamu →
          </button>
        </div>
      )}
    </div>
  );
}
