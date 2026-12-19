// src/lib/story/length.ts
// Target panjang chapter untuk Webnovel.

export const CHAPTER_WORDS = { min: 2000, max: 2500 } as const;

/** Target kata satu adegan bila chapter punya `total` adegan. */
export function sceneTargetWords(total: number): number {
  const mid = (CHAPTER_WORDS.min + CHAPTER_WORDS.max) / 2;
  return Math.max(250, Math.round(mid / Math.max(1, total) / 50) * 50);
}

export function lengthStatus(words: number): { tone: "ok" | "short" | "long"; text: string } {
  if (words < CHAPTER_WORDS.min) return { tone: "short", text: `${words} kata · kurang ${CHAPTER_WORDS.min - words} dari target ${CHAPTER_WORDS.min}–${CHAPTER_WORDS.max}` };
  if (words > CHAPTER_WORDS.max) return { tone: "long", text: `${words} kata · lebih ${words - CHAPTER_WORDS.max} dari target ${CHAPTER_WORDS.min}–${CHAPTER_WORDS.max}` };
  return { tone: "ok", text: `${words} kata · pas dengan target ${CHAPTER_WORDS.min}–${CHAPTER_WORDS.max}` };
}
