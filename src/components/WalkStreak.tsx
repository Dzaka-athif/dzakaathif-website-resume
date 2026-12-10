"use client";

import { useSyncExternalStore } from "react";

const DAY_MS = 86_400_000;

/** Today's date in Sydney as YYYY-MM-DD, so the count ticks over at Sydney midnight. */
function sydneyToday() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney" }).format(new Date());
}

/** Days from `since` to today, counting both the first day and today. */
export function daysInclusive(since: string, today = sydneyToday()) {
  return Math.floor((Date.parse(today) - Date.parse(since)) / DAY_MS) + 1;
}

// Re-check once a minute so an open tab rolls over at midnight.
const subscribe = (onChange: () => void) => {
  const id = setInterval(onChange, 60_000);
  return () => clearInterval(id);
};

/**
 * Live day count. The page is pre-rendered without reading the clock (Next forbids that),
 * so the server shows `fallback` and the visitor's browser swaps in today's number.
 */
export function WalkStreak({ since, fallback }: { since: string; fallback: number }) {
  const days = useSyncExternalStore(
    subscribe,
    () => daysInclusive(since),
    () => null,
  );
  return <>{days ?? fallback}</>;
}

/** Days still to go out of `total`, counted the same way. Never below zero. */
export function DaysLeft({ since, total, fallback }: { since: string; total: number; fallback: number }) {
  const days = useSyncExternalStore(
    subscribe,
    () => daysInclusive(since),
    () => null,
  );
  return <>{days === null ? fallback : Math.max(0, total - days)}</>;
}
