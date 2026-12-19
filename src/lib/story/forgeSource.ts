// src/lib/story/forgeSource.ts
// Penanda "Perlu Forge ulang": mengingat tulisan adegan saat terakhir di-forge, supaya kalau
// penulis mengubah tulisannya, adegan itu ditandai tanpa menghapus hasil forge lama.
// Disimpan di localStorage browser (tanpa ubah database). Di perangkat lain, penandanya tidak
// ada; akibatnya hanya lencana tidak muncul, tidak ada data yang hilang.
import { useSyncExternalStore } from "react";
import type { BeatDTO } from "./types";

const PREFIX = "forge-src:";
const MAX_KEYS = 300;
const listeners = new Set<() => void>();

function hash(text: string): string {
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h * 33) ^ text.charCodeAt(i)) >>> 0;
  return h.toString(36) + ":" + text.length.toString(36);
}

function read(chapterId: string): string {
  try {
    return localStorage.getItem(PREFIX + chapterId) ?? "{}";
  } catch {
    return "{}";
  }
}

function parse(raw: string): Record<string, string> {
  try {
    const v = JSON.parse(raw);
    return v && typeof v === "object" ? (v as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function subscribe(callback: () => void) {
  listeners.add(callback);
  const onStorage = (e: StorageEvent) => {
    if (e.key?.startsWith(PREFIX)) callback();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(callback);
    window.removeEventListener("storage", onStorage);
  };
}

/** Catat tulisan adegan yang baru saja di-forge (panggil setelah forge berhasil). */
export function rememberForged(chapterId: string, beat: BeatDTO) {
  if (!beat.forged) return;
  const map = parse(read(chapterId));
  map[hash(beat.forged)] = hash(beat.content.trim());
  const keys = Object.keys(map);
  for (const k of keys.slice(0, Math.max(0, keys.length - MAX_KEYS))) delete map[k];
  try {
    localStorage.setItem(PREFIX + chapterId, JSON.stringify(map));
  } catch {
    // localStorage penuh atau diblokir: lencana tidak muncul, tidak apa-apa.
  }
  listeners.forEach((l) => l());
}

/** Nomor adegan (0-based) yang tulisannya berubah sejak terakhir di-forge. */
export function useStaleBeats(chapterId: string, beats: BeatDTO[]): Set<number> {
  const raw = useSyncExternalStore(
    subscribe,
    () => read(chapterId),
    () => "{}",
  );
  const map = parse(raw);
  const stale = new Set<number>();
  beats.forEach((b, i) => {
    if (!b.forged || !b.content.trim()) return;
    const known = map[hash(b.forged)];
    if (known && known !== hash(b.content.trim())) stale.add(i);
  });
  return stale;
}

/** Posisi adegan di chapter, untuk Forge: nomor, total, dan garis besar adegan berikutnya. */
export function scenePosition(beats: BeatDTO[], index: number) {
  const filled = beats.map((b, j) => ({ b, j })).filter((x) => x.b.content.trim());
  const k = filled.findIndex((x) => x.j === index);
  return {
    index: k + 1,
    total: filled.length,
    // Garis besar adegan berikutnya utuh (sampai 1200 karakter): Forge harus tahu persis apa yang
    // BELUM boleh ditulis, supaya kejadian adegan berikutnya tidak ditarik ke adegan ini.
    upcoming: filled.slice(k + 1).map((x) => x.b.content.trim().slice(0, 1200)),
  };
}

export type ScenePosition = ReturnType<typeof scenePosition>;
