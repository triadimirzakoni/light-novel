// src/components/lore/CharactersPanel.tsx
// Tokoh utama: profil, resonance, tahap awal, dan kemampuan per tahap.
"use client";

import { useState } from "react";
import { addCharacter, deleteCharacter, saveCharacter } from "@/app/actions/lore";
import { STAGES, STAGE_LABEL, type StageKey } from "@/lib/story/stages";
import type { CharacterDTO } from "@/lib/story/types";
import { AddRow, DeleteButton, ErrorText, SaveButton, areaCls, inputCls, labelCls, useAction } from "./ui";

export function CharactersPanel({ characters }: { characters: CharacterDTO[] }) {
  return (
    <div className="space-y-4">
      <p className="text-sm text-zinc-400">
        AI hanya memberi tokoh kemampuan sampai tahapnya saat ini. Tahap naik dicatat di langkah Final tiap chapter; tahap awal
        di sini adalah tahap di chapter pertama.
      </p>
      {characters.map((c) => (
        <CharacterCard key={c.id} character={c} />
      ))}
      <AddRow placeholder="Nama tokoh baru" button="Tambah tokoh" onAdd={addCharacter} />
    </div>
  );
}

function CharacterCard({ character }: { character: CharacterDTO }) {
  const initial = {
    name: character.name,
    profile: character.profile,
    resonance: character.resonance,
    startStage: character.startStage,
    abilities: Object.fromEntries(STAGES.map((s) => [s, character.abilities[s] ?? ""])) as Record<StageKey, string>,
  };
  const [form, setForm] = useState(initial);
  const { busy, error, run } = useAction();
  const dirty = JSON.stringify(form) !== JSON.stringify(initial);
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));

  return (
    <details className="rounded-xl border border-zinc-800 bg-zinc-900/60">
      <summary className="flex cursor-pointer list-none items-center gap-3 p-4">
        <h2 className="flex-1 font-semibold text-zinc-100">{character.name}</h2>
        <span className="text-xs text-zinc-500">mulai {STAGE_LABEL[character.startStage]}</span>
      </summary>
      <div className="space-y-3 border-t border-zinc-800 p-4">
        <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
          <label>
            <span className={labelCls}>Nama</span>
            <input value={form.name} onChange={(e) => set({ name: e.target.value })} className={inputCls} />
          </label>
          <label>
            <span className={labelCls}>Tahap awal</span>
            <select
              value={form.startStage}
              onChange={(e) => set({ startStage: e.target.value as StageKey })}
              className="rounded-md border border-zinc-800 bg-zinc-950 px-2 py-1.5 text-sm text-zinc-300"
            >
              {STAGES.map((s) => (
                <option key={s} value={s}>
                  {STAGE_LABEL[s]}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label className="block">
          <span className={labelCls}>Profil (sifat, latar, cara bicara)</span>
          <textarea
            value={form.profile}
            onChange={(e) => set({ profile: e.target.value })}
            placeholder={"…\nSebutan: the armored knight"}
            className={areaCls}
          />
          <span className="mt-1 block text-xs text-zinc-500">
            Tambahkan baris <code>Sebutan: …</code> (bahasa Inggris) untuk nama panggilan tetap sebelum tokoh POV tahu namanya.
            Forge dan Review memakainya.
          </span>
        </label>
        <label className="block">
          <span className={labelCls}>Resonance</span>
          <textarea value={form.resonance} onChange={(e) => set({ resonance: e.target.value })} className={areaCls} />
        </label>
        {STAGES.map((s) => (
          <label key={s} className="block">
            <span className={labelCls}>Kemampuan tahap {STAGE_LABEL[s]}</span>
            <textarea
              value={form.abilities[s]}
              onChange={(e) => set({ abilities: { ...form.abilities, [s]: e.target.value } })}
              placeholder="Kosongkan bila belum direncanakan."
              className={areaCls}
            />
          </label>
        ))}
        <div className="flex flex-wrap items-center gap-3">
          <SaveButton dirty={dirty} busy={busy} onClick={() => run(() => saveCharacter(character.id, form))} />
          <DeleteButton
            disabled={busy}
            warning={
              character.stageChanges
                ? `${character.stageChanges} catatan naik tahap di chapter final ikut terhapus.`
                : undefined
            }
            onConfirm={() => run(() => deleteCharacter(character.id))}
          />
        </div>
        <ErrorText error={error} />
      </div>
    </details>
  );
}
