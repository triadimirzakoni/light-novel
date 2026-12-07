// src/lib/story/validate.ts
// Pemeriksa input untuk server action (input dari browser tidak dipercaya).

const MAX_TEXT = 200_000;

export function text(value: unknown, max = MAX_TEXT): string {
  if (typeof value !== "string") throw new Error("Input tidak valid.");
  if (value.length > max) throw new Error("Teks terlalu panjang.");
  return value;
}

export function id(value: unknown): string {
  return text(value, 100);
}

export function oneOf<T extends string>(value: unknown, allowed: readonly T[], label = "Nilai"): T {
  if (!allowed.includes(value as T)) throw new Error(`${label} tidak valid.`);
  return value as T;
}
