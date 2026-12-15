"use client";

import { useLayoutEffect, useSyncExternalStore } from "react";
import { showTheme } from "@/lib/theme.ts";

const never = () => () => {};

/**
 * Sets the theme before the page is drawn. The script does it when it comes with the page. A browser
 * doesn't run a script that is added later, as on a "not found" page, and there the effect does it.
 */
export function ThemeScript() {
  const cameWithPage = useSyncExternalStore(never, () => false, () => true);
  useLayoutEffect(showTheme, []);
  return cameWithPage && <script suppressHydrationWarning dangerouslySetInnerHTML={{ __html: `(${showTheme})()` }} />;
}
