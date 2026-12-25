import type { Viewer } from "@embedpdf/viewer-react";

/*
 * The viewer has no way to add something of our own to its pages, so we look for them inside it.
 */

/** A page, also a small one in the list of pages. */
export const PAGE = '[style*="--epdf-page-background"]';

/** Only a page to read. */
export const BIG_PAGE = `${PAGE}:not([role="listbox"] *)`;

/** Which page it is, counted from 0. The viewer draws the pages in the order of its list. */
export function pageIndexOf(viewer: Viewer, page: HTMLElement): number {
  const place = page.parentElement!;
  const stage = viewer.tryGet(page.matches(BIG_PAGE) ? "stage" : "thumbnails");
  return stage?.listVisiblePages()[[...place.parentElement!.children].indexOf(place)]?.pageIndex ?? -1;
}
