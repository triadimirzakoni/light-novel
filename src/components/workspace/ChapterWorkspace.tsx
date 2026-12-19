"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, RotateCcw, Trash2 } from "lucide-react";
import {
  deleteChapter,
  finalizeChapter,
  renameChapter,
  reopenChapter,
  saveBeats,
  saveProse,
  saveReview,
} from "@/app/actions/story";
import type {
  BeatDTO,
  ChapterDTO,
  ChapterStepKey,
  FinalOptions,
  ReviewState,
  StateChangeDTO,
  SubArcOption,
  SuggestionOption,
} from "@/lib/story/types";
import { useStaleBeats } from "@/lib/story/forgeSource";
import { AssignChapter } from "./NavigatorButtons";
import { STEP_LABEL } from "./StepBadge";
import { useDebouncedSave, type SaveStatus } from "./useDebouncedSave";
import { PlanStep } from "./steps/PlanStep";
import { ForgeStep } from "./steps/ForgeStep";
import { ReviewStep } from "./steps/ReviewStep";
import { ReviseStep } from "./steps/ReviseStep";
import { AuthorStep } from "./steps/AuthorStep";
import { FinalStep, type FinalDetection } from "./steps/FinalStep";
import { SuggestPanel } from "./SuggestPanel";
import { AutopilotPanel, type AutopilotHandle } from "./AutopilotPanel";

type Tab = "plan" | "forge" | "review" | "revise" | "author" | "final";

const TABS: { key: Tab; label: string }[] = [
  { key: "plan", label: "Rencana" },
  { key: "forge", label: "Forge" },
  { key: "review", label: "Review AI" },
  { key: "revise", label: "Revisi AI" },
  { key: "author", label: "Review Kamu" },
  { key: "final", label: "Final" },
];

const STEP_ORDER: ChapterStepKey[] = ["PLAN", "DRAFT", "FORGED", "AI_REVIEWED", "AI_REVISED", "AUTHOR_REVIEW", "FINAL"];
const after = (a: ChapterStepKey, b: ChapterStepKey) => STEP_ORDER.indexOf(a) > STEP_ORDER.indexOf(b);

function tabForStep(step: ChapterStepKey): Tab {
  switch (step) {
    case "PLAN":
    case "DRAFT":
      return "plan";
    case "FORGED":
      return "review";
    case "AI_REVIEWED":
      return "revise";
    case "AI_REVISED":
    case "AUTHOR_REVIEW":
      return "author";
    case "FINAL":
      return "final";
  }
}

const STATUS_TEXT: Record<SaveStatus, string> = {
  saved: "Tersimpan",
  pending: "Belum tersimpan…",
  saving: "Menyimpan…",
  error: "Gagal menyimpan",
};

