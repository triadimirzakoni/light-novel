"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type SaveStatus = "saved" | "pending" | "saving" | "error";

/**
 * Menunda penyimpanan sampai penulis berhenti mengetik.
 * schedule(v) menjadwalkan; flush() menyimpan sekarang juga (dipakai sebelum pindah langkah).
 */
export function useDebouncedSave<T>(save: (value: T) => Promise<void>, delay = 1200) {
  const [status, setStatus] = useState<SaveStatus>("saved");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pending = useRef<{ value: T } | null>(null);
  const saveRef = useRef(save);
  useEffect(() => {
    saveRef.current = save;
  }, [save]);

  const flush = useCallback(async () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const job = pending.current;
    if (!job) return;
    pending.current = null;
    setStatus("saving");
    try {
      await saveRef.current(job.value);
      setStatus(pending.current ? "pending" : "saved");
    } catch (error) {
      console.error("Gagal menyimpan:", error);
      // Kembalikan ke antrean (kecuali sudah ada isi yang lebih baru) supaya "Coba lagi" bisa menyimpannya.
      if (!pending.current) pending.current = job;
      setStatus("error");
    }
  }, []);

  const schedule = useCallback(
    (value: T) => {
      pending.current = { value };
      setStatus("pending");
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(flush, delay);
    },
    [delay, flush],
  );

  // Peringatan bila menutup tab saat masih ada yang belum tersimpan.
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (pending.current) e.preventDefault();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, []);

  return { status, schedule, flush };
}
