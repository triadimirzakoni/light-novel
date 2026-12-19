"use client";

import { useRef, useState } from "react";
import { Check, Copy, Save } from "lucide-react";
import type { ReviewState } from "@/lib/story/types";
import { CheckCard } from "../CheckCard";
import { countWords, htmlToText } from "@/lib/text";
import { CommentPanel } from "../CommentPanel";
import { ProseEditor, ProseView } from "../ProseEditor";
import { useMediaQuery } from "../useMediaQuery";

export function AuthorStep({
  chapterId,
  title,
  review,
  prose,
  forgedSnapshot,
  locked,
  autopilotWarning,
  onDismissWarning,
  onChange,
  onSnapshot,
  onNext,
}: {
  chapterId: string;
  title: string;
  review: ReviewState | null;
  prose: string;
  forgedSnapshot: string | null;
  locked: boolean;
  autopilotWarning?: string | null;
  onDismissWarning?: () => void;
  onChange: (html: string) => void;
  onSnapshot: () => Promise<void>;
  onNext: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const [snapshotted, setSnapshotted] = useState(false);
  const showCompare = forgedSnapshot && forgedSnapshot !== prose;
  // Di HP pembanding dilipat dan ditaruh di bawah, supaya teks terbaru langsung terlihat.
  const wide = useMediaQuery("(min-width: 1024px)");
  const [compareOpen, setCompareOpen] = useState<boolean | null>(null);
  const editorRef = useRef<HTMLDivElement>(null);

  const copy = async () => {
    await navigator.clipboard.writeText(htmlToText(prose));
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="space-y-4">
      <CheckCard
        chapterId={chapterId}
        title={title}
        prose={prose}
        review={review}
        locked={locked}
        warning={autopilotWarning}
        editorRoot={() => editorRef.current}
        beforeFix={onSnapshot}
        onFixed={(html) => {
          onDismissWarning?.();
          onChange(html);
        }}
      />

      <p className="text-sm text-zinc-400">
        Baca dan edit langsung. Perubahanmu tersimpan otomatis.
        {showCompare &&
          (wide
            ? " Di sebelah kiri ada versi sebelum revisi AI sebagai pembanding."
            : " Versi sebelum revisi AI ada di bawah sebagai pembanding.")}
      </p>

      {!locked && <CommentPanel chapterId={chapterId} prose={prose} beforeRevise={onSnapshot} onApply={onChange} />}

      <div className={showCompare ? "grid gap-4 lg:grid-cols-2" : "mx-auto max-w-3xl"}>
        {showCompare && (
          <details
            open={compareOpen ?? wide}
            onToggle={(e) => setCompareOpen(e.currentTarget.open)}
            className="order-2 rounded-xl border border-zinc-800 bg-zinc-900/40 p-3 lg:order-1"
          >
            <summary className="cursor-pointer text-xs uppercase tracking-wider text-zinc-500">Sebelum revisi AI</summary>
            <ProseView html={forgedSnapshot} className="mt-2 opacity-70" />
          </details>
        )}
        <div ref={editorRef} className="order-1 rounded-xl border border-zinc-700 bg-zinc-900/60 p-3 lg:order-2">
          <p className="mb-2 text-xs uppercase tracking-wider text-emerald-500">Teks chapter sekarang</p>
          <ProseEditor value={prose} onChange={onChange} editable={!locked} />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 pb-14 lg:pb-0">
        <div className="flex items-center gap-3 text-xs text-zinc-500">
          <span>{countWords(prose)} kata</span>
          <button onClick={copy} className="flex items-center gap-1 hover:text-zinc-300">
            {copied ? <Check size={12} /> : <Copy size={12} />} Salin
          </button>
          {!locked && (
            <button
              onClick={async () => {
                await onSnapshot();
                setSnapshotted(true);
                setTimeout(() => setSnapshotted(false), 1500);
              }}
              className="flex items-center gap-1 hover:text-zinc-300"
            >
              {snapshotted ? <Check size={12} /> : <Save size={12} />} Simpan sebagai versi
            </button>
          )}
        </div>
        <button onClick={onNext} className="rounded-md bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-600">
          Lanjut ke Final →
        </button>
      </div>
    </div>
  );
}
