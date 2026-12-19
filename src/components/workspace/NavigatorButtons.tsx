"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, Loader2, Plus } from "lucide-react";
import { assignChapter, createChapter, moveChapter, seedInitialLore } from "@/app/actions/story";
import type { SubArcOption } from "@/lib/story/types";

export function NewChapterButton({ subArcId }: { subArcId: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button
      onClick={() =>
        start(async () => {
          const id = await createChapter(subArcId);
          router.push(`/workspace/chapter/${id}`);
        })
      }
      disabled={pending}
      className="flex min-h-10 shrink-0 items-center gap-1 rounded-md border border-emerald-800 px-3 text-xs text-emerald-400 hover:bg-emerald-950 disabled:opacity-50 sm:min-h-8"
    >
      {pending ? <Loader2 size={12} className="animate-spin" /> : <Plus size={12} />} Chapter
    </button>
  );
}

export function AssignChapter({ chapterId, options }: { chapterId: string; options: SubArcOption[] }) {
  const router = useRouter();
  const [value, setValue] = useState("");
  const [pending, start] = useTransition();
  return (
    <div className="flex gap-2">
      <select
        value={value}
        onChange={(e) => setValue(e.target.value)}
        className="min-w-0 flex-1 rounded-md border border-zinc-700 bg-zinc-950 px-2 py-1 text-sm sm:w-56"
      >
        <option value="">Pilih sub-arc…</option>
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.label}
          </option>
        ))}
      </select>
      <button
        disabled={!value || pending}
        onClick={() =>
          start(async () => {
            await assignChapter(chapterId, value);
            router.refresh();
          })
        }
        className="rounded-md bg-emerald-800 px-3 py-1 text-sm text-white disabled:opacity-40"
      >
        {pending ? "…" : "Tempatkan"}
      </button>
    </div>
  );
}

/** Tombol "Isi lore awal" saat database production masih kosong. */
export function SeedButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async () => {
    setBusy(true);
    setError(null);
    try {
      await seedInitialLore();
      router.refresh();
    } catch {
      setError("Gagal mengisi lore. Coba lagi.");
      setBusy(false);
    }
  };
  return (
    <div className="space-y-2">
      <button
        onClick={run}
        disabled={busy}
        className="rounded-md bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-600 disabled:opacity-50"
      >
        {busy ? "Mengisi…" : "Isi lore awal"}
      </button>
      {error && <p className="text-sm text-red-400">{error}</p>}
    </div>
  );
}

/** Tombol naik/turun untuk mengubah urutan chapter di dalam sub-arc. */
export function MoveChapterButtons({ chapterId, first, last }: { chapterId: string; first: boolean; last: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const move = (direction: number) =>
    start(async () => {
      await moveChapter(chapterId, direction);
      router.refresh();
    });
  const cls = "rounded p-2 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200 disabled:opacity-25 sm:p-1";
  return (
    <div className="flex shrink-0 items-center">
      <button aria-label="Geser naik" title="Geser naik" disabled={first || pending} onClick={() => move(-1)} className={cls}>
        <ArrowUp size={14} />
      </button>
      <button aria-label="Geser turun" title="Geser turun" disabled={last || pending} onClick={() => move(1)} className={cls}>
        <ArrowDown size={14} />
      </button>
    </div>
  );
}
