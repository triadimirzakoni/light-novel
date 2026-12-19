"use client";

import { useState } from "react";
import { Loader2, Sparkles } from "lucide-react";
import { streamBeat } from "@/lib/ai/api-client";
import { streamErrorText } from "@/lib/ai/errors";
import { countWords, htmlToText, validateForgeStream } from "@/lib/text";
import { lengthStatus } from "@/lib/story/length";
import type { BeatDTO } from "@/lib/story/types";
import { rememberForged, scenePosition } from "@/lib/story/forgeSource";
import { ProseView } from "../ProseEditor";

const INPUT_LABEL = { DETAIL: "Detail", OUTLINE: "Garis besar", AI_SUGGESTED: "Usulan AI" } as const;

export function ForgeStep({
  chapterId,
  beats,
  prose,
  locked,
  hasLaterWork,
  staleBeats,
  onBeatsForged,
  onNext,
}: {
  chapterId: string;
  beats: BeatDTO[];
  prose: string;
  locked: boolean;
  /** true bila chapter sudah melewati forge (ada review/revisi/editan yang akan tertimpa). */
  hasLaterWork: boolean;
  staleBeats: Set<number>;
  onBeatsForged: (beats: BeatDTO[]) => Promise<void>;
  onNext: () => void;
}) {
  const [streaming, setStreaming] = useState<{ index: number; text: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [overwriteOk, setOverwriteOk] = useState(false);

  const confirmOverwrite = () => {
    if (!hasLaterWork || overwriteOk) return true;
    const ok = confirm(
      "Chapter ini sudah direview/direvisi/diedit. Forge ulang akan mengganti teks chapter dengan gabungan hasil forge tiap adegan. Lanjut?",
    );
    if (ok) setOverwriteOk(true);
    return ok;
  };

  // Forge satu adegan; mengembalikan daftar adegan terbaru (atau null bila gagal).
  const forgeOne = async (current: BeatDTO[], index: number): Promise<BeatDTO[] | null> => {
    const beat = current[index];
    if (!beat.content.trim()) return current;
    const previousProse = htmlToText(current.slice(0, index).map((b) => b.forged).join(""));
    let out = "";
    setStreaming({ index, text: "" });
    const position = scenePosition(current, index);
    const ok = await streamBeat({ draft: beat.content, previousProse, chapterId, input: beat.input, position }, (chunk) => {
      out += chunk;
      setStreaming({ index, text: out });
    });
    setStreaming(null);
    if (!ok) {
      setError(`Adegan ${index + 1} gagal di-forge: ${streamErrorText(out) ?? "penyebab tidak diketahui"}. Hasil lama (bila ada) tidak diubah.`);
      return null;
    }
    const check = validateForgeStream(out);
    if (!check.ok) {
      setError(`Adegan ${index + 1}: ${check.error}`);
      return null;
    }
    const next = current.map((b, j) => (j === index ? { ...b, forged: check.html } : b));
    rememberForged(chapterId, next[index]);
    await onBeatsForged(next);
    return next;
  };

  const run = async (indexes: number[]) => {
    if (!indexes.length || !confirmOverwrite()) return;
    setError(null);
    let current = beats;
    for (const i of indexes) {
      const next = await forgeOne(current, i);
      if (!next) break;
      current = next;
    }
  };

  const busy = streaming !== null;
  const pendingIdx = beats
    .map((b, i) => (b.content.trim() && (!b.forged || staleBeats.has(i)) ? i : -1))
    .filter((i) => i >= 0);
  const staleCount = pendingIdx.filter((i) => beats[i].forged).length;
  const isLegacy = beats.every((b) => !b.content.trim()) && prose.trim();

  return (
    <div className="space-y-4">
      {isLegacy && (
        <p className="rounded-lg border border-amber-900/60 bg-amber-950/20 p-3 text-sm text-amber-300">
          Chapter ini dibuat sebelum ada sistem adegan. Prosanya tetap tersimpan; kamu bisa langsung lanjut ke Review AI, atau
          isi adegan di langkah Rencana untuk forge ulang.
        </p>
      )}

      {!locked && pendingIdx.length > 0 && (
        <button
          onClick={() => run(pendingIdx)}
          disabled={busy}
          className="flex items-center gap-2 rounded-md bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-600 disabled:opacity-40"
        >
          {busy ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
          Forge {pendingIdx.length} adegan {staleCount ? `(${staleCount} berubah sejak forge)` : "yang belum"}
        </button>
      )}
      {error && <p className="text-sm text-red-400">{error}</p>}

      {beats.map((b, i) => (
        <div key={i} className="rounded-xl border border-zinc-800 bg-zinc-900/40">
          <div className="flex flex-wrap items-center gap-2 border-b border-zinc-800 px-3 py-2">
            <span className="text-sm font-semibold text-emerald-500">Adegan {i + 1}</span>
            <span className="rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] text-zinc-400">{INPUT_LABEL[b.input]}</span>
            {staleBeats.has(i) && (
              <span className="rounded bg-amber-950 px-1.5 py-0.5 text-[10px] text-amber-300">Perlu Forge ulang</span>
            )}
            {b.forged && <span className="text-[11px] text-zinc-500">{countWords(b.forged)} kata</span>}
            {!locked && b.content.trim() && (
              <button
                onClick={() => run([i])}
                disabled={busy}
                className="ml-auto flex items-center gap-1 rounded-md border border-emerald-800 px-2 py-1 text-xs text-emerald-400 hover:bg-emerald-950 disabled:opacity-40"
              >
                {streaming?.index === i ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} />}
                {b.forged ? "Forge ulang" : "Forge"}
              </button>
            )}
          </div>
          <details className="px-3 py-2 text-sm text-zinc-400">
            <summary className="cursor-pointer text-xs text-zinc-500">Tulisanmu</summary>
            <p className="mt-2 whitespace-pre-wrap">{b.content || <em className="text-zinc-600">(kosong)</em>}</p>
          </details>
          <div className="px-3 pb-3">
            {streaming?.index === i ? (
              <p className="prose-novel whitespace-pre-wrap opacity-80">{streaming.text || "…"}</p>
            ) : b.forged ? (
              <ProseView html={b.forged} />
            ) : (
              <p className="text-sm text-zinc-600">Belum di-forge.</p>
            )}
          </div>
        </div>
      ))}

      <div className="flex items-center justify-between gap-3">
        <span className={`text-xs ${lengthStatus(countWords(prose)).tone === "ok" ? "text-emerald-400" : "text-zinc-500"}`}>
          {lengthStatus(countWords(prose)).text}
        </span>
        <button
          onClick={onNext}
          disabled={busy || !prose.trim()}
          className="rounded-md bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-600 disabled:opacity-40"
        >
          Lanjut ke Review AI →
        </button>
      </div>
    </div>
  );
}
