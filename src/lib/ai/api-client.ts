// src/lib/ai/api-client.ts
// Dipakai di browser: memanggil /api/ai/* (server yang memegang API key).
import type { BeatInputKey, ReviewNote, SuggestionOption } from "@/lib/story/types";
import type { ScenePosition } from "@/lib/story/forgeSource";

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
    if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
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
    console.error(`Gagal ${label}:`, error);
    onChunk(`\n\n[ERROR: Gagal ${label}. Cek koneksi.]`);
    return false;
  }
}

export function streamBeat(
  args: { draft: string; previousProse: string; chapterId: string; input: BeatInputKey; position?: ScenePosition },
  onChunk: (text: string) => void,
) {
  return streamFrom("/api/ai/forge", args, onChunk, "menghubungi The Forge");
}

export function streamRevision(
  args: { prose: string; chapterId: string; notes: string[]; comment?: string },
  onChunk: (text: string) => void) {
  return streamFrom("/api/ai/revise", args, onChunk, "menghubungi The Editors Panel");
}

export async function requestReview(
  prose: string,
  chapterId: string,
  rejected: string[] = [],
): Promise<{ notes?: ReviewNote[]; error?: string }> {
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
    const data = await res.json();
    return res.ok ? { notes: data.notes as ReviewNote[] } : { error: data.error ?? `HTTP ${res.status}` };
  } catch {
    return { error: "Review AI gagal. Cek koneksi." };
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
    const data = await res.json();
    return res.ok ? { options: data.options as SuggestionOption[] } : { error: data.error ?? `HTTP ${res.status}` };
  } catch {
    return { error: "Usulan AI gagal. Cek koneksi." };
  }
}
