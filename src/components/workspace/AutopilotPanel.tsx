// src/components/workspace/AutopilotPanel.tsx
// Autopilot: Forge adegan yang belum -> Review AI -> 1x Revisi AI (Pilihan B), lalu berhenti di Review Kamu.
"use client";

import { useImperativeHandle, useRef, useState, type Ref } from "react";
import { AlertTriangle, Check, Loader2, Rocket, RotateCcw, Square } from "lucide-react";
import { requestReview, streamBeat, streamRevision } from "@/lib/ai/api-client";
import { htmlToParagraphs, htmlToText, validateForgeStream, validateRevisionStream } from "@/lib/text";
import { AUTO_REVISE_CATEGORIES, type BeatDTO, type ChapterStepKey, type ReviewState } from "@/lib/story/types";
import { rememberForged, scenePosition } from "@/lib/story/forgeSource";
import { buildRevisionNotes } from "./steps/ReviseStep";

export type AutopilotHandle = { run: () => void };

type LogLine = { text: string; state: "running" | "done" | "error" | "info" };
type StageState = "idle" | "running" | "done" | "skipped" | "error";

const HEAVY_CATEGORIES = new Set(["LORE", "SPOILER", "STAGE_LIMIT", "CONTINUITY", "POV_LEAK"]);

