// src/components/lore/ArcsPanel.tsx
// Arc dan sub-arc: edit, urutkan, tambah, hapus, plus Arc Planner AI.
"use client";

import { useState } from "react";
import { Loader2, Sparkles } from "lucide-react";
import {
  addArc,
  addSubArcs,
  deleteArc,
  deleteSubArc,
  moveArc,
  moveSubArc,
  proposeSubArcs,
  saveArc,
  saveSubArc,
} from "@/app/actions/lore";
import {
  PLAN_STATUSES,
  PLAN_STATUS_LABEL,
  type ArcDTO,
  type PlanStatusKey,
  type PlannedSubArc,
  type SubArcDTO,
} from "@/lib/story/types";
import { AddRow, DeleteButton, ErrorText, MoveButtons, SaveButton, areaCls, inputCls, labelCls, useAction } from "./ui";

export function ArcsPanel({ arcs }: { arcs: ArcDTO[] }) {
  return (
    <div className="space-y-4">
      <p className="text-sm text-zinc-400">
        Arc = babak besar dari master plan. Pecah tiap arc jadi sub-arc (kira-kira 2–6 chapter per sub-arc). Tujuan sub-arc
        dibaca AI saat menulis prosa dan saat memberi usulan isi chapter.
      </p>
      {arcs.map((arc, i) => (
        <ArcCard key={arc.id} arc={arc} first={i === 0} last={i === arcs.length - 1} />
      ))}
      <AddRow placeholder="Judul arc baru" button="Tambah arc" onAdd={addArc} />
    </div>
  );
}

function StatusSelect({ value, onChange }: { value: PlanStatusKey; onChange: (v: PlanStatusKey) => void }) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value as PlanStatusKey)}
      className="rounded-md border border-zinc-800 bg-zinc-950 px-2 py-1 text-xs text-zinc-300"
      aria-label="Status"
    >
      {PLAN_STATUSES.map((s) => (
        <option key={s} value={s}>
          {PLAN_STATUS_LABEL[s]}
        </option>
      ))}
    </select>
  );
}

const STATUS_COLOR: Record<PlanStatusKey, string> = {
  PLANNED: "text-zinc-500",
  IN_PROGRESS: "text-emerald-400",
  DONE: "text-sky-400",
};

function ArcCard({ arc, first, last }: { arc: ArcDTO; first: boolean; last: boolean }) {
  const [form, setForm] = useState({ title: arc.title, summary: arc.summary, outline: arc.outline, status: arc.status });
  const { busy, error, run } = useAction();
  const dirty =
    form.title !== arc.title || form.summary !== arc.summary || form.outline !== arc.outline || form.status !== arc.status;
  const chapterCount = arc.subArcs.reduce((n, s) => n + s.chapters, 0);
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));

  return (
    <details open={arc.status === "IN_PROGRESS"} className="rounded-xl border border-zinc-800 bg-zinc-900/60">
      <summary className="flex cursor-pointer list-none items-start gap-3 p-4">
        <span className="mt-0.5 shrink-0 rounded bg-zinc-800 px-2 py-0.5 text-xs font-bold text-zinc-400">Arc {arc.order}</span>
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold text-zinc-100">{arc.title}</h2>
          <p className="text-xs text-zinc-500">
            <span className={STATUS_COLOR[arc.status]}>{PLAN_STATUS_LABEL[arc.status]}</span> · {arc.subArcs.length} sub-arc ·{" "}
            {chapterCount} chapter
          </p>
        </div>
        <span onClick={(e) => e.preventDefault()}>
          <MoveButtons first={first} last={last} disabled={busy} onMove={(d) => run(() => moveArc(arc.id, d))} />
        </span>
      </summary>

      <div className="space-y-4 border-t border-zinc-800 p-4">
        <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
          <label>
            <span className={labelCls}>Judul arc</span>
            <input value={form.title} onChange={(e) => set({ title: e.target.value })} className={inputCls} />
          </label>
          <label>
            <span className={labelCls}>Status</span>
            <StatusSelect value={form.status} onChange={(status) => set({ status })} />
          </label>
        </div>
        <label className="block">
          <span className={labelCls}>Ringkasan arc (dari master plan)</span>
          <textarea value={form.summary} onChange={(e) => set({ summary: e.target.value })} className={areaCls} />
        </label>
        <label className="block">
          <span className={labelCls}>Rencana alur arc (opsional, dibaca AI)</span>
          <textarea
            value={form.outline}
            onChange={(e) => set({ outline: e.target.value })}
            placeholder="Urutan kejadian besar di arc ini, dalam gaya catatanmu sendiri."
            className={areaCls}
          />
        </label>
        <div className="flex flex-wrap items-center gap-3">
          <SaveButton dirty={dirty} busy={busy} onClick={() => run(() => saveArc(arc.id, form))} />
          <DeleteButton
            label="Hapus arc"
            disabled={busy}
            warning={`${arc.subArcs.length} sub-arc ikut terhapus${chapterCount ? `; ${chapterCount} chapter jadi "belum ditempatkan"` : ""}.`}
            onConfirm={() => run(() => deleteArc(arc.id))}
          />
        </div>
        <ErrorText error={error} />

        <section className="space-y-2">
          <h3 className="text-sm font-semibold text-zinc-300">Sub-arc</h3>
          {arc.subArcs.length === 0 && <p className="text-sm text-zinc-500">Belum ada sub-arc. Tambah manual atau minta Arc Planner.</p>}
          <ul className="space-y-2">
            {arc.subArcs.map((s, i) => (
              <SubArcRow key={s.id} arcOrder={arc.order} sub={s} first={i === 0} last={i === arc.subArcs.length - 1} />
            ))}
          </ul>
          <AddRow
            placeholder="Judul sub-arc baru"
            button="Tambah sub-arc"
            onAdd={(t) => addSubArcs(arc.id, [{ title: t, goal: "" }])}
          />
        </section>

        <ArcPlanner arc={arc} />
      </div>
    </details>
  );
}

