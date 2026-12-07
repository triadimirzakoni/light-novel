// src/components/lore/RevealsPanel.tsx
// Rahasia cerita, diurutkan sesuai rencana kapan terbuka ke pembaca.
"use client";

import { useState } from "react";
import { addReveal, deleteReveal, moveReveal, saveReveal } from "@/app/actions/lore";
import type { RevealDTO } from "@/lib/story/types";
import { AddRow, DeleteButton, ErrorText, MoveButtons, SaveButton, areaCls, useAction } from "./ui";

export function RevealsPanel({ reveals }: { reveals: RevealDTO[] }) {
  return (
    <div className="space-y-4">
      <p className="text-sm text-zinc-400">
        Urutan = rencana urutan terbuka ke pembaca. Selama belum ditandai terbuka di langkah Final sebuah chapter, AI penulis
        tidak diberi tahu isinya dan AI reviewer menandai kebocorannya.
      </p>
      <ul className="space-y-2">
        {reveals.map((r, i) => (
          <RevealRow key={r.id} reveal={r} first={i === 0} last={i === reveals.length - 1} />
        ))}
      </ul>
      <AddRow placeholder="Rahasia baru (masuk ke urutan paling akhir)" button="Tambah rahasia" onAdd={addReveal} multiline />
    </div>
  );
}

function RevealRow({ reveal, first, last }: { reveal: RevealDTO; first: boolean; last: boolean }) {
  const [value, setValue] = useState(reveal.text);
  const { busy, error, run } = useAction();
  const dirty = value !== reveal.text;
  const opened = reveal.revealedIn.length > 0;

  return (
    <li className={`space-y-2 rounded-lg border p-3 ${opened ? "border-sky-900/60 bg-sky-950/10" : "border-zinc-800 bg-zinc-900/60"}`}>
      <div className="flex items-start gap-2">
        <span className="mt-1.5 w-7 shrink-0 text-sm font-bold text-zinc-500">#{reveal.order}</span>
        <textarea value={value} onChange={(e) => setValue(e.target.value)} className={areaCls} aria-label={`Rahasia ${reveal.order}`} />
        <MoveButtons first={first} last={last} disabled={busy} onMove={(d) => run(() => moveReveal(reveal.id, d))} />
      </div>
      <div className="flex flex-wrap items-center gap-3 pl-9">
        <span className={`text-xs ${opened ? "text-sky-400" : "text-zinc-500"}`}>
          {opened ? `Terbuka di: ${reveal.revealedIn.join(", ")}` : "Masih terkunci"}
        </span>
        <SaveButton dirty={dirty} busy={busy} onClick={() => run(() => saveReveal(reveal.id, value))} />
        <DeleteButton
          disabled={busy}
          warning={opened ? "Catatan terbukanya di chapter final ikut terhapus." : undefined}
          onConfirm={() => run(() => deleteReveal(reveal.id))}
        />
      </div>
      <ErrorText error={error} />
    </li>
  );
}
