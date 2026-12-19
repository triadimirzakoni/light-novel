// src/lib/ai/errors.ts
// Menerjemahkan error Gemini/server menjadi pesan yang bisa ditindaklanjuti penulis.
// Murni (tanpa SDK atau database) supaya bisa dites.

export type AIErrorKind = "KEY" | "QUOTA_DAILY" | "BUSY" | "LORE" | "BLOCKED" | "TIMEOUT" | "NETWORK" | "MODEL" | "OTHER";

export type AIErrorInfo = {
  kind: AIErrorKind;
  /** Pesan untuk penulis, dalam bahasa Indonesia. Kosong untuk OTHER (pakai pesan cadangan pemanggil). */
  message: string;
  /** Layak dicoba ulang otomatis (error sementara). */
  retry: boolean;
};

const KEY_STEPS = "Buat key baru di Google AI Studio, ganti GEMINI_API_KEY di Vercel (Settings → Environment Variables), lalu Redeploy.";

export function classifyAIError(error: unknown): AIErrorInfo {
  const name = error instanceof Error ? error.name : "";
  const msg = error instanceof Error ? error.message : String(error);

  // Error database lore sudah punya pesan yang jelas.
  if (name === "LoreUnavailableError") return { kind: "LORE", message: msg, retry: false };

  if (/GEMINI_API_KEY belum diset/i.test(msg)) {
    return { kind: "KEY", message: `API key Gemini belum dipasang di server. ${KEY_STEPS}`, retry: false };
  }
  if (/leaked/i.test(msg)) {
    return { kind: "KEY", message: `API key Gemini ditolak Google karena dilaporkan bocor. ${KEY_STEPS}`, retry: false };
  }
  if (/\[(401|403)\b|API_KEY_INVALID|API key not valid|PERMISSION_DENIED/i.test(msg)) {
    return { kind: "KEY", message: `API key Gemini ditolak Google (tidak valid atau tidak punya izin). ${KEY_STEPS}`, retry: false };
  }
  if (/\[404\b|is not found for API version|models\/[\w.-]+ is not found/i.test(msg)) {
    return { kind: "MODEL", message: "Model Gemini yang dipakai tidak ditemukan (mungkin sudah dipensiunkan Google). Model perlu diganti di kode.", retry: false };
  }
  // Kuota harian habis: mencoba ulang hanya membuang waktu sampai kuota direset.
  if (/\[429\b|RESOURCE_EXHAUSTED|quota/i.test(msg) && /per ?day|PerDay|daily/i.test(msg)) {
    return {
      kind: "QUOTA_DAILY",
      message: "Kuota harian Gemini habis. Kuota direset tengah malam waktu Pasifik (±15.00 WIB). Coba lagi setelah itu.",
      retry: false,
    };
  }
  if (/\[(429|500|502|503|504)\b|overloaded|unavailable|RESOURCE_EXHAUSTED|high demand/i.test(msg)) {
    return { kind: "BUSY", message: "Gemini sedang penuh. Tunggu 1-2 menit lalu coba lagi.", retry: true };
  }
  if (/SAFETY|PROHIBITED_CONTENT|blocked due to|Candidate was blocked/i.test(msg)) {
    return {
      kind: "BLOCKED",
      message: "Gemini menolak menulis bagian ini karena filter keamanannya. Lunakkan bagian yang sangat grafis di rencana atau teks, lalu coba lagi.",
      retry: false,
    };
  }
  if (/timed? ?out|ETIMEDOUT|deadline|aborted/i.test(msg)) {
    return { kind: "TIMEOUT", message: "Gemini terlalu lama menjawab. Coba lagi; bila berulang, pecah chapter jadi adegan yang lebih pendek.", retry: false };
  }
  if (/fetch failed|ECONNRESET|ENOTFOUND|EAI_AGAIN|socket hang up|network/i.test(msg)) {
    return { kind: "NETWORK", message: "Server gagal tersambung ke Gemini. Coba lagi sebentar lagi.", retry: true };
  }
  return { kind: "OTHER", message: "", retry: false };
}

/** Pesan untuk penulis: pesan spesifik bila penyebabnya dikenali, selain itu pesan cadangan. */
export function aiErrorMessage(error: unknown, fallback: string): string {
  return classifyAIError(error).message || fallback;
}

/** Error sementara dari Gemini (penuh, limit sesaat, gangguan server) yang layak dicoba ulang. */
export function isTransientAIError(error: unknown): boolean {
  return classifyAIError(error).retry;
}

/** Pesan di browser untuk balasan HTTP yang gagal tanpa pesan JSON dari server. */
export function httpErrorMessage(status: number, label: string): string {
  if (status === 504) return `${label} melewati batas waktu server (5 menit). Coba lagi; bila berulang, chapter mungkin terlalu panjang.`;
  if (status === 413) return `${label} gagal: teks terlalu besar untuk dikirim.`;
  if (status >= 500) return `${label} gagal karena server bermasalah (HTTP ${status}). Coba lagi sebentar lagi.`;
  return `${label} gagal (HTTP ${status}).`;
}

/** Isi penanda "[ERROR: …]" yang dikirim server di ujung stream, bila ada. */
export function streamErrorText(out: string): string | null {
  const m = out.match(/\[ERROR:\s*([\s\S]*?)\]\s*$/);
  return m ? m[1].trim() : null;
}
