// src/components/lore/LoreBoard.tsx
// Halaman /lore: master plan cerita yang bisa diedit (arc, dunia, tokoh, rahasia).
"use client";

import { useState } from "react";
import Link from "next/link";
import { logout } from "@/app/actions/auth";
import type { LoreBoardData } from "@/lib/story/types";
import { ArcsPanel } from "./ArcsPanel";
import { CharactersPanel } from "./CharactersPanel";
import { RevealsPanel } from "./RevealsPanel";
import { WorldPanel } from "./WorldPanel";
import { useUnsavedLoreCount } from "./ui";

type Tab = "arcs" | "world" | "characters" | "reveals";

export function LoreBoard({ data }: { data: LoreBoardData }) {
  const [tab, setTab] = useState<Tab>("arcs");
  const unsaved = useUnsavedLoreCount();
  const tabs: { key: Tab; label: string; count: number }[] = [
    { key: "arcs", label: "Arc & sub-arc", count: data.arcs.length },
    { key: "world", label: "Dunia", count: data.sections.length },
    { key: "characters", label: "Tokoh", count: data.characters.length },
    { key: "reveals", label: "Rahasia", count: data.reveals.length },
  ];

  return (
    <main className="min-h-screen bg-zinc-950 text-zinc-200">
      <header className="sticky top-0 z-10 border-b border-zinc-800 bg-zinc-950/95 backdrop-blur">
        <div className="flex items-center justify-between px-4 py-3 sm:px-6">
          <div>
            <p className="text-xs uppercase tracking-widest text-zinc-500">Master plan</p>
            <h1 className="text-lg font-bold text-emerald-500">{data.projectTitle}</h1>
          </div>
          <div className="flex items-center gap-3 text-sm">
            <Link href="/workspace" className="text-zinc-400 hover:text-emerald-400">
              Peta cerita
            </Link>
            <form action={logout}>
              <button className="text-zinc-500 hover:text-zinc-300">Keluar</button>
            </form>
          </div>
        </div>
        <nav className="flex gap-1 overflow-x-auto px-4 pb-2 sm:px-6" aria-label="Bagian lore">
          {tabs.map((t) => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`flex min-h-9 shrink-0 items-center rounded-full px-3 text-sm sm:min-h-7 ${
                tab === t.key ? "bg-emerald-700 text-white" : "bg-zinc-900 text-zinc-400 hover:text-zinc-200"
              }`}
            >
              {t.label} <span className="opacity-60">{t.count}</span>
            </button>
          ))}
        </nav>
      </header>

      {/* Semua panel tetap terpasang (hanya disembunyikan) supaya isian yang belum disimpan tidak hilang saat pindah tab. */}
      <div className="mx-auto max-w-4xl px-4 pt-6 pb-24 sm:px-6">
        <div hidden={tab !== "arcs"}>
          <ArcsPanel arcs={data.arcs} />
        </div>
        <div hidden={tab !== "world"}>
          <WorldPanel sections={data.sections} />
        </div>
        <div hidden={tab !== "characters"}>
          <CharactersPanel characters={data.characters} />
        </div>
        <div hidden={tab !== "reveals"}>
          <RevealsPanel reveals={data.reveals} />
        </div>
      </div>
      {unsaved > 0 && (
        <p
          role="status"
          className="fixed inset-x-0 bottom-0 z-10 border-t border-amber-900/60 bg-amber-950/95 px-4 pt-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] text-center text-xs text-amber-200"
        >
          {unsaved} bagian belum disimpan. Tekan tombol Simpan hijau di kartunya.
        </p>
      )}
    </main>
  );
}
