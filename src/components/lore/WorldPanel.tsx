// src/components/lore/WorldPanel.tsx
// Bagian lore dunia (dunia, The Cost, geografi, sistem kekuatan, dst.).
"use client";

import { useState } from "react";
import { addLoreSection, deleteLoreSection, saveLoreSection } from "@/app/actions/lore";
import type { LoreSectionDTO } from "@/lib/story/types";
import { AddRow, DeleteButton, ErrorText, SaveButton, areaCls, inputCls, useAction } from "./ui";

export function WorldPanel({ sections }: { sections: LoreSectionDTO[] }) {
  return (
    <div className="space-y-4">
      <p className="text-sm text-zinc-400">
        Semua bagian di sini dikirim ke AI setiap kali menulis, mereview, dan merevisi. Tulis yang benar-benar aturan dunia;
        rahasia yang belum boleh diketahui pembaca taruh di tab Rahasia.
      </p>
      {sections.map((s) => (
        <SectionCard key={s.id} section={s} />
      ))}
      <AddRow placeholder="Judul bagian baru, mis. Faksi" button="Tambah bagian" onAdd={addLoreSection} />
    </div>
  );
}

function SectionCard({ section }: { section: LoreSectionDTO }) {
  const [title, setTitle] = useState(section.title);
  const [content, setContent] = useState(section.content);
  const { busy, error, run } = useAction();
  const dirty = title !== section.title || content !== section.content;

  return (
    <div className="space-y-2 rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
      <input
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        className={`${inputCls} font-semibold`}
        aria-label="Judul bagian"
      />
      <textarea value={content} onChange={(e) => setContent(e.target.value)} className={areaCls} aria-label="Isi bagian" />
      <div className="flex flex-wrap items-center gap-3">
        <SaveButton dirty={dirty} busy={busy} onClick={() => run(() => saveLoreSection(section.id, title, content))} />
        <DeleteButton disabled={busy} onConfirm={() => run(() => deleteLoreSection(section.id))} />
      </div>
      <ErrorText error={error} />
    </div>
  );
}
