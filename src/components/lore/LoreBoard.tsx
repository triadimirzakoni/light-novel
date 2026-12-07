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

type Tab = "arcs" | "world" | "characters" | "reveals";

export function LoreBoard({ data }: { data: LoreBoardData }) {
  const [tab, setTab] = useState<Tab>("arcs");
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
              className={`shrink-0 rounded-full px-3 py-1 text-sm ${
                tab === t.key ? "bg-emerald-700 text-white" : "bg-zinc-900 text-zinc-400 hover:text-zinc-200"
              }`}
            >
              {t.label} <span className="opacity-60">{t.count}</span>
            </button>
          ))}
        </nav>
      </header>

      <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6">
        {tab === "arcs" && <ArcsPanel arcs={data.arcs} />}
        {tab === "world" && <WorldPanel sections={data.sections} />}
        {tab === "characters" && <CharactersPanel characters={data.characters} />}
        {tab === "reveals" && <RevealsPanel reveals={data.reveals} />}
      </div>
    </main>
  );
}
