"use client";

import { useEffect, useSyncExternalStore } from "react";

const storageKey = "onepilot.theme";
const changeEvent = "p6-theme-preference";
const systemQuery = "(prefers-color-scheme: dark)";
type ThemeMode = "light" | "dark" | "system";

let accountMode: ThemeMode = "system";
let temporaryMode: ThemeMode | null = null;

function isThemeMode(value: unknown): value is ThemeMode {
  return value === "light" || value === "dark" || value === "system";
}

function resolvedMode(): ThemeMode {
  if (temporaryMode) return temporaryMode;
  try {
    const stored = localStorage.getItem(storageKey);
    if (isThemeMode(stored)) return stored;
  } catch {
    // The account default is still available when storage cannot be read.
  }
  return accountMode;
}

function resolvedTheme() {
  const mode = resolvedMode();
  return mode === "dark" || (mode === "system" && window.matchMedia(systemQuery).matches) ? "dark" : "light";
}

function applyTheme() {
  document.documentElement.classList.toggle("dark", resolvedTheme() === "dark");
  window.dispatchEvent(new Event(changeEvent));
}

function subscribe(callback: () => void) {
  window.addEventListener(changeEvent, callback);
  return () => window.removeEventListener(changeEvent, callback);
}

function setBrowserTheme(value: string): boolean {
  if (!isThemeMode(value)) return false;
  let persisted = false;
  try {
    localStorage.setItem(storageKey, value);
    persisted = true;
  } catch {
    // Apply the choice for the open page and let the caller report the limit.
  }
  temporaryMode = persisted ? null : value;
  applyTheme();
  return persisted;
}

/** Account metadata supplies only the fallback on a browser with no choice. */
export function useAccountThemePreference(value: unknown) {
  const fallback = isThemeMode(value) ? value : "system";
  useEffect(() => {
    accountMode = fallback;
    applyTheme();
  }, [fallback]);

  useEffect(() => {
    const media = window.matchMedia(systemQuery);
    const onStorage = (event: StorageEvent) => {
      if (event.key !== storageKey && event.key !== null) return;
      temporaryMode = null;
      applyTheme();
    };
    media.addEventListener("change", applyTheme);
    window.addEventListener("storage", onStorage);
    return () => {
      media.removeEventListener("change", applyTheme);
      window.removeEventListener("storage", onStorage);
    };
  }, []);
}

export function useThemePreference() {
  const theme = useSyncExternalStore(subscribe, resolvedTheme, () => "light");
  const mode = useSyncExternalStore(subscribe, resolvedMode, () => "system");
  return [theme, setBrowserTheme, mode] as const;
}