function StagePill({ label, state }: { label: string; state: StageState }) {
  const cls =
    state === "running"
      ? "border-violet-500/70 bg-violet-900/40 text-violet-200"
      : state === "done"
        ? "border-emerald-700/60 bg-emerald-950/40 text-emerald-300"
        : state === "error"
          ? "border-red-700/60 bg-red-950/40 text-red-300"
          : state === "skipped"
            ? "border-zinc-700 bg-zinc-900/60 text-zinc-400"
            : "border-zinc-800 bg-zinc-950/50 text-zinc-500";
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${cls}`}>
      {state === "running" && <Loader2 size={10} className="animate-spin" />}
      {state === "done" && <Check size={10} />}
      {state === "error" && <AlertTriangle size={10} />}
      {label}
    </span>
  );
}

export function AutopilotPanel({
  ref,
  staleBeats,
  onRunningChange,
  chapterId,
  step,
  beats,
  prose,
  forgedSnapshot,
  review,
  onBeatForged,
  onForgeFinished,
  onReviewed,
  onRevised,
  onDone,
}: {
  ref?: Ref<AutopilotHandle>;
  /** Adegan yang tulisannya berubah sejak terakhir di-forge: ikut di-forge ulang. */
  staleBeats: Set<number>;
  onRunningChange: (running: boolean) => void;
  chapterId: string;
  step: ChapterStepKey;
  beats: BeatDTO[];
  prose: string;
  forgedSnapshot: string | null;
  review: ReviewState | null;
  /** Simpan beat per adegan tanpa menulis prose berulang. */
  onBeatForged: (beats: BeatDTO[]) => Promise<void>;
  /** Simpan snapshot FORGED sekali setelah semua adegan selesai. */
  onForgeFinished: (html: string) => Promise<void>;
  onReviewed: (review: ReviewState) => Promise<void>;
  onRevised: (html: string) => Promise<void>;
  /** Pindah ke Review Kamu dengan peringatan opsional. */
  onDone: (warning?: string) => void;
}) {
  const [log, setLog] = useState<LogLine[]>([]);
  const [running, setRunning] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [forgeProgress, setForgeProgress] = useState<{ done: number; total: number; state: StageState } | null>(null);
  const [reviewState, setReviewState] = useState<StageState>("idle");
  const [reviseState, setReviseState] = useState<StageState>("idle");
  const stopRef = useRef(false);

  const nonEmptyBeats = beats.filter((b) => b.content.trim());
  const ready = nonEmptyBeats.length > 0 || Boolean(prose.trim());
  const needsForge = (b: BeatDTO, i: number) => Boolean(b.content.trim()) && (!b.forged || staleBeats.has(i));
  const initialForgedCount = beats.filter((b, i) => b.content.trim() && !needsForge(b, i)).length;
  const isResume =
    initialForgedCount > 0 ||
    step === "FORGED" ||
    step === "AI_REVIEWED" ||
    step === "AI_REVISED" ||
    step === "AUTHOR_REVIEW";

  const push = (text: string, state: LogLine["state"] = "running") => setLog((l) => [...l, { text, state }]);
  const settle = (state: LogLine["state"], text?: string) =>
    setLog((l) => l.map((line, i) => (i === l.length - 1 ? { text: text ?? line.text, state } : line)));

  const run = async () => {
    stopRef.current = false;
    setRunning(true);
    setHasError(false);
    onRunningChange(true);
    setLog([]);

    const totalBeats = nonEmptyBeats.length;
    let forgedDone = initialForgedCount;
    setForgeProgress({ done: forgedDone, total: totalBeats, state: totalBeats > 0 && forgedDone < totalBeats ? "running" : "done" });
    setReviewState("idle");
    setReviseState("idle");

    try {
      // 1. Forge adegan yang belum punya hasil.
      let current = beats;
      let didForge = false;
      for (let i = 0; i < current.length; i++) {
        const beat = current[i];
        if (!needsForge(beat, i)) continue;
        if (stopRef.current) {
          setForgeProgress({ done: forgedDone, total: totalBeats, state: "idle" });
          return push("Dihentikan oleh penulis.", "info");
        }
        setForgeProgress({ done: forgedDone, total: totalBeats, state: "running" });
        push(`Forge adegan ${i + 1}…`);
        const previousProse = htmlToText(current.slice(0, i).map((b) => b.forged).join(""));
        let out = "";
        const position = scenePosition(current, i);
        const ok = await streamBeat({ draft: beat.content, previousProse, chapterId, input: beat.input, position }, (c) => {
          out += c;
        });
        const check = ok ? validateForgeStream(out) : null;
        if (!ok || !check || !check.ok) {
          setForgeProgress({ done: forgedDone, total: totalBeats, state: "error" });
          setHasError(true);
          return settle(
            "error",
            check && !check.ok
              ? `Adegan ${i + 1}: ${check.error}`
              : `Adegan ${i + 1} gagal di-forge. Autopilot berhenti; coba lagi.`,
          );
        }
        current = current.map((b, j) => (j === i ? { ...b, forged: check.html } : b));
        rememberForged(chapterId, current[i]);
        didForge = true;
        forgedDone += 1;
        await onBeatForged(current);
        setForgeProgress({ done: forgedDone, total: totalBeats, state: "running" });
        settle("done", `Adegan ${i + 1} selesai (${check.words} kata)`);
      }

      const composed = current.map((b) => b.forged).filter(Boolean).join("");
      const targetProse = didForge ? composed : prose.trim() ? prose : composed;
      if (!targetProse.trim()) {
        setForgeProgress({ done: forgedDone, total: totalBeats, state: "error" });
        setHasError(true);
        return push("Belum ada adegan atau prosa yang terisi.", "error");
      }
      if (didForge || targetProse !== forgedSnapshot) {
        await onForgeFinished(targetProse);
      }
      setForgeProgress({ done: forgedDone, total: totalBeats, state: "done" });

      // 2. Review AI (lewati jika review sudah ada untuk prosa yang sama).
      if (stopRef.current) return push("Dihentikan oleh penulis.", "info");
      const paragraphs = htmlToParagraphs(targetProse);
      let reviewed: ReviewState;
      // Review lama hanya dipakai bila tidak ada adegan yang baru di-forge dan prosanya masih sama
      // dengan yang direview (status AI_REVIEWED).
      const canSkipReview = Boolean(review) && !didForge && step === "AI_REVIEWED" && targetProse === forgedSnapshot;

      if (canSkipReview && review) {
        setReviewState("skipped");
        reviewed = review;
        push("Review AI sudah ada untuk prosa ini, dilewati.", "info");
      } else {
        setReviewState("running");
        push("Review AI…");
        let res = await requestReview(targetProse, chapterId);
        if (!res.notes) {
          settle("info", "Review AI gagal sementara, mencoba ulang 1x…");
          await new Promise((r) => setTimeout(r, 1200));
          res = await requestReview(targetProse, chapterId);
        }
        if (!res.notes) {
          setReviewState("error");
          setHasError(true);
          return settle("error", res.error ?? "Review AI gagal. Autopilot berhenti.");
        }
        reviewed = {
          notes: res.notes.map((n) => ({
            ...n,
            quote: n.paragraph && paragraphs[n.paragraph - 1] ? paragraphs[n.paragraph - 1].slice(0, 160) : undefined,
          })),
          extra: review?.extra ?? "",
        };
        await onReviewed(reviewed);
        setReviewState("done");
        settle("done", `Review AI: ${res.notes.length} catatan ditemukan`);
      }

      // 3. Cek temuan berat & jalankan maksimal 1x Revisi AI (Pilihan B).
      // Autopilot hanya merevisi masalah cerita (lore, kontinuitas, POV, karakter).
      // Catatan gaya (PACING/PROSE) tetap tercentang untuk penulis, tidak diterapkan otomatis.
      const autoNotes = reviewed.notes.filter((n) => n.selected && AUTO_REVISE_CATEGORIES.includes(n.category));
      const styleCount = reviewed.notes.filter((n) => n.selected && !AUTO_REVISE_CATEGORIES.includes(n.category)).length;
      // Peringatan "berat" hanya dari masalah cerita, bukan dari catatan gaya.
      const heavyNotes = autoNotes.filter((n) => n.severity === "high" && HEAVY_CATEGORIES.has(n.category));
      const highCount = autoNotes.filter((n) => n.severity === "high").length;
      const hasHeavy = heavyNotes.length > 0 || highCount >= 3;
      const hasImportant = autoNotes.some((n) => n.severity === "high" || n.severity === "medium");
      const notes = buildRevisionNotes({ ...reviewed, notes: autoNotes });
      if (styleCount) push(`${styleCount} catatan gaya bahasa/pacing disisakan untuk kamu putuskan sendiri.`, "info");

      const warnings: string[] = [];
      if (hasHeavy) {
        warnings.push(
          `Review AI menemukan ${heavyNotes.length ? `${heavyNotes.length} catatan berat (Lore/Spoiler/Batas Kekuatan/Kontinuitas/Bocor POV)` : `${highCount} catatan penting`}. Periksa naskah dengan teliti di Review Kamu sebelum Final.`,
        );
      }

      if (!hasImportant || !notes.length) {
        setReviseState("skipped");
        push("Tidak ada masalah cerita yang perlu direvisi otomatis, Revisi AI dilewati.", "info");
      } else {
        if (stopRef.current) return push("Dihentikan oleh penulis.", "info");
        setReviseState("running");
        push(`Revisi AI (1x putaran, ${notes.length} catatan)…`);
        let out = "";
        const ok = await streamRevision({ prose: targetProse, chapterId, notes }, (c) => {
          out += c;
        });
        const check = ok ? validateRevisionStream(out, targetProse, notes.length) : null;
        if (!ok || !check || !check.ok) {
          setReviseState("error");
          setHasError(true);
          return settle(
            "error",
            check && !check.ok ? check.error : "Revisi gagal. Hasil forge dan review tetap tersimpan.",
          );
        }
        await onRevised(check.html);
        setReviseState("done");
        if (check.warning) {
          warnings.push(check.warning);
          settle("done", `Revisi AI selesai — ${check.warning}`);
        } else {
          settle("done", "Revisi AI selesai");
        }
      }

      push(
        warnings.length
          ? "Autopilot berhenti di Review Kamu dengan peringatan. Silakan periksa naskah."
          : "Selesai. Silakan baca dan edit di Review Kamu.",
        warnings.length ? "info" : "done",
      );
      onDone(warnings.length ? warnings.join(" ") : undefined);
    } finally {
      setRunning(false);
      onRunningChange(false);
    }
  };

  useImperativeHandle(ref, () => ({ run: () => void run() }));

  const shownDone = forgeProgress ? forgeProgress.done : initialForgedCount;
  const shownTotal = forgeProgress ? forgeProgress.total : nonEmptyBeats.length;

  return (
    <section className="space-y-2.5 rounded-xl border border-violet-900/60 bg-violet-950/20 p-4">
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
          <div className="flex flex-wrap items-center gap-2">
            {hasError && (
              <button
                onClick={run}
                disabled={!ready}
                className="flex items-center gap-1.5 rounded-md border border-red-700/70 bg-red-950/40 px-3 py-1.5 text-sm font-medium text-red-200 hover:bg-red-900/50 disabled:opacity-40"
              >
                <RotateCcw size={14} /> Coba lagi
              </button>
            )}
            <button
              onClick={run}
              disabled={!ready}
              className="flex items-center gap-1.5 rounded-md bg-violet-700 px-3 py-1.5 text-sm font-medium text-white hover:bg-violet-600 disabled:opacity-40"
            >
              <Rocket size={14} /> {isResume ? "Lanjutkan Autopilot" : "Jalankan sampai Review Kamu"}
            </button>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-1.5 text-xs text-zinc-500">
        <StagePill label={`Forge ${shownDone}/${shownTotal}`} state={forgeProgress?.state ?? "idle"} />
        <span>→</span>
        <StagePill label="Review AI" state={reviewState} />
        <span>→</span>
        <StagePill label="Revisi AI" state={reviseState} />
      </div>

      <p className="text-xs text-zinc-400">
        Forge adegan yang belum, Review AI, lalu maksimal 1x Revisi AI untuk catatan penting dan sedang. Berhenti di Review
        Kamu supaya kamu baca dulu.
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
                <Loader2 size={12} className="shrink-0 animate-spin" />
              ) : l.state === "done" ? (
                <Check size={12} className="shrink-0 text-emerald-400" />
              ) : l.state === "error" ? (
                <AlertTriangle size={12} className="shrink-0 text-red-400" />
              ) : (
                <span className="w-3 shrink-0" />
              )}
              <span>{l.text}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
