"use client";

import { useState } from "react";
import { Loader2, MessageSquareText, Undo2 } from "lucide-react";
import { streamRevision } from "@/lib/ai/api-client";
import { streamErrorText } from "@/lib/ai/errors";
import { validateRevisionStream } from "@/lib/text";

const MARKER = "[[CHANGES]]";

/** Pisahkan teks chapter dari daftar perubahan yang ditulis AI setelah [[CHANGES]]. */
function splitChanges(out: string): { prose: string; changes: string[] } {
  const i = out.indexOf(MARKER);
  if (i < 0) return { prose: out, changes: [] };
  const changes = out
    .slice(i + MARKER.length)
    .split("\n")
    .map((l) => l.replace(/^\s*[-*•]\s*/, "").trim())
    .filter(Boolean);
  return { prose: out.slice(0, i), changes };
}

/**
 * Komentar umum ke AI: penulis menulis apa yang terasa salah, AI mencari semua bagian
 * yang terkena dan memperbaikinya. Versi sebelum perbaikan disimpan dan bisa dibatalkan.
 */
export function CommentPanel({
  chapterId,
  prose,
  beforeRevise,
  onApply,
}: {
  chapterId: string;
  prose: string;
  beforeRevise: () => Promise<void>;
  onApply: (html: string) => void;
}) {
  const [comment, setComment] = useState("");
  const [streaming, setStreaming] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ comment: string; changes: string[]; previous: string } | null>(null);

  const run = async () => {
    const text = comment.trim();
    if (!text || !prose.trim()) return;
    await beforeRevise();
    const previous = prose;
    setError(null);
    setResult(null);
    let out = "";
    setStreaming("");
    const ok = await streamRevision({ prose, chapterId, notes: [], comment: text }, (chunk) => {
      out += chunk;
      setStreaming(splitChanges(out).prose);
    });
    setStreaming(null);
    const { prose: revised, changes } = splitChanges(out);
    const check = validateRevisionStream(revised, prose);
    if (!ok) {
      setError(`Perbaikan gagal: ${streamErrorText(out) ?? "penyebab tidak diketahui"}. Teks chapter tidak diubah.`);
      return;
    }
    if (!check.ok) {
      setError(check.error);
      return;
    }
    onApply(check.html);
    setResult({ comment: text, changes, previous });
    setComment("");
  };

  const busy = streaming !== null;

  return (
    <div className="space-y-3 rounded-xl border border-sky-900/60 bg-sky-950/20 p-3">
      <div className="flex items-center gap-2 text-sm font-medium text-sky-300">
        <MessageSquareText size={16} /> Komentar ke AI
      </div>
      <p className="hidden text-xs text-zinc-400 lg:block">
        Tulis apa yang terasa salah secara umum. AI mencari semua bagian yang terkena di chapter ini dan memperbaikinya,
        dengan membaca chapter-chapter sebelumnya.
      </p>
      <textarea
        value={comment}
        onChange={(e) => setComment(e.target.value)}
        disabled={busy}
        rows={2}
        placeholder="mis. Narator tahu nama dan kekuatan tokoh yang belum pernah diperkenalkan di chapter 1-4."
        className="w-full rounded-md border border-zinc-700 bg-zinc-950 p-2 text-sm text-zinc-200 outline-none focus:border-sky-700"
      />
      <div className="flex flex-wrap items-center gap-2">
        <button
          onClick={run}
          disabled={busy || !comment.trim() || !prose.trim()}
          className="flex items-center gap-2 rounded-md bg-sky-700 px-4 py-2 text-sm font-medium text-white hover:bg-sky-600 disabled:opacity-40"
        >
          {busy ? <Loader2 size={14} className="animate-spin" /> : <MessageSquareText size={14} />}
          {busy ? "AI sedang memperbaiki…" : "Perbaiki dengan AI"}
        </button>
        {error && <span className="text-sm text-red-400">{error}</span>}
      </div>

      {busy && (
        <div className="max-h-80 overflow-y-auto rounded-lg border border-zinc-800 p-3">
          <p className="prose-novel whitespace-pre-wrap text-sm opacity-70">{streaming || "Membaca chapter sebelumnya…"}</p>
        </div>
      )}

      {result && (
        <div className="space-y-2 rounded-lg border border-sky-900 bg-zinc-950/60 p-3 text-sm">
          <p className="text-zinc-400">
            Diperbaiki dari komentar: <span className="text-zinc-200">&ldquo;{result.comment}&rdquo;</span>
          </p>
          {result.changes.length > 0 && (
            <ul className="list-disc space-y-1 pl-5 text-zinc-300">
              {result.changes.map((c, i) => (
                <li key={i}>{c}</li>
              ))}
            </ul>
          )}
          <button
            onClick={() => {
              onApply(result.previous);
              setResult(null);
            }}
            className="flex items-center gap-1 text-xs text-zinc-400 hover:text-zinc-200"
          >
            <Undo2 size={12} /> Batalkan perbaikan ini
          </button>
        </div>
      )}
    </div>
  );
}
