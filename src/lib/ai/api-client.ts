// src/lib/ai/api-client.ts
// Dipakai di browser: memanggil /api/ai/* (server yang memegang API key).

async function streamFrom(url: string, payload: unknown, onChunk: (text: string) => void, label: string) {
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (res.status === 401) {
      window.location.href = "/login";
      return;
    }
    if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      onChunk(decoder.decode(value, { stream: true }));
    }
  } catch (error) {
    console.error(`Gagal ${label}:`, error);
    onChunk(`\n\n[ERROR: Gagal ${label}. Cek koneksi.]`);
  }
}

export function streamProse(draft: string, previousProse: string, chapterId: string, onChunk: (text: string) => void) {
  return streamFrom("/api/ai/forge", { draft, previousProse, chapterId }, onChunk, "menghubungi The Forge");
}

export function streamRevision(prose: string, chapterId: string, onChunk: (text: string) => void) {
  return streamFrom("/api/ai/revise", { prose, chapterId }, onChunk, "menghubungi The Editors Panel");
}

export async function runLogicQC(draft: string, chapterId: string): Promise<string> {
  try {
    const res = await fetch("/api/ai/qc", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ draft, chapterId }),
    });
    if (res.status === 401) {
      window.location.href = "/login";
      return "";
    }
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()).result as string;
  } catch (error) {
    console.error("Gagal melakukan QC:", error);
    return "Error: Lorekeeper agent is currently sleeping.";
  }
}
