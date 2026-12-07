"use client";

import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import type { BeatDTO, BeatInputKey } from "@/lib/story/types";

const INPUT_OPTIONS: { value: BeatInputKey; label: string; placeholder: string }[] = [
  {
    value: "DETAIL",
    label: "Detail (kata per kata)",
    placeholder: "Tulis adegannya selengkap yang kamu mau. AI akan menerjemahkan dan memperkaya tanpa membuang atau mengubah urutan kejadian.",
  },
  {
    value: "OUTLINE",
    label: "Garis besar",
    placeholder: "Cukup poin-poin apa yang terjadi. AI yang membangun adegannya (dialog, gerak, suasana) tanpa menambah kejadian besar.",
  },
  {
    value: "AI_SUGGESTED",
    label: "Dari usulan AI",
    placeholder: "Isi dari usulan AI (bisa kamu edit). Diperlakukan seperti garis besar.",
  },
];

export function PlanStep({
  beats,
  onChange,
  subArc,
  locked,
  onNext,
  suggestPanel,
}: {
  beats: BeatDTO[];
  onChange: (beats: BeatDTO[]) => void;
  subArc: { order: number; title: string; goal: string } | null;
  locked: boolean;
  onNext: () => void;
  suggestPanel?: React.ReactNode;
}) {
  const update = (i: number, patch: Partial<BeatDTO>) =>
    onChange(beats.map((b, j) => (j === i ? { ...b, ...patch } : b)));
  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= beats.length) return;
    const next = [...beats];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };
  const remove = (i: number) => {
    const b = beats[i];
    if ((b.content.trim() || b.forged) && !confirm(`Hapus adegan ${i + 1}? Isi dan hasil forge-nya ikut hilang.`)) return;
    onChange(beats.filter((_, j) => j !== i));
  };
  const add = (input: BeatInputKey = "DETAIL", content = "") => onChange([...beats, { input, content, forged: "" }]);

  return (
    <div className="space-y-4">
      {subArc && (
        <div className="rounded-lg border border-zinc-800 bg-zinc-900/60 p-3 text-sm">
          <p className="text-xs uppercase tracking-wider text-zinc-500">Tujuan sub-arc {subArc.title}</p>
          <p className="mt-1 text-zinc-300">{subArc.goal}</p>
        </div>
      )}

      {!locked && suggestPanel}

      <p className="text-sm text-zinc-400">
        Pecah chapter jadi beberapa adegan. Tiap adegan boleh ditulis detail atau cukup garis besar.
      </p>

      {beats.map((b, i) => {
        const opt = INPUT_OPTIONS.find((o) => o.value === b.input) ?? INPUT_OPTIONS[0];
        return (
          <div key={i} className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-3">
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold text-emerald-500">Adegan {i + 1}</span>
              <select
                value={b.input}
                disabled={locked}
                onChange={(e) => update(i, { input: e.target.value as BeatInputKey })}
                className="rounded-md border border-zinc-700 bg-zinc-950 px-2 py-1 text-xs"
              >
                {INPUT_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
              {b.forged && <span className="text-[10px] text-sky-400">sudah di-forge</span>}
              {!locked && (
                <div className="ml-auto flex gap-1 text-zinc-500">
                  <button onClick={() => move(i, -1)} disabled={i === 0} className="rounded p-1 hover:bg-zinc-800 disabled:opacity-30" aria-label="Naik">
                    <ArrowUp size={14} />
                  </button>
                  <button
                    onClick={() => move(i, 1)}
                    disabled={i === beats.length - 1}
                    className="rounded p-1 hover:bg-zinc-800 disabled:opacity-30"
                    aria-label="Turun"
                  >
                    <ArrowDown size={14} />
                  </button>
                  <button onClick={() => remove(i)} className="rounded p-1 hover:bg-red-950 hover:text-red-400" aria-label="Hapus">
                    <Trash2 size={14} />
                  </button>
                </div>
              )}
            </div>
            <textarea
              value={b.content}
              readOnly={locked}
              onChange={(e) => update(i, { content: e.target.value })}
              placeholder={opt.placeholder}
              className="field-sizing-content min-h-28 w-full resize-y rounded-md border border-zinc-800 bg-zinc-950 p-3 text-sm leading-relaxed text-zinc-200 outline-none focus:border-emerald-700"
            />
          </div>
        );
      })}

      {!locked && (
        <button
          onClick={() => add()}
          className="flex w-full items-center justify-center gap-1 rounded-xl border border-dashed border-zinc-700 py-3 text-sm text-zinc-400 hover:border-emerald-700 hover:text-emerald-400"
        >
          <Plus size={14} /> Tambah adegan
        </button>
      )}

      <div className="flex justify-end">
        <button
          onClick={onNext}
          disabled={!beats.some((b) => b.content.trim())}
          className="rounded-md bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-600 disabled:opacity-40"
        >
          Lanjut ke Forge →
        </button>
      </div>
    </div>
  );
}
