"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Check, Rocket, RotateCcw, Trash2 } from "lucide-react";
import { htmlToParagraphs } from "@/lib/text";
import {
  deleteChapter,
  finalizeChapter,
  renameChapter,
  reopenChapter,
  saveBeats,
  setChapterStep,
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
import { isReviewStale, markApplied } from "@/lib/story/review";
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
import { VersionHistory } from "./VersionHistory";
import { PublishPanel } from "./PublishPanel";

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

/** Langkah yang perlu dikerjakan berikutnya (beda dengan tab pembuka: Rencana berisi -> Forge, Review Kamu -> Final). */
function nextTabForStep(step: ChapterStepKey, hasPlan: boolean): Tab | null {
  switch (step) {
    case "PLAN":
    case "DRAFT":
      return hasPlan ? "forge" : "plan";
    case "FORGED":
      return "review";
    case "AI_REVIEWED":
      return "revise";
    case "AI_REVISED":
      return "author";
    case "AUTHOR_REVIEW":
      return "final";
    case "FINAL":
      return null;
  }
}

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

/** Langkah minimal agar sebuah tab dianggap selesai. */
const TAB_DONE_AT: Record<Tab, ChapterStepKey> = {
  plan: "FORGED",
  forge: "FORGED",
  review: "AI_REVIEWED",
  revise: "AI_REVISED",
  author: "FINAL",
  final: "FINAL",
};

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
  memoryGaps = [],
}: {
  chapter: ChapterDTO;
  finalOptions: FinalOptions;
  subArcOptions: SubArcOption[];
  /** Chapter final sebelumnya yang belum punya memori AI. */
  memoryGaps?: string[];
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
  const [review, setReviewState] = useState<ReviewState | null>(chapter.review);
  // Autopilot memanggil handler berurutan dalam satu run: simpan review terbaru di ref
  // supaya langkah berikutnya tidak membaca nilai lama dari closure.
  const reviewRef = useRef<ReviewState | null>(chapter.review);
  const setReview = (r: ReviewState | null) => {
    reviewRef.current = r;
    setReviewState(r);
  };
  const locked = step === "FINAL";
  const [autopilotRunning, setAutopilotRunning] = useState(false);
  const [autopilotWarning, setAutopilotWarning] = useState<string | null>(null);
  const autopilotRef = useRef<AutopilotHandle>(null);
  const [finalDetection, setFinalDetection] = useState<FinalDetection | null>(null);
  const staleBeats = useStaleBeats(id, beats);
  // Autopilot hanya sampai satu putaran revisi: setelah Revisi AI, lanjutkan manual di Review Kamu.
  const autopilotAvailable = !locked && !after(step, "AI_REVIEWED");

  // Status per tab untuk stepper: selesai, langkah berikutnya, atau basi (perlu diulang).
  const paragraphs = useMemo(() => htmlToParagraphs(prose), [prose]);
  const reviewStale = isReviewStale(review, paragraphs);
  const hasPlan = beats.some((b) => b.content.trim());
  const nextTab = nextTabForStep(step, hasPlan);
  const tabState = (t: Tab): "done" | "next" | "stale" | "todo" => {
    if (t === "forge" && staleBeats.size > 0) return "stale";
    if (t === "review" && reviewStale && step !== "FINAL") return "stale";
    if (t === nextTab) return "next";
    if (t === "plan" && hasPlan) return "done";
    const doneAt = TAB_DONE_AT[t];
    if (step === doneAt || after(step, doneAt)) return t === "review" && !review ? "todo" : "done";
    return "todo";
  };
  const [titleError, setTitleError] = useState(false);

  // Sembunyikan bar bawah saat penulis mengetik (di HP keyboard sudah memakan layar).
  const [typing, setTyping] = useState(false);
  useEffect(() => {
    const isField = (el: EventTarget | null) =>
      el instanceof HTMLElement && (el.isContentEditable || el.tagName === "TEXTAREA" || (el.tagName === "INPUT" && (el as HTMLInputElement).type === "text"));
    const onIn = (e: FocusEvent) => isField(e.target) && setTyping(true);
    const onOut = (e: FocusEvent) => isField(e.target) && setTyping(false);
    document.addEventListener("focusin", onIn);
    document.addEventListener("focusout", onOut);
    return () => {
      document.removeEventListener("focusin", onIn);
      document.removeEventListener("focusout", onOut);
    };
  }, []);

  // Toolbar editor menempel tepat di bawah header, berapa pun tinggi header (tab, pesan error judul).
  const mainRef = useRef<HTMLElement>(null);
  const headerRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const header = headerRef.current;
    const main = mainRef.current;
    if (!header || !main) return;
    const ro = new ResizeObserver(() => main.style.setProperty("--chapter-header-h", `${header.offsetHeight + 8}px`));
    ro.observe(header);
    return () => ro.disconnect();
  }, []);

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

  /** appliedIssues: catatan review yang baru diterapkan (centangnya dilepas, ditandai Diterapkan). */
  const onRevised = async (html: string, appliedIssues: string[] = []) => {
    setProse(html);
    await saveProse(id, html, { step: "AI_REVISED", snapshot: "AI_REVISED" });
    setStep("AI_REVISED");
    const current = reviewRef.current;
    if (current && appliedIssues.length) {
      const next = markApplied(current, appliedIssues);
      setReview(next);
      await saveReview(id, next, false);
    }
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
    // Judul bawaan ("Chapter 12") jadi "Chapter 12: <judul Inggris usulan>"; judul buatan penulis tidak disentuh.
    // Judul usulan berbahasa Indonesia tidak pernah dipakai sebagai judul chapter (novelnya berbahasa Inggris).
    const numbered = /^Chapter (\d+)$/.exec(title.trim());
    if (numbered && option.chapterTitle?.trim()) {
      const next = `Chapter ${numbered[1]}: ${option.chapterTitle.trim()}`;
      setTitle(next);
      void renameChapter(id, next);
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
    <main ref={mainRef} className="min-h-screen bg-zinc-950 text-zinc-200">
      <header ref={headerRef} className="sticky top-0 z-10 border-b border-zinc-800 bg-zinc-950/95 backdrop-blur">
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
              onBlur={() => {
                if (title === chapter.title) return;
                setTitleError(false);
                renameChapter(id, title).catch(() => setTitleError(true));
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") e.currentTarget.blur();
              }}
              disabled={locked || autopilotRunning}
              className="w-full bg-transparent font-semibold text-zinc-100 outline-none disabled:opacity-70"
              aria-label="Judul chapter"
            />
            {titleError && (
              <p role="alert" className="flex items-center gap-2 text-xs text-red-400">
                Judul gagal disimpan.
                <button
                  onClick={() => {
                    setTitleError(false);
                    renameChapter(id, title).catch(() => setTitleError(true));
                  }}
                  className="underline hover:text-red-300"
                >
                  Coba lagi
                </button>
              </p>
            )}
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
          {TABS.map((t, i) => {
            const state = tabState(t.key);
            return (
              <button
                key={t.key}
                ref={(el) => {
                  tabRefs.current[t.key] = el;
                }}
                onClick={() => goTo(t.key)}
                disabled={autopilotRunning}
                aria-current={tab === t.key ? "step" : undefined}
                title={state === "stale" ? "Perlu diulang: isinya berubah" : state === "next" ? "Langkah berikutnya" : undefined}
                className={`flex min-h-9 shrink-0 items-center gap-1 rounded-full px-3.5 text-xs disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-7 ${
                  tab === t.key
                    ? "bg-emerald-700 text-white"
                    : state === "next"
                      ? "bg-zinc-900 text-emerald-300 ring-1 ring-emerald-600/70 hover:bg-zinc-800"
                      : "bg-zinc-900 text-zinc-400 hover:bg-zinc-800"
                }`}
              >
                {state === "done" && <Check size={12} className={tab === t.key ? "text-white" : "text-emerald-500"} />}
                {state === "stale" && <span className="h-1.5 w-1.5 rounded-full bg-amber-400" aria-hidden />}
                {i + 1}. {t.label}
                {state !== "todo" && (
                  <span className="sr-only">
                    {state === "done" ? " (selesai)" : state === "next" ? " (berikutnya)" : " (perlu diulang)"}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </header>

      <div className="mx-auto max-w-5xl space-y-4 px-4 pt-5 pb-[calc(6rem+env(safe-area-inset-bottom))] sm:px-6 sm:pb-5">
        {!chapter.subArc && (
          <div className="flex flex-col gap-2 rounded-lg border border-amber-900/60 bg-amber-950/20 p-3 text-sm sm:flex-row sm:items-center">
            <span className="flex-1 text-amber-300">Chapter ini belum masuk sub-arc. AI tidak tahu posisinya di cerita.</span>
            <AssignChapter chapterId={id} options={subArcOptions} />
          </div>
        )}
        {memoryGaps.length > 0 && (
          <p className="rounded-lg border border-amber-900/60 bg-amber-950/20 p-3 text-sm text-amber-300">
            Chapter sebelumnya belum punya memori: {memoryGaps.join(", ")}. AI bisa lupa apa yang terjadi di sana.
            Buka chapter itu, lalu tekan &quot;Buat memori&quot; di tab Final.
          </p>
        )}
        <p className="hidden text-xs text-zinc-500 sm:block">Status: {STEP_LABEL[step]}</p>

        {!autopilotRunning && !typing && nextTab !== null && nextTab !== tab && (
          // Di HP menempel di bawah layar (dekat jempol); di layar lebar jadi baris biasa.
          <div className="fixed inset-x-0 bottom-0 z-10 flex items-center gap-2 border-t border-zinc-800 bg-zinc-950/95 px-4 pt-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] backdrop-blur sm:static sm:rounded-lg sm:border sm:bg-zinc-900/40 sm:px-3 sm:py-2">
            <span className="min-w-0 flex-1 truncate text-xs text-zinc-400">
              Berikutnya: <span className="text-zinc-200">{TABS.find((t) => t.key === nextTab)?.label}</span>
            </span>
            {autopilotAvailable && (tab === "plan" || tab === "forge" || tab === "review" || tab === "revise") && (
              <button
                onClick={runAutopilot}
                className="flex min-h-10 items-center gap-1.5 rounded-md border border-violet-800 px-3 text-xs text-violet-200 hover:bg-violet-950/60 sm:min-h-8"
              >
                <Rocket size={13} /> Autopilot
              </button>
            )}
            <button
              onClick={() => void goTo(nextTab)}
              className="flex min-h-10 items-center gap-1.5 rounded-md bg-emerald-700 px-3.5 text-xs font-medium text-white hover:bg-emerald-600 sm:min-h-8"
            >
              Buka <ArrowRight size={13} />
            </button>
          </div>
        )}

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
              void flushAll().then(async () => {
                // Autopilot selesai = penulis sekarang di Review Kamu: status ikut pindah.
                setStep("AUTHOR_REVIEW");
                setTab("author");
                window.scrollTo({ top: 0, behavior: "smooth" });
                await setChapterStep(id, "AUTHOR_REVIEW");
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
            title={title}
            review={review}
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
            title={title}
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

        {tab === "final" && <PublishPanel title={title} prose={prose} />}

        {(tab === "author" || tab === "final" || tab === "revise") && (
          <VersionHistory
            chapterId={id}
            locked={locked}
            disabled={autopilotRunning}
            beforeRestore={flushAll}
            onRestored={(html) => setProse(html)}
          />
        )}

        {/* Tombol hapus di bawah halaman, jauh dari tab dan status simpan, supaya tidak tersentuh di HP. */}
        {locked ? (
          <p className="border-t border-zinc-900 pt-6 text-xs text-zinc-400">Chapter final tidak bisa dihapus. Buka lagi dulu bila memang ingin menghapusnya.</p>
        ) : (
        <div className="border-t border-zinc-900 pt-6">
          <button
            onClick={onDelete}
            disabled={autopilotRunning}
            className="flex items-center gap-1.5 text-xs text-zinc-600 hover:text-red-400 disabled:opacity-40"
          >
            <Trash2 size={14} /> Hapus chapter ini
          </button>
        </div>
        )}
      </div>
    </main>
  );
}
