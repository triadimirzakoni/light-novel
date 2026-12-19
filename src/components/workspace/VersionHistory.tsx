// src/components/workspace/VersionHistory.tsx
// Riwayat versi prosa chapter: lihat versi lama dan pulihkan.
"use client";

import { useState } from "react";
import { History, Loader2, RotateCcw } from "lucide-react";
import { getVersionContent, listVersions, restoreVersion, type VersionSummary } from "@/app/actions/story";
import { sanitizeHtml } from "@/lib/text";
import { STEP_LABEL } from "./StepBadge";

const TIME = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export function VersionHistory({
  chapterId,
  locked,
  disabled,
  beforeRestore,
  onRestored,
}: {
  chapterId: string;
  locked: boolean;
  disabled: boolean;
  /** Simpan editan yang tertunda sebelum memulihkan. */
  beforeRestore: () => Promise<void>;
  onRestored: (html: string) => void;
}) {
  const [versions, setVersions] = useState<VersionSummary[] | null>(null);
  const [preview, setPreview] = useState<{ id: string; html: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setError(null);
    setBusy("list");
    try {
      setVersions(await listVersions(chapterId));
    } catch {
      setError("Riwayat gagal dimuat.");
    } finally {
      setBusy(null);
    }
  };

  const show = async (versionId: string) => {
    if (preview?.id === versionId) return setPreview(null);
    setBusy(versionId);
    try {
      setPreview({ id: versionId, html: await getVersionContent(versionId) });
    } catch {
      setError("Versi gagal dibuka.");
    } finally {
      setBusy(null);
    }
  };

  const restore = async (v: VersionSummary) => {
    if (!confirm(`Pulihkan versi ${TIME.format(new Date(v.createdAt))} (${v.words} kata)? Teks sekarang disimpan dulu di riwayat.`)) return;
    setBusy(v.id);
    setError(null);
    try {
      await beforeRestore();
      const html = await restoreVersion(chapterId, v.id);
      onRestored(html);
      setPreview(null);
      await load();
    } catch {
      setError("Gagal memulihkan versi. Teks sekarang tidak diubah.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <details
      className="rounded-lg border border-zinc-800 bg-zinc-900/30 p-3 text-sm"
      onToggle={(e) => {
        if ((e.currentTarget as HTMLDetailsElement).open && versions === null) void load();
      }}
    >
      <summary className="flex cursor-pointer items-center gap-2 text-zinc-300">
        <History size={14} /> Riwayat versi
        {busy === "list" && <Loader2 size={12} className="animate-spin" />}
      </summary>
      <p className="mt-2 text-xs text-zinc-500">
        Versi tersimpan otomatis setiap Forge, revisi, final, dan sebelum AI menimpa teksmu.
        {locked && " Buka lagi chapter ini untuk memulihkan versi."}
      </p>
      {error && <p className="mt-2 text-red-400">{error}</p>}
      {versions?.length === 0 && <p className="mt-2 text-zinc-500">Belum ada versi.</p>}
      <ul className="mt-2 space-y-1.5">
        {versions?.map((v) => (
          <li key={v.id} className="rounded-md border border-zinc-800 bg-zinc-950/60 p-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-zinc-300">{TIME.format(new Date(v.createdAt))}</span>
              <span className="rounded bg-zinc-800 px-1.5 py-0.5 text-[11px] text-zinc-300">{STEP_LABEL[v.step]}</span>
              {v.note && <span className="text-[11px] text-zinc-500">{v.note}</span>}
              <span className="text-[11px] text-zinc-500">{v.words} kata</span>
              <span className="ml-auto flex gap-1">
                <button
                  onClick={() => void show(v.id)}
                  className="min-h-8 rounded px-2 text-xs text-sky-400 hover:bg-zinc-800"
                >
                  {busy === v.id ? <Loader2 size={12} className="animate-spin" /> : preview?.id === v.id ? "Tutup" : "Lihat"}
                </button>
                {!locked && (
                  <button
                    onClick={() => void restore(v)}
                    disabled={disabled || busy !== null}
                    className="flex min-h-8 items-center gap-1 rounded px-2 text-xs text-amber-300 hover:bg-zinc-800 disabled:opacity-40"
                  >
                    <RotateCcw size={12} /> Pulihkan
                  </button>
                )}
              </span>
            </div>
            {preview?.id === v.id && (
              <div
                className="prose-novel mt-2 max-h-80 overflow-y-auto border-t border-zinc-800 pt-2 text-sm"
                dangerouslySetInnerHTML={{ __html: sanitizeHtml(preview.html) }}
              />
            )}
          </li>
        ))}
      </ul>
    </details>
  );
}
