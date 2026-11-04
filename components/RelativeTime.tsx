"use client";

import { useSyncExternalStore } from "react";
import { timeAgo } from "./format";

// One clock for every relative time on the page, ticking each minute while
// at least one is shown, so "2 hours ago" stays true while the page is open.
const listeners = new Set<() => void>();
let now = Date.now();
let timer: ReturnType<typeof setInterval> | undefined;

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (timer === undefined) {
    now = Date.now();
    timer = setInterval(() => {
      now = Date.now();
      listeners.forEach((notify) => notify());
    }, 60_000);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      clearInterval(timer);
      timer = undefined;
    }
  };
}

const getNow = () => now;

/** "2 hours ago" or "in 5 minutes", kept current, with the exact time on hover. */
export function RelativeTime({ at }: { at: number }) {
  const current = useSyncExternalStore(subscribe, getNow, getNow);
  return (
    <time dateTime={new Date(at).toISOString()} title={new Date(at).toUTCString()}>
      {timeAgo(at, current)}
    </time>
  );
}
