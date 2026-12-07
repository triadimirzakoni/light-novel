"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Plus } from "lucide-react";
import { assignChapter, createChapter } from "@/app/actions/story";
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
      className="flex shrink-0 items-center gap-1 rounded-md border border-emerald-800 px-2 py-1 text-xs text-emerald-400 hover:bg-emerald-950 disabled:opacity-50"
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
