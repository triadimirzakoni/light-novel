// src/lib/ai/api-client.ts
// Dipakai di browser: memanggil /api/ai/* (server yang memegang API key).
import type { PatchEdit, PatchItem } from "@/lib/story/patch";
import type { BeatInputKey, ReviewLedger, ReviewNote, SuggestionOption } from "@/lib/story/types";
import type { ScenePosition } from "@/lib/story/forgeSource";
import { httpErrorMessage } from "./errors";

const OFFLINE = "Koneksi internet terputus atau server tidak bisa dihubungi. Cek sinyal lalu coba lagi.";

/** Pesan error dari balasan gagal: pesan JSON server bila ada, selain itu menurut status HTTP. */
async function errorFrom(res: Response, label: string): Promise<string> {
  try {
    const data = await res.json();
    if (data && typeof data.error === "string") return data.error;
  } catch {
    // Bukan JSON (mis. halaman timeout Vercel).
  }
  return httpErrorMessage(res.status, label);
}

async function streamFrom(url: string, payload: unknown, onChunk: (text: string) => void, label: string): Promise<boolean> {
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (res.status === 401) {
      window.location.href = "/login";
      return false;
    }
    if (!res.ok || !res.body) {
      onChunk(`\n\n[ERROR: ${await errorFrom(res, label)}]`);
      return false;
    }
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let errored = false;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      const text = decoder.decode(value, { stream: true });
      if (text.includes("[ERROR:")) errored = true;
      onChunk(text);
    }
    return !errored;
  } catch (error) {
    console.error(`${label} gagal:`, error);
    onChunk(`\n\n[ERROR: ${OFFLINE}]`);
    return false;
  }
}

export function streamBeat(
  args: {
    draft: string;
    previousProse: string;
    chapterId: string;
    input: BeatInputKey;
    position?: ScenePosition;
    /** Percobaan ulang: bagian yang sudah terjadi dan tidak boleh ditulis lagi. */
    repeated?: string[];
  },
  onChunk: (text: string) => void,
) {
  return streamFrom("/api/ai/forge", args, onChunk, "Forge");
}

export function streamRevision(
  args: { prose: string; chapterId: string; notes: string[]; comment?: string },
  onChunk: (text: string) => void) {
  return streamFrom("/api/ai/revise", args, onChunk, "Revisi AI");
}

export async function requestReview(
  prose: string,
  chapterId: string,
  rejected: string[] = [],
): Promise<{ notes?: ReviewNote[]; ledger?: ReviewLedger; error?: string }> {
  try {
    const res = await fetch("/api/ai/review", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prose, chapterId, rejected }),
    });
    if (res.status === 401) {
      window.location.href = "/login";
      return {};
    }
    if (!res.ok) return { error: await errorFrom(res, "Review AI") };
    const data = await res.json();
    return { notes: data.notes as ReviewNote[], ledger: (data.ledger ?? undefined) as ReviewLedger | undefined };
  } catch {
    return { error: OFFLINE };
  }
}

/** Revisi tambal: suntingan per paragraf (diterapkan dengan applyPatch di browser). */
export async function requestPatch(
  prose: string,
  chapterId: string,
  items: PatchItem[],
): Promise<{ edits?: PatchEdit[]; error?: string }> {
  try {
    const res = await fetch("/api/ai/patch", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prose, chapterId, items }),
    });
    if (res.status === 401) {
      window.location.href = "/login";
      return {};
    }
    if (!res.ok) return { error: await errorFrom(res, "Perbaikan AI") };
    const data = await res.json();
    return { edits: data.edits as PatchEdit[] };
  } catch {
    return { error: OFFLINE };
  }
}

export async function requestSuggestions(
  chapterId: string,
  guidance: string,
): Promise<{ options?: SuggestionOption[]; error?: string }> {
  try {
    const res = await fetch("/api/ai/suggest", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chapterId, guidance }),
    });
    if (res.status === 401) {
      window.location.href = "/login";
      return {};
    }
    if (!res.ok) return { error: await errorFrom(res, "Usulan AI") };
    const data = await res.json();
    return { options: data.options as SuggestionOption[] };
  } catch {
    return { error: OFFLINE };
  }
}
