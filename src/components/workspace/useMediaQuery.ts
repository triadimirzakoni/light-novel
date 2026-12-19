"use client";

import { useSyncExternalStore } from "react";

/** true bila media query cocok. Saat render di server selalu false (tampilan HP dulu). */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (callback) => {
      const mq = window.matchMedia(query);
      mq.addEventListener("change", callback);
      return () => mq.removeEventListener("change", callback);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}
