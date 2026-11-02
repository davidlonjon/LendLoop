"use client";

import { useSyncExternalStore } from "react";
import { DARK_QUERY as DARK, THEME_KEY as KEY } from "./theme-script";

// Light, dark, or the system's setting (the default). The choice is kept in
// localStorage on this device only; nothing is sent to Convex.

export type Theme = "light" | "dark" | "system";

function readTheme(): Theme {
  try {
    const stored = localStorage.getItem(KEY);
    return stored === "light" || stored === "dark" ? stored : "system";
  } catch {
    return "system";
  }
}

function applyTheme() {
  const theme = readTheme();
  const dark = theme === "dark" || (theme === "system" && matchMedia(DARK).matches);
  document.documentElement.classList.toggle("dark", dark);
  document.documentElement.style.colorScheme = dark ? "dark" : "light";
}

const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  const media = matchMedia(DARK);
  const onSystemChange = () => {
    applyTheme();
    listener();
  };
  media.addEventListener("change", onSystemChange);
  return () => {
    listeners.delete(listener);
    media.removeEventListener("change", onSystemChange);
  };
}

export function setTheme(theme: Theme) {
  try {
    if (theme === "system") localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, theme);
  } catch {
    // Storage can be blocked; the choice then lasts until the page reloads.
  }
  applyTheme();
  listeners.forEach((listener) => listener());
}

/** The chosen theme, which re-renders when it changes. */
export function useTheme(): Theme {
  return useSyncExternalStore(subscribe, readTheme, () => "system");
}
