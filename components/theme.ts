"use client";

import { useSyncExternalStore } from "react";
import { showTheme, THEMES, type Theme } from "@/lib/theme.ts";

const listeners = new Set<() => void>();
/** Calls `listener` when the theme may have changed. Returns a function that stops it. */
export const onThemeChange = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

function update() {
  showTheme();
  for (const listener of listeners) listener();
}

if (typeof window !== "undefined") {
  window.addEventListener("storage", update); // chosen in another tab
  window.addEventListener("pageshow", update); // the Back button can bring a page back as it was
  window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", update);
}

export function chooseTheme(theme: Theme) {
  localStorage.setItem("theme", theme);
  update();
}

function chosenTheme(): Theme {
  try {
    return THEMES.find((theme) => theme === localStorage.getItem("theme")) ?? "system";
  } catch {
    return "system"; // as in `showTheme`
  }
}

export const isDark = () => typeof document !== "undefined" && document.documentElement.dataset.theme === "dark";

/** What was chosen. The server can't know and says "system", until the page is live. */
export const useTheme = (): Theme => useSyncExternalStore(onThemeChange, chosenTheme, () => "system");

/** Whether the app is dark now. Only for what the browser draws: the server always says no. */
export const useDark = () => useSyncExternalStore(onThemeChange, isDark, isDark);
