"use client";

import { useMemo, useState } from "react";
import { Loader2, ShieldAlert } from "lucide-react";
import { requestReview } from "@/lib/ai/api-client";
import { htmlToParagraphs } from "@/lib/text";
import type { ReviewNote, ReviewState } from "@/lib/story/types";
import { isReviewStale } from "@/lib/story/review";
import { withLocalNotes } from "@/lib/story/checks";

export const CATEGORY_LABEL: Record<ReviewNote["category"], string> = {
  LORE: "Lore",
  STAGE_LIMIT: "Batas kekuatan",
  OOC: "Karakter (OOC)",
  SPOILER: "Spoiler",
  CONTINUITY: "Kontinuitas",
  POV_LEAK: "Bocor POV",
  LANGUAGE: "Bahasa campur",
  PACING: "Pacing",
  PROSE: "Gaya bahasa",
};

const SEVERITY_STYLE: Record<ReviewNote["severity"], string> = {
  high: "border-red-900/70 bg-red-950/20",
  medium: "border-amber-900/60 bg-amber-950/10",
  low: "border-zinc-800 bg-zinc-900/40",
};

const SEVERITY_LABEL: Record<ReviewNote["severity"], string> = { high: "Penting", medium: "Sedang", low: "Kecil" };

export function ReviewStep({
  chapterId,
  prose,
  review,
  locked,
  onReviewed,
  onChange,
  onNext,
}: {
  chapterId: string;
  prose: string;
  review: ReviewState | null;
  locked: boolean;
  onReviewed: (review: ReviewState) => Promise<void>;
  onChange: (review: ReviewState) => void;
  onNext: () => void;
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const paragraphs = useMemo(() => htmlToParagraphs(prose), [prose]);
  const stale = isReviewStale(review, paragraphs);

  const run = async () => {
    setLoading(true);
    setError(null);
    // Catatan yang kamu matikan dikirim supaya review ulang tidak mengulanginya.
    // Catatan "Kecil" memang tidak tercentang dari awal, jadi tidak dihitung sebagai ditolak.
    // Catatan yang sudah diterapkan bukan ditolak.
    const rejected = review?.notes.filter((n) => !n.selected && !n.applied && n.severity !== "low").map((n) => n.issue) ?? [];
    const res = await requestReview(prose, chapterId, rejected);
    setLoading(false);
    if (res.error || !res.notes) {
      setError(res.error ?? "Review AI gagal.");
      return;
    }
    const notes = withLocalNotes(res.notes, paragraphs).map((n) => ({
      ...n,
      quote: n.paragraph && paragraphs[n.paragraph - 1] ? paragraphs[n.paragraph - 1].slice(0, 160) : undefined,
    }));
    await onReviewed({ notes, extra: review?.extra ?? "", knownNames: review?.knownNames ?? [], ledger: res.ledger });
  };

  const toggle = (i: number) =>
    review && onChange({ ...review, notes: review.notes.map((n, j) => (j === i ? { ...n, selected: !n.selected } : n)) });

  const selectedCount = review?.notes.filter((n) => n.selected).length ?? 0;
  const selectWhere = (pick: (n: ReviewNote) => boolean) =>
    // Catatan yang sudah diterapkan tidak ikut dipilih massal (hanya bisa dicentang satu per satu).
    review && onChange({ ...review, notes: review.notes.map((n) => ({ ...n, selected: !n.applied && pick(n) })) });

  return (
    <div className="space-y-4">
      <p className="text-sm text-zinc-400">
        AI membaca chapter ini bersama lore, posisi cerita, dan memori chapter sebelumnya, lalu memberi catatan. Centang
        catatan yang mau diterapkan di langkah Revisi AI.
      </p>

      {!locked && (
        <button
          onClick={run}
          disabled={loading || !prose.trim()}
          className="flex items-center gap-2 rounded-md bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-600 disabled:opacity-40"
        >
          {loading ? <Loader2 size={14} className="animate-spin" /> : <ShieldAlert size={14} />}
          {review ? "Review ulang" : "Minta review AI"}
        </button>
      )}
      {error && <p className="text-sm text-red-400">{error}</p>}

      {stale && (
        <p className="text-xs text-amber-400">
          Teks chapter sudah berubah sejak review ini dibuat. Pertimbangkan review ulang.
        </p>
      )}

      {review && review.notes.length === 0 && (
        <p className="rounded-lg border border-emerald-900 bg-emerald-950/30 p-3 text-sm text-emerald-300">
          Tidak ada masalah penting yang ditemukan.
        </p>
      )}

      {review && review.notes.length > 0 && !locked && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="mr-auto text-zinc-400">
            {selectedCount} dari {review.notes.length} dipilih
          </span>
          {[
            { label: "Pilih semua", pick: () => true },
            { label: "Hanya Penting", pick: (n: ReviewNote) => n.severity === "high" },
            { label: "Kosongkan", pick: () => false },
          ].map((b) => (
            <button
              key={b.label}
              onClick={() => selectWhere(b.pick)}
              className="min-h-9 rounded-md border border-zinc-700 px-3 text-zinc-300 hover:bg-zinc-800 sm:min-h-7"
            >
              {b.label}
            </button>
          ))}
        </div>
      )}

      {review?.notes.map((n, i) => (
        <label
          key={i}
          className={`block cursor-pointer rounded-xl border p-3 ${n.applied ? "border-zinc-800 bg-zinc-900/30 opacity-70" : SEVERITY_STYLE[n.severity]}`}
        >
          <div className="flex items-start gap-3">
            <input
              type="checkbox"
              checked={n.selected}
              disabled={locked}
              onChange={() => toggle(i)}
              className="mt-0.5 h-5 w-5 shrink-0 accent-emerald-600"
            />
            <div className="flex-1 space-y-1">
              <div className="flex flex-wrap gap-2 text-[11px]">
                <span className="rounded bg-zinc-800 px-1.5 py-0.5 text-zinc-300">{CATEGORY_LABEL[n.category]}</span>
                <span className="text-zinc-500">{SEVERITY_LABEL[n.severity]}</span>
                {n.paragraph && <span className="text-zinc-500">Paragraf {n.paragraph}</span>}
                {n.applied && (
                  <span className="rounded bg-emerald-950 px-1.5 py-0.5 text-emerald-300">Sudah diterapkan Revisi AI</span>
                )}
              </div>
              <p className="text-sm text-zinc-200">{n.issue}</p>
              {n.suggestion && <p className="text-sm text-emerald-300/90">→ {n.suggestion}</p>}
              {n.name && review && !locked && (
                <button
                  type="button"
                  onClick={(e) => {
                    // Tombol ada di dalam <label>: jangan ikut mencentang catatan.
                    e.preventDefault();
                    const name = n.name!;
                    onReviewed({
                      ...review,
                      knownNames: [...new Set([...(review.knownNames ?? []), name])],
                      notes: review.notes.filter((x) => x.name !== name),
                    });
                  }}
                  className="rounded border border-zinc-700 px-2 py-0.5 text-xs text-zinc-300 hover:border-emerald-700 hover:text-emerald-300"
                >
                  {n.name} sudah dikenal POV
                </button>
              )}
              {n.quote && (
                <p className="line-clamp-3 border-l-2 border-zinc-700 pl-2 font-serif text-xs italic text-zinc-500">
                  {n.quote}
                </p>
              )}
            </div>
          </div>
        </label>
      ))}

      {review && (
        <div>
          <label className="text-sm text-zinc-400" htmlFor="extra-notes">
            Catatan tambahan dari kamu (satu per baris)
          </label>
          <textarea
            id="extra-notes"
            value={review.extra}
            readOnly={locked}
            onChange={(e) => onChange({ ...review, extra: e.target.value })}
            placeholder="mis. Buat Lyra lebih angkuh saat bicara dengan Kael"
            className="field-sizing-content mt-1 min-h-20 w-full rounded-md border border-zinc-800 bg-zinc-950 p-3 text-sm outline-none focus:border-emerald-700"
          />
        </div>
      )}

      <div className="flex items-center justify-between gap-3">
        <span className="text-xs text-zinc-500">
          {review ? `${selectedCount} catatan dipilih` : locked ? "" : "Minta review AI dulu sebelum lanjut."}
        </span>
        <button
          onClick={onNext}
          disabled={loading || (!review && !locked)}
          className="rounded-md bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-600 disabled:opacity-40"
        >
          Lanjut ke Revisi AI →
        </button>
      </div>
    </div>
  );
}