function SubArcRow({ arcOrder, sub, first, last }: { arcOrder: number; sub: SubArcDTO; first: boolean; last: boolean }) {
  const [form, setForm] = useState({ title: sub.title, goal: sub.goal, status: sub.status });
  const { busy, error, run } = useAction();
  const dirty = form.title !== sub.title || form.goal !== sub.goal || form.status !== sub.status;
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));

  return (
    <li className="space-y-2 rounded-lg border border-zinc-800 bg-zinc-950/40 p-3">
      <div className="flex items-center gap-2">
        <span className="shrink-0 text-xs font-bold text-zinc-500">
          {arcOrder}.{sub.order}
        </span>
        <input
          value={form.title}
          onChange={(e) => set({ title: e.target.value })}
          className={`${inputCls} font-medium`}
          aria-label="Judul sub-arc"
        />
        <MoveButtons first={first} last={last} disabled={busy} onMove={(d) => run(() => moveSubArc(sub.id, d))} />
      </div>
      <textarea
        value={form.goal}
        onChange={(e) => set({ goal: e.target.value })}
        placeholder="Tujuan sub-arc: apa yang terjadi, siapa penggeraknya, dan berakhir di mana."
        className={areaCls}
        aria-label="Tujuan sub-arc"
      />
      <div className="flex flex-wrap items-center gap-3">
        <StatusSelect value={form.status} onChange={(status) => set({ status })} />
        <span className="text-xs text-zinc-500">{sub.chapters} chapter</span>
        <SaveButton dirty={dirty} busy={busy} onClick={() => run(() => saveSubArc(sub.id, form))} />
        <DeleteButton
          disabled={busy}
          warning={sub.chapters ? `${sub.chapters} chapter di sini jadi "belum ditempatkan".` : undefined}
          onConfirm={() => run(() => deleteSubArc(sub.id))}
        />
      </div>
      <ErrorText error={error} />
    </li>
  );
}

function ArcPlanner({ arc }: { arc: ArcDTO }) {
  const [guidance, setGuidance] = useState("");
  const [items, setItems] = useState<(PlannedSubArc & { picked: boolean })[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const adding = useAction();
  const picked = items?.filter((i) => i.picked) ?? [];

  const ask = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await proposeSubArcs(arc.id, guidance);
      if (res.items) setItems(res.items.map((i) => ({ ...i, picked: true })));
      else setError(res.error ?? "Arc Planner gagal. Coba lagi.");
    } catch {
      setError("Arc Planner gagal. Cek koneksi lalu coba lagi.");
    } finally {
      setLoading(false);
    }
  };

  const addPicked = async () => {
    const ok = await adding.run(() => addSubArcs(arc.id, picked.map(({ title, goal }) => ({ title, goal }))));
    if (ok) setItems(null);
  };

  const toggle = (index: number) =>
    setItems((list) => list && list.map((it, i) => (i === index ? { ...it, picked: !it.picked } : it)));

  return (
    <section className="space-y-2 rounded-lg border border-sky-900/60 bg-sky-950/20 p-3">
      <h3 className="flex items-center gap-2 text-sm font-semibold text-sky-300">
        <Sparkles size={14} /> Arc Planner
      </h3>
      <p className="text-xs text-zinc-400">
        AI membaca ringkasan dan rencana arc ini, arc-arc sebelumnya, tokoh, dan urutan rahasia, lalu mengusulkan sub-arc
        {arc.subArcs.length ? " lanjutan setelah yang sudah ada" : " dari awal sampai akhir arc"}. Pilih yang mau dipakai; semuanya
        bisa diedit setelah ditambahkan.
      </p>
      <textarea
        value={guidance}
        onChange={(e) => setGuidance(e.target.value)}
        placeholder="Arahan (opsional), mis. beri Lyra sub-arc sendiri, rahasia #4 cukup diisyaratkan"
        className={areaCls}
        aria-label="Arahan untuk Arc Planner"
      />
      <button
        onClick={ask}
        disabled={loading}
        className="flex items-center gap-1.5 rounded-md bg-sky-800 px-3 py-1.5 text-sm text-white hover:bg-sky-700 disabled:opacity-50"
      >
        {loading ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
        {items ? "Usulkan ulang" : "Usulkan sub-arc"}
      </button>
      <ErrorText error={error} />

      {items && (
        <div className="space-y-2 pt-1">
          <ul className="space-y-2">
            {items.map((it, i) => (
              <li key={i}>
                <label className="flex cursor-pointer gap-3 rounded-lg border border-zinc-800 bg-zinc-950/60 p-3">
                  <input type="checkbox" checked={it.picked} onChange={() => toggle(i)} className="mt-1 accent-sky-500" />
                  <span>
                    <span className="block font-medium text-zinc-100">{it.title}</span>
                    <span className="block text-sm text-zinc-400">{it.goal}</span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={addPicked}
              disabled={!picked.length || adding.busy}
              className="flex items-center gap-1 rounded-md bg-emerald-700 px-3 py-1.5 text-sm text-white hover:bg-emerald-600 disabled:opacity-40"
            >
              {adding.busy && <Loader2 size={14} className="animate-spin" />}
              Tambahkan {picked.length} sub-arc
            </button>
            <button onClick={() => setItems(null)} className="text-sm text-zinc-500 hover:text-zinc-300">
              Buang usulan
            </button>
          </div>
          <ErrorText error={adding.error} />
        </div>
      )}
    </section>
  );
}
