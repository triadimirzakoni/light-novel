// src/components/workspace/AutopilotPanel.tsx
// Autopilot: Forge semua adegan -> Review AI -> Revisi AI, lalu berhenti di Review Kamu.
"use client";

import { useRef, useState } from "react";
import { Check, Loader2, Rocket, Square } from "lucide-react";
import { requestReview, streamBeat, streamRevision } from "@/lib/ai/api-client";
import { htmlToParagraphs, htmlToText, textToHtml } from "@/lib/text";
import type { BeatDTO, ReviewState } from "@/lib/story/types";
import { buildRevisionNotes } from "./steps/ReviseStep";

type LogLine = { text: string; state: "running" | "done" | "error" | "info" };

export function AutopilotPanel({
  onRunningChange,
  chapterId,
  beats,
  review,
  onBeatsForged,
  onForgeFinished,
  onReviewed,
  onRevised,
  onDone,
}: {
  onRunningChange: (running: boolean) => void;
  chapterId: string;
  beats: BeatDTO[];
  review: ReviewState | null;
  onBeatsForged: (beats: BeatDTO[]) => Promise<void>;
  /** Simpan snapshot FORGED dari teks gabungan. */
  onForgeFinished: (html: string) => Promise<void>;
  onReviewed: (review: ReviewState) => Promise<void>;
  onRevised: (html: string) => Promise<void>;
  /** Pindah ke Review Kamu. */
  onDone: () => void;
}) {
  const [log, setLog] = useState<LogLine[]>([]);
  const [running, setRunning] = useState(false);
  const stopRef = useRef(false);
  const ready = beats.some((b) => b.content.trim());

  const push = (text: string, state: LogLine["state"] = "running") => setLog((l) => [...l, { text, state }]);
  const settle = (state: LogLine["state"], text?: string) =>
    setLog((l) => l.map((line, i) => (i === l.length - 1 ? { text: text ?? line.text, state } : line)));

  const run = async () => {
    stopRef.current = false;
    setRunning(true);
    onRunningChange(true);
    setLog([]);
    try {
      // 1. Forge adegan yang belum punya hasil.
      let current = beats;
      for (let i = 0; i < current.length; i++) {
        const beat = current[i];
        if (!beat.content.trim() || beat.forged) continue;
        if (stopRef.current) return push("Dihentikan.", "info");
        push(`Forge adegan ${i + 1}…`);
        const previousProse = htmlToText(current.slice(0, i).map((b) => b.forged).join(""));
        let out = "";
        const ok = await streamBeat({ draft: beat.content, previousProse, chapterId, input: beat.input }, (c) => {
          out += c;
        });
        if (!ok) return settle("error", `Adegan ${i + 1} gagal di-forge. Autopilot berhenti; coba lagi.`);
        current = current.map((b, j) => (j === i ? { ...b, forged: textToHtml(out) } : b));
        await onBeatsForged(current);
        settle("done", `Adegan ${i + 1} selesai (${out.split(/\s+/).filter(Boolean).length} kata)`);
      }
      const composed = current.map((b) => b.forged).filter(Boolean).join("");
      if (!composed.trim()) return push("Belum ada adegan yang terisi.", "error");
      await onForgeFinished(composed);

      // 2. Review AI.
      if (stopRef.current) return push("Dihentikan.", "info");
      push("Review AI…");
      const paragraphs = htmlToParagraphs(composed);
      const res = await requestReview(composed, chapterId);
      if (!res.notes) return settle("error", res.error ?? "Review AI gagal. Autopilot berhenti.");
      const reviewed: ReviewState = {
        notes: res.notes.map((n) => ({
          ...n,
          quote: n.paragraph && paragraphs[n.paragraph - 1] ? paragraphs[n.paragraph - 1].slice(0, 160) : undefined,
        })),
        extra: review?.extra ?? "",
      };
      await onReviewed(reviewed);
      const notes = buildRevisionNotes(reviewed);
      settle("done", `Review AI: ${res.notes.length} catatan, ${notes.length} dipakai untuk revisi`);

      // 3. Revisi AI (hanya bila ada catatan terpilih).
      if (!notes.length) {
        push("Tidak ada catatan penting, revisi dilewati.", "info");
      } else {
        if (stopRef.current) return push("Dihentikan.", "info");
        push("Revisi AI…");
        let out = "";
        const ok = await streamRevision({ prose: composed, chapterId, notes }, (c) => {
          out += c;
        });
        if (!ok) return settle("error", "Revisi gagal. Hasil forge dan review tetap tersimpan.");
        await onRevised(textToHtml(out));
        settle("done", "Revisi AI selesai");
      }
      push("Selesai. Silakan baca dan edit di Review Kamu.", "done");
      onDone();
    } finally {
      setRunning(false);
      onRunningChange(false);
    }
  };

  return (
    <section className="space-y-2 rounded-xl border border-violet-900/60 bg-violet-950/20 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="flex flex-1 items-center gap-2 font-semibold text-violet-300">
          <Rocket size={16} /> Autopilot
        </h3>
        {running ? (
          <button
            onClick={() => (stopRef.current = true)}
            className="flex items-center gap-1 rounded-md border border-zinc-700 px-3 py-1.5 text-sm text-zinc-300 hover:bg-zinc-800"
          >
            <Square size={12} /> Hentikan setelah langkah ini
          </button>
        ) : (
          <button
            onClick={run}
            disabled={!ready}
            className="flex items-center gap-1.5 rounded-md bg-violet-700 px-3 py-1.5 text-sm font-medium text-white hover:bg-violet-600 disabled:opacity-40"
          >
            <Rocket size={14} /> Jalankan sampai Review Kamu
          </button>
        )}
      </div>
      <p className="text-xs text-zinc-400">
        Forge semua adegan, Review AI, lalu Revisi AI dengan catatan yang penting dan sedang. Berhenti di Review Kamu supaya
        kamu baca dulu. Adegan yang sudah di-forge tidak diulang.
      </p>
      {log.length > 0 && (
        <ul className="space-y-1 text-sm">
          {log.map((l, i) => (
            <li
              key={i}
              className={`flex items-center gap-2 ${
                l.state === "error" ? "text-red-400" : l.state === "info" ? "text-zinc-400" : "text-zinc-200"
              }`}
            >
              {l.state === "running" ? (
                <Loader2 size={12} className="animate-spin" />
              ) : l.state === "done" ? (
                <Check size={12} className="text-emerald-400" />
              ) : (
                <span className="w-3" />
              )}
              {l.text}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