export default function ChapterWorkspace({
  chapter,
  finalOptions,
  subArcOptions,
}: {
  chapter: ChapterDTO;
  finalOptions: FinalOptions;
  subArcOptions: SubArcOption[];
}) {
  const router = useRouter();
  const id = chapter.id;
  const [title, setTitle] = useState(chapter.title);
  const [step, setStep] = useState<ChapterStepKey>(chapter.step);
  // Chapter lama (sebelum ada adegan): langsung ke Review Kamu bila prosanya sudah ada,
  // dan draf lamanya ditaruh di adegan pertama.
  const isLegacy = chapter.beats.length === 0;
  const [tab, setTab] = useState<Tab>(
    isLegacy && chapter.prose.trim() && chapter.step !== "FINAL" ? "author" : tabForStep(chapter.step),
  );
  const [beats, setBeats] = useState<BeatDTO[]>(
    isLegacy ? [{ input: "DETAIL", content: chapter.legacyDraft, forged: "" }] : chapter.beats,
  );
  const [prose, setProse] = useState(chapter.prose);
  const [forgedSnapshot, setForgedSnapshot] = useState(chapter.forgedSnapshot);
  const [review, setReview] = useState<ReviewState | null>(chapter.review);
  const locked = step === "FINAL";
  const [autopilotRunning, setAutopilotRunning] = useState(false);
  const [autopilotWarning, setAutopilotWarning] = useState<string | null>(null);
  const autopilotRef = useRef<AutopilotHandle>(null);
  const [finalDetection, setFinalDetection] = useState<FinalDetection | null>(null);
  const staleBeats = useStaleBeats(id, beats);
  // Autopilot hanya sampai satu putaran revisi: setelah Revisi AI, lanjutkan manual di Review Kamu.
  const autopilotAvailable = !locked && !after(step, "AI_REVIEWED");

  useEffect(() => {
    if (!autopilotRunning) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [autopilotRunning]);

  const beatSaver = useDebouncedSave<BeatDTO[]>((b) => saveBeats(id, b));
  const proseSaver = useDebouncedSave<{ html: string; step?: ChapterStepKey }>((v) => saveProse(id, v.html, { step: v.step }));
  const reviewSaver = useDebouncedSave<ReviewState>((r) => saveReview(id, r, false));
  const flushAll = async () => {
    await Promise.all([beatSaver.flush(), proseSaver.flush(), reviewSaver.flush()]);
  };

  const statuses = [beatSaver.status, proseSaver.status, reviewSaver.status];
  const saveStatus: SaveStatus = statuses.includes("error")
    ? "error"
    : statuses.includes("saving")
      ? "saving"
      : statuses.includes("pending")
        ? "pending"
        : "saved";

  // Di HP: tab aktif digulir ke tengah supaya selalu kelihatan.
  const tabRefs = useRef<Partial<Record<Tab, HTMLButtonElement | null>>>({});
  useEffect(() => {
    tabRefs.current[tab]?.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" });
  }, [tab]);

  const goTo = async (t: Tab) => {
    if (autopilotRunning) return;
    await flushAll();
    setTab(t);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // ---------- handler per langkah ----------

  const onBeatsChange = (next: BeatDTO[]) => {
    setBeats(next);
    beatSaver.schedule(next);
    if (step === "PLAN" && next.some((b) => b.content.trim())) setStep("DRAFT");
  };

  const onBeatForged = async (next: BeatDTO[]) => {
    setBeats(next);
    beatSaver.schedule(next);
    await beatSaver.flush();
  };

  const onBeatsForged = async (next: BeatDTO[]) => {
    setBeats(next);
    beatSaver.schedule(next);
    await beatSaver.flush();
    const composed = next.map((b) => b.forged).filter(Boolean).join("");
    setProse(composed);
    setStep("FORGED");
    proseSaver.schedule({ html: composed, step: "FORGED" });
    await proseSaver.flush();
  };

  const finishForge = async () => {
    await flushAll();
    if (prose !== forgedSnapshot) {
      await saveProse(id, prose, { step: after(step, "FORGED") ? undefined : "FORGED", snapshot: "FORGED" });
      setForgedSnapshot(prose);
    }
    await goTo("review");
  };

  const onForgeFinished = async (html: string) => {
    await flushAll();
    setProse(html);
    if (!after(step, "FORGED")) setStep("FORGED");
    await saveProse(id, html, { step: after(step, "FORGED") ? undefined : "FORGED", snapshot: "FORGED" });
    setForgedSnapshot(html);
  };

  const onReviewed = async (r: ReviewState) => {
    setReview(r);
    await saveReview(id, r, true);
    if (!after(step, "AI_REVIEWED")) setStep("AI_REVIEWED");
  };

  const onReviewChange = (r: ReviewState) => {
    setReview(r);
    reviewSaver.schedule(r);
  };

  const onRevised = async (html: string) => {
    setProse(html);
    await saveProse(id, html, { step: "AI_REVISED", snapshot: "AI_REVISED" });
    setStep("AI_REVISED");
  };

  const onAuthorEdit = (html: string) => {
    setProse(html);
    const move = !after(step, "AUTHOR_REVIEW") && step !== "AUTHOR_REVIEW";
    if (move) setStep("AUTHOR_REVIEW");
    proseSaver.schedule({ html, step: move ? "AUTHOR_REVIEW" : undefined });
  };

  const onFinalize = async (changes: StateChangeDTO) => {
    await flushAll();
    await finalizeChapter(id, changes);
    setStep("FINAL");
    router.refresh();
  };

  const onReopen = async () => {
    await reopenChapter(id);
    setStep("AUTHOR_REVIEW");
    router.refresh();
  };

  const applySuggestion = (option: SuggestionOption) => {
    // Pitch usulan selalu diawali "POV: <nama>." -> tempel ke tiap adegan supaya Forge tahu sudut pandangnya.
    const pov = /^\s*POV:\s*([^.\n]+)/i.exec(option.pitch)?.[1]?.trim();
    const suggested: BeatDTO[] = option.beats.map((content) => ({
      input: "AI_SUGGESTED",
      content: pov && !/^\s*POV:/i.test(content) ? `POV: ${pov}\n${content}` : content,
      forged: "",
    }));
    const kept = beats.filter((b) => b.content.trim() || b.forged);
    onBeatsChange([...kept, ...suggested]);
    // Judul bawaan ("Chapter 12") diganti judul usulan; judul buatan penulis tidak disentuh.
    if (/^Chapter \d+$/.test(title.trim()) && option.title.trim()) {
      setTitle(option.title.trim());
      void renameChapter(id, option.title.trim());
    }
  };

  const runAutopilot = () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
    autopilotRef.current?.run();
  };

  const onDelete = async () => {
    if (!confirm(`Hapus "${title}" beserta semua adegan, versi, dan catatannya? Tidak bisa dibatalkan.`)) return;
    await deleteChapter(id);
    router.push("/workspace");
  };

  return (
    <main className="min-h-screen bg-zinc-950 text-zinc-200">
      <header className="sticky top-0 z-10 border-b border-zinc-800 bg-zinc-950/95 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-2 sm:px-6">
          <Link href="/workspace" className="text-zinc-400 hover:text-emerald-400" aria-label="Kembali ke peta cerita">
            <ArrowLeft size={18} />
          </Link>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[11px] uppercase tracking-wider text-zinc-500">
              {chapter.arc && chapter.subArc
                ? `Arc ${chapter.arc.order} · ${chapter.arc.order}.${chapter.subArc.order} ${chapter.subArc.title}`
                : "Belum ditempatkan"}
            </p>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onBlur={() => title !== chapter.title && renameChapter(id, title)}
              disabled={locked || autopilotRunning}
              className="w-full bg-transparent font-semibold text-zinc-100 outline-none disabled:opacity-70"
              aria-label="Judul chapter"
            />
          </div>
          {saveStatus === "error" ? (
            <button
              onClick={() => void flushAll()}
              className="flex shrink-0 items-center gap-1 rounded-md border border-red-800 bg-red-950/60 px-2 py-1 text-[11px] text-red-200 hover:bg-red-900/60"
            >
              <RotateCcw size={12} /> Gagal menyimpan, coba lagi
            </button>
          ) : (
            <span className="shrink-0 text-[11px] text-zinc-500">{STATUS_TEXT[saveStatus]}</span>
          )}
        </div>
        <nav className="mx-auto flex max-w-5xl gap-1 overflow-x-auto px-4 pb-2 sm:px-6">
          {TABS.map((t, i) => (
            <button
              key={t.key}
              ref={(el) => {
                tabRefs.current[t.key] = el;
              }}
              onClick={() => goTo(t.key)}
              disabled={autopilotRunning}
              className={`shrink-0 rounded-full px-3 py-1 text-xs disabled:cursor-not-allowed disabled:opacity-50 ${
                tab === t.key ? "bg-emerald-700 text-white" : "bg-zinc-900 text-zinc-400 hover:bg-zinc-800"
              }`}
            >
              {i + 1}. {t.label}
            </button>
          ))}
        </nav>
      </header>

      <div className="mx-auto max-w-5xl space-y-4 px-4 py-5 sm:px-6">
        {!chapter.subArc && (
          <div className="flex flex-col gap-2 rounded-lg border border-amber-900/60 bg-amber-950/20 p-3 text-sm sm:flex-row sm:items-center">
            <span className="flex-1 text-amber-300">Chapter ini belum masuk sub-arc. AI tidak tahu posisinya di cerita.</span>
            <AssignChapter chapterId={id} options={subArcOptions} />
          </div>
        )}
        <p className="text-xs text-zinc-500">Status: {STEP_LABEL[step]}</p>

        {(autopilotAvailable && (tab === "plan" || tab === "forge" || tab === "review" || tab === "revise")) ||
        autopilotRunning ? (
          <AutopilotPanel
            ref={autopilotRef}
            staleBeats={staleBeats}
            onRunningChange={setAutopilotRunning}
            chapterId={id}
            step={step}
            beats={beats}
            prose={prose}
            forgedSnapshot={forgedSnapshot}
            review={review}
            onBeatForged={onBeatForged}
            onForgeFinished={onForgeFinished}
            onReviewed={onReviewed}
            onRevised={onRevised}
            onDone={(warning) => {
              setAutopilotWarning(warning ?? null);
              void flushAll().then(() => {
                setTab("author");
                window.scrollTo({ top: 0, behavior: "smooth" });
              });
            }}
          />
        ) : null}
        {tab === "plan" && (
          <PlanStep
            beats={beats}
            onChange={onBeatsChange}
            subArc={chapter.subArc}
            locked={locked || autopilotRunning}
            onNext={() => goTo("forge")}
            onAutopilot={autopilotAvailable ? runAutopilot : undefined}
            staleBeats={staleBeats}
            suggestPanel={<SuggestPanel chapterId={id} onUse={applySuggestion} />}
          />
        )}
        {tab === "forge" && (
          <ForgeStep
            chapterId={id}
            beats={beats}
            prose={prose}
            locked={locked || autopilotRunning}
            hasLaterWork={after(step, "FORGED")}
            staleBeats={staleBeats}
            onBeatsForged={onBeatsForged}
            onNext={finishForge}
          />
        )}
        {tab === "review" && (
          <ReviewStep
            chapterId={id}
            prose={prose}
            review={review}
            locked={locked || autopilotRunning}
            onReviewed={onReviewed}
            onChange={onReviewChange}
            onNext={() => goTo("revise")}
          />
        )}
        {tab === "revise" && (
          <ReviseStep
            chapterId={id}
            prose={prose}
            review={review}
            locked={locked || autopilotRunning}
            beforeRevise={flushAll}
            onRevised={onRevised}
            onNext={() => goTo("author")}
          />
        )}
        {tab === "author" && (
          <AuthorStep
            chapterId={id}
            prose={prose}
            forgedSnapshot={forgedSnapshot}
            locked={locked}
            autopilotWarning={autopilotWarning}
            onDismissWarning={() => setAutopilotWarning(null)}
            onChange={onAuthorEdit}
            onSnapshot={async () => {
              await flushAll();
              await saveProse(id, prose, { snapshot: "AUTHOR_REVIEW" });
            }}
            onNext={() => goTo("final")}
          />
        )}
        {tab === "final" && (
          <FinalStep
            chapterId={id}
            prose={prose}
            locked={locked}
            assigned={Boolean(chapter.subArc)}
            options={finalOptions}
            initial={chapter.stateChanges}
            memory={chapter.memory}
            reviewed={review !== null}
            detection={finalDetection}
            onDetected={setFinalDetection}
            onFinalize={onFinalize}
            onReopen={onReopen}
          />
        )}

        {/* Tombol hapus di bawah halaman, jauh dari tab dan status simpan, supaya tidak tersentuh di HP. */}
        <div className="border-t border-zinc-900 pt-6">
          <button
            onClick={onDelete}
            disabled={autopilotRunning}
            className="flex items-center gap-1.5 text-xs text-zinc-600 hover:text-red-400 disabled:opacity-40"
          >
            <Trash2 size={14} /> Hapus chapter ini
          </button>
        </div>
      </div>
    </main>
  );
}
