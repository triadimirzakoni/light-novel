// src/lib/story/review.ts
// Status catatan review: mana yang sudah diterapkan Revisi AI, dan kapan review dianggap basi.
// Disimpan di JSON review yang sudah ada (tanpa kolom baru).
import type { ReviewNote, ReviewState } from "./types";

/**
 * Tandai catatan yang baru saja diterapkan Revisi AI: centangnya dilepas supaya tidak terkirim lagi.
 * Ini penting karena nomor paragraf bergeser setelah revisi: catatan "hapus P67–P83" yang terkirim
 * dua kali bisa menghapus paragraf yang benar.
 */
export function markApplied(review: ReviewState, appliedIssues: string[]): ReviewState {
  if (!appliedIssues.length) return review;
  const applied = new Set(appliedIssues);
  return {
    ...review,
    notes: review.notes.map((n) => (applied.has(n.issue) ? { ...n, applied: true, selected: false } : n)),
  };
}

/** Catatan yang masih menunggu (belum diterapkan). */
export function pendingNotes(review: ReviewState | null): ReviewNote[] {
  return review?.notes.filter((n) => !n.applied) ?? [];
}

/**
 * Review basi bila paragraf yang dirujuk catatan yang BELUM diterapkan sudah berubah.
 * Catatan yang sudah diterapkan memang mengubah paragrafnya, jadi tidak dihitung.
 */
export function isReviewStale(review: ReviewState | null, paragraphs: string[]): boolean {
  return pendingNotes(review).some((n) => n.quote && !paragraphs.some((p) => p.startsWith(n.quote!.slice(0, 40))));
}
