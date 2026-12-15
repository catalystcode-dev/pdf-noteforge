/** How the app looks. "system" is like the rest of the computer. Each browser remembers it by itself. */
export const THEMES = ["system", "light", "dark"] as const;
export type Theme = (typeof THEMES)[number];

/**
 * Writes the theme on <html>, where `base.css` reads it. The layouts put this function into the
 * page as text, so it runs before anything is drawn and a dark page never flashes white. That's
 * why it can't use anything from outside itself.
 */
export function showTheme(): void {
  let chosen: string | null = null;
  try {
    chosen = localStorage.getItem("theme");
  } catch {
    // This browser doesn't let pages store anything. Then the app looks like the computer.
  }
  const dark = chosen === "dark" || (chosen !== "light" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
}
