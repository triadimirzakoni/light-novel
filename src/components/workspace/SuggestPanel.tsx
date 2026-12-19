"use client";

import { useState } from "react";
import { Lightbulb, Loader2 } from "lucide-react";
import { requestSuggestions } from "@/lib/ai/api-client";
import type { SuggestionOption } from "@/lib/story/types";

/** Usulan AI untuk isi chapter: 3 pilihan, masing-masing berupa daftar adegan garis besar. */
export function SuggestPanel({ chapterId, onUse }: { chapterId: string; onUse: (option: SuggestionOption) => void }) {
  const [open, setOpen] = useState(false);
  const [guidance, setGuidance] = useState("");
  const [options, setOptions] = useState<SuggestionOption[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [used, setUsed] = useState<number | null>(null);

  const run = async () => {
    setLoading(true);
    setError(null);
    setUsed(null);
    const res = await requestSuggestions(chapterId, guidance);
    setLoading(false);
    if (res.error || !res.options) setError(res.error ?? "Usulan AI gagal.");
    else setOptions(res.options);
  };

  return (
    <details
      open={open}
      onToggle={(e) => setOpen(e.currentTarget.open)}
      className="rounded-xl border border-sky-900/60 bg-sky-950/10 p-3"
    >
      <summary className="flex cursor-pointer items-center gap-2 text-sm font-medium text-sky-300">
        <Lightbulb size={14} />
        {used !== null && options?.[used] && !open
          ? `Usulan dipakai: ${options[used].title}. Lihat pilihan lain`
          : "Bingung chapter ini isinya apa? Minta usulan AI"}
      </summary>
      <div className="mt-3 space-y-3">
        <p className="text-xs text-zinc-400">
          AI melihat tujuan sub-arc, rencana arc, ringkasan dan fakta chapter sebelumnya, lalu memberi 3 pilihan alur.
        </p>
        <textarea
          value={guidance}
          onChange={(e) => setGuidance(e.target.value)}
          placeholder="Arahan (opsional), mis. fokus ke Elara yang mulai curiga pada Sebastian"
          className="field-sizing-content min-h-14 w-full rounded-md border border-zinc-800 bg-zinc-950 p-2 text-sm outline-none focus:border-sky-700"
        />
        <button
          onClick={run}
          disabled={loading}
          className="flex items-center gap-2 rounded-md bg-sky-800 px-3 py-1.5 text-sm text-white hover:bg-sky-700 disabled:opacity-40"
        >
          {loading ? <Loader2 size={14} className="animate-spin" /> : <Lightbulb size={14} />}
          {options ? "Minta usulan lain" : "Minta usulan"}
        </button>
        {error && <p className="text-sm text-red-400">{error}</p>}

        {options?.map((o, i) => (
          <div key={i} className="rounded-lg border border-zinc-800 bg-zinc-950/60 p-3">
            <p className="font-medium text-zinc-100">{o.title}</p>
            {o.pitch && <p className="mt-0.5 text-sm text-zinc-400">{o.pitch}</p>}
            <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-zinc-300">
              {o.beats.map((b, j) => (
                <li key={j} className="whitespace-pre-wrap">
                  {b}
                </li>
              ))}
            </ol>
            <button
              onClick={() => {
                onUse(o);
                setUsed(i);
                setOpen(false);
              }}
              className="mt-2 rounded-md border border-sky-800 px-3 py-1 text-xs text-sky-300 hover:bg-sky-950"
            >
              {used === i ? "Ditambahkan ✓" : "Pakai usulan ini"}
            </button>
          </div>
        ))}
        {used !== null && (
          <p className="text-xs text-zinc-500">
            Adegan usulan ditambahkan di bawah sebagai &quot;Dari usulan AI&quot;, lengkap dengan POV-nya. Edit sesukamu, atau
            ubah jadi Detail.
          </p>
        )}
      </div>
    </details>
  );
}
