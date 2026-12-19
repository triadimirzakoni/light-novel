// src/components/lore/ui.tsx
// Potongan UI kecil yang dipakai semua panel di halaman /lore.
"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { ChevronDown, ChevronUp, Loader2 } from "lucide-react";

export const inputCls =
  "w-full rounded-md border border-zinc-800 bg-zinc-950 px-2 py-1.5 text-sm text-zinc-200 outline-none focus:border-emerald-700";
export const areaCls = `${inputCls} field-sizing-content min-h-16 leading-relaxed`;
export const labelCls = "mb-1 block text-xs uppercase tracking-wider text-zinc-500";

/** Menjalankan server action dengan status sibuk dan pesan galat. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (fn: () => Promise<unknown>): Promise<boolean> => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      return true;
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : "Gagal menyimpan. Coba lagi.");
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, run };
}

export function ErrorText({ error }: { error: string | null }) {
  return error ? <p className="text-sm text-red-400">{error}</p> : null;
}

// Jumlah kartu lore yang punya perubahan belum disimpan (untuk peringatan sebelum keluar halaman).
let dirtyCount = 0;
const dirtyListeners = new Set<() => void>();
const emitDirty = () => dirtyListeners.forEach((l) => l());
function onBeforeUnload(e: BeforeUnloadEvent) {
  if (dirtyCount > 0) {
    e.preventDefault();
    e.returnValue = "";
  }
}

export function useUnsavedLoreCount(): number {
  return useSyncExternalStore(
    (l) => {
      dirtyListeners.add(l);
      return () => dirtyListeners.delete(l);
    },
    () => dirtyCount,
    () => 0,
  );
}

export function SaveButton({ dirty, busy, onClick }: { dirty: boolean; busy: boolean; onClick: () => void }) {
  useEffect(() => {
    if (!dirty) return;
    dirtyCount++;
    if (dirtyCount === 1) window.addEventListener("beforeunload", onBeforeUnload);
    emitDirty();
    return () => {
      dirtyCount--;
      if (dirtyCount === 0) window.removeEventListener("beforeunload", onBeforeUnload);
      emitDirty();
    };
  }, [dirty]);
  return (
    <button
      onClick={onClick}
      disabled={!dirty || busy}
      className="flex min-h-9 items-center gap-1 rounded-md bg-emerald-700 px-3 text-xs font-medium text-white hover:bg-emerald-600 disabled:bg-zinc-800 disabled:text-zinc-500 sm:min-h-7"
    >
      {busy && <Loader2 size={12} className="animate-spin" />}
      {dirty ? "Simpan" : "Tersimpan"}
    </button>
  );
}

/** Tombol hapus dua langkah (tanpa dialog browser), dengan peringatan opsional. */
export function DeleteButton({
  onConfirm,
  warning,
  label = "Hapus",
  disabled,
}: {
  onConfirm: () => void;
  warning?: string;
  label?: string;
  disabled?: boolean;
}) {
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <button onClick={() => setAsking(true)} disabled={disabled} className="text-xs text-zinc-500 hover:text-red-400 disabled:opacity-40">
        {label}
      </button>
    );
  }
  return (
    <span className="flex flex-wrap items-center gap-2 text-xs">
      {warning && <span className="text-amber-300">{warning}</span>}
      <button
        onClick={() => {
          setAsking(false);
          onConfirm();
        }}
        className="rounded bg-red-800 px-2 py-0.5 text-white hover:bg-red-700"
      >
        Ya, hapus
      </button>
      <button onClick={() => setAsking(false)} className="text-zinc-400 hover:text-zinc-200">
        Batal
      </button>
    </span>
  );
}

export function MoveButtons({
  onMove,
  first,
  last,
  disabled,
}: {
  onMove: (direction: -1 | 1) => void;
  first: boolean;
  last: boolean;
  disabled?: boolean;
}) {
  const cls = "rounded p-2 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200 disabled:opacity-30 sm:p-0.5";
  return (
    <span className="flex items-center">
      <button onClick={() => onMove(-1)} disabled={first || disabled} className={cls} aria-label="Naikkan">
        <ChevronUp size={16} />
      </button>
      <button onClick={() => onMove(1)} disabled={last || disabled} className={cls} aria-label="Turunkan">
        <ChevronDown size={16} />
      </button>
    </span>
  );
}

/** Kolom tambah satu baris + tombol. */
export function AddRow({
  placeholder,
  button,
  onAdd,
  multiline,
}: {
  placeholder: string;
  button: string;
  onAdd: (value: string) => Promise<unknown>;
  multiline?: boolean;
}) {
  const [value, setValue] = useState("");
  const { busy, error, run } = useAction();
  const submit = async () => {
    if (!value.trim()) return;
    if (await run(() => onAdd(value.trim()))) setValue("");
  };
  return (
    <div className="space-y-1">
      <div className="flex flex-col gap-2 sm:flex-row">
        {multiline ? (
          <textarea value={value} onChange={(e) => setValue(e.target.value)} placeholder={placeholder} className={areaCls} />
        ) : (
          <input
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && submit()}
            placeholder={placeholder}
            className={inputCls}
          />
        )}
        <button
          onClick={submit}
          disabled={busy || !value.trim()}
          className="shrink-0 self-start rounded-md border border-emerald-800 px-3 py-1.5 text-sm text-emerald-400 hover:bg-emerald-950 disabled:opacity-40"
        >
          {button}
        </button>
      </div>
      <ErrorText error={error} />
    </div>
  );
}
