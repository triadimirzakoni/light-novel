"use client";

import { useState } from "react";
import { Loader2, Lock, Unlock } from "lucide-react";
import { STAGES, STAGE_LABEL, stageIndex, type StageKey } from "@/lib/story/stages";
import type { FinalOptions, StateChangeDTO } from "@/lib/story/types";
import { ProseView } from "../ProseEditor";

export function FinalStep({
  prose,
  locked,
  assigned,
  options,
  initial,
  memory,
  onFinalize,
  onReopen,
}: {
  prose: string;
  locked: boolean;
  assigned: boolean;
  options: FinalOptions;
  initial: StateChangeDTO;
  memory: { summary: string; facts: string[] } | null;
  onFinalize: (changes: StateChangeDTO) => Promise<void>;
  onReopen: () => Promise<void>;
}) {
  const [stages, setStages] = useState<Record<string, StageKey | "">>(() =>
    Object.fromEntries(initial.stages.map((s) => [s.characterId, s.stage])),
  );
  const [revealIds, setRevealIds] = useState<Set<string>>(() => new Set(initial.revealIds));
  const [notes, setNotes] = useState(initial.notes.join("\n"));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const changes = (): StateChangeDTO => ({
    stages: Object.entries(stages)
      .filter((e): e is [string, StageKey] => Boolean(e[1]))
      .map(([characterId, stage]) => ({ characterId, stage })),
    revealIds: [...revealIds],
    notes: notes
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean),
  });

  const act = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal.");
    } finally {
      setBusy(false);
    }
  };

  if (locked) {
    const recorded = changes();
    const nameOf = (id: string) => options.characters.find((c) => c.id === id)?.name ?? "?";
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-900 bg-emerald-950/30 p-3">
          <span className="flex items-center gap-2 text-sm text-emerald-300">
            <Lock size={14} /> Chapter ini sudah final dan dipakai sebagai acuan chapter berikutnya.
          </span>
          <button
            onClick={() => act(onReopen)}
            disabled={busy}
            className="flex items-center gap-1 rounded-md border border-zinc-700 px-3 py-1.5 text-sm text-zinc-300 hover:bg-zinc-800"
          >
            <Unlock size={14} /> Buka lagi untuk edit
          </button>
        </div>

        {(recorded.stages.length > 0 || recorded.revealIds.length > 0 || recorded.notes.length > 0) && (
          <div className="rounded-lg border border-zinc-800 p-3 text-sm text-zinc-300">
            <p className="mb-1 text-xs uppercase tracking-wider text-zinc-500">Perubahan di chapter ini</p>
            <ul className="list-disc space-y-0.5 pl-5">
              {recorded.stages.map((s) => (
                <li key={s.characterId}>
                  {nameOf(s.characterId)} naik ke {STAGE_LABEL[s.stage]}
                </li>
              ))}
              {options.lockedReveals
                .filter((r) => revealIds.has(r.id))
                .map((r) => (
                  <li key={r.id}>Rahasia #{r.order} terbuka: {r.text}</li>
                ))}
              {recorded.notes.map((n, i) => (
                <li key={i}>{n}</li>
              ))}
            </ul>
          </div>
        )}

        {memory && (
          <div className="rounded-lg border border-zinc-800 p-3 text-sm">
            <p className="mb-1 text-xs uppercase tracking-wider text-zinc-500">Memori chapter (dipakai AI di chapter berikutnya)</p>
            <p className="text-zinc-300">{memory.summary}</p>
            {memory.facts.length > 0 && (
              <ul className="mt-2 list-disc space-y-0.5 pl-5 text-zinc-400">
                {memory.facts.map((f, i) => (
                  <li key={i}>{f}</li>
                ))}
              </ul>
            )}
          </div>
        )}

        <ProseView html={prose} />
        {error && <p className="text-sm text-red-400">{error}</p>}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <p className="text-sm text-zinc-400">
        Catat apa yang berubah di chapter ini. Setelah final, chapter berikutnya otomatis memakai status baru ini (tahap
        kekuatan, rahasia yang terbuka, dan catatan kontinuitas).
      </p>

      {!assigned && (
        <p className="rounded-lg border border-amber-900/60 bg-amber-950/20 p-3 text-sm text-amber-300">
          Tempatkan chapter ini ke sebuah sub-arc dulu (di bagian atas halaman) sebelum difinalkan.
        </p>
      )}

      <section>
        <h3 className="mb-2 text-sm font-semibold text-zinc-200">Tahap kekuatan</h3>
        <div className="space-y-2">
          {options.characters.map((c) => {
            const higher = STAGES.filter((s) => stageIndex(s) > stageIndex(c.stage));
            return (
              <div key={c.id} className="flex flex-wrap items-center gap-2 text-sm">
                <span className="min-w-40 flex-1 text-zinc-300">{c.name}</span>
                <span className="text-xs text-zinc-500">sekarang {STAGE_LABEL[c.stage]}</span>
                <select
                  value={stages[c.id] ?? ""}
                  onChange={(e) => setStages({ ...stages, [c.id]: e.target.value as StageKey | "" })}
                  className="rounded-md border border-zinc-700 bg-zinc-950 px-2 py-1 text-xs"
                >
                  <option value="">Tetap</option>
                  {higher.map((s) => (
                    <option key={s} value={s}>
                      Naik ke {STAGE_LABEL[s]}
                    </option>
                  ))}
                </select>
              </div>
            );
          })}
        </div>
      </section>

      <section>
        <h3 className="mb-2 text-sm font-semibold text-zinc-200">Rahasia yang terbuka ke pembaca di chapter ini</h3>
        {options.knownReveals.length > 0 && (
          <p className="mb-2 text-xs text-zinc-500">Sudah terbuka sebelumnya: {options.knownReveals.length} rahasia.</p>
        )}
        <div className="space-y-1">
          {options.lockedReveals.map((r) => (
            <label key={r.id} className="flex cursor-pointer items-start gap-2 text-sm text-zinc-300">
              <input
                type="checkbox"
                checked={revealIds.has(r.id)}
                onChange={() => {
                  const next = new Set(revealIds);
                  if (next.has(r.id)) next.delete(r.id);
                  else next.add(r.id);
                  setRevealIds(next);
                }}
                className="mt-1 h-4 w-4 accent-emerald-600"
              />
              <span>
                <span className="text-zinc-500">#{r.order}</span> {r.text}
              </span>
            </label>
          ))}
        </div>
      </section>

      <section>
        <label htmlFor="final-notes" className="mb-1 block text-sm font-semibold text-zinc-200">
          Catatan kontinuitas lain (satu per baris)
        </label>
        <textarea
          id="final-notes"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder={"mis. Tangan kiri Kael terluka\nLyra kehilangan coronet-nya"}
          className="field-sizing-content min-h-20 w-full rounded-md border border-zinc-800 bg-zinc-950 p-3 text-sm outline-none focus:border-emerald-700"
        />
      </section>

      {error && <p className="text-sm text-red-400">{error}</p>}
      <div className="flex justify-end">
        <button
          onClick={() => act(() => onFinalize(changes()))}
          disabled={busy || !assigned || !prose.trim()}
          className="flex items-center gap-2 rounded-md bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-600 disabled:opacity-40"
        >
          {busy ? <Loader2 size={14} className="animate-spin" /> : <Lock size={14} />} Finalkan chapter
        </button>
      </div>
    </div>
  );
}
