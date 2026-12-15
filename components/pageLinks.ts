import type { MouseEvent } from "react";
import { pageOfHref } from "@/lib/markdown.ts";

/** The page of the PDF that a click asks for, when it was on a link such as `#page-12`. Otherwise `null`. */
export function pageOfClick(event: MouseEvent): number | null {
  const link = (event.target as HTMLElement).closest?.('a[href^="#page-"]');
  return pageOfHref(link?.getAttribute("href"));
}
