"use client";

import type { Viewer } from "@embedpdf/viewer-react";
import { useCallback, useEffect, useRef } from "react";
import { request } from "@/components/client";
import { isDark, useDark } from "@/components/theme";
import type { Box } from "@/lib/pictures.ts";

/*
 * In the dark theme, a layer over every page turns white paper dark, with everything that's marked
 * on it. This cuts holes in that layer: a photo would look like a negative, and what is dark already
 * would turn white.
 */

const PAGE = '[style*="--epdf-page-background"]';

/**
 * For inside the viewer, which keeps the app's own styles out. `PdfPane.module.css` sets the filter.
 *
 * A page's edge is rarely on a whole pixel, and a light line would be left there. So the picture of
 * the page ends 2px earlier, under a border in the colour that white paper gets. A photo's outermost
 * pixels are mixed with the white paper around it, so a frame in that colour covers them too.
 * `will-change` makes the browser put a page together by itself, so the layer doesn't turn what's
 * around it.
 *
 * The holes are measured in page widths (`cqw`), so a page is a container.
 */
export const DARK_PAGES = `.dark ${PAGE} { container-type: inline-size; will-change: opacity }
.dark ${PAGE} > :is(img, [style*="isolation"]) { clip-path: inset(2px) }
.dark ${PAGE}::after {
  content: "";
  position: absolute;
  inset: -1px;
  border: 4px solid #000;
  z-index: 2;
  pointer-events: none;
  -webkit-backdrop-filter: var(--page-filter);
  backdrop-filter: var(--page-filter);
  clip-path: var(--page-holes, none);
}
.dark ${PAGE}[style*="--photo-frames"]::before {
  content: "";
  position: absolute;
  inset: -1px;
  z-index: 3;
  pointer-events: none;
  background: #000;
  clip-path: var(--photo-frames);
}`;

/** Call `start` when the viewer is there. */
export function useDarkPages(documentId: string) {
  const dark = useDark();
  const photos = useRef<Box[][] | null>(null);
  const cutAll = useRef(() => {});

  useEffect(() => {
    if (!dark) return;
    cutAll.current();
    if (photos.current) return;
    const stop = new AbortController();
    request<Box[][]>(`/api/documents/${documentId}/pictures`, { signal: stop.signal }).then(
      (found) => {
        photos.current = found;
        cutAll.current();
      },
      () => {}, // Then photos turn dark with their page.
    );
    return () => stop.abort();
  }, [dark, documentId]);

  const start = useCallback((viewer: Viewer, inside: ShadowRoot) => {
    const cut = (page: HTMLElement) => {
      const picture = page.querySelector<HTMLImageElement>(":scope > img");
      if (picture?.naturalWidth) cutHoles(page, picture, photos.current?.[indexOf(viewer, page)] ?? []);
    };
    cutAll.current = () => inside.querySelectorAll<HTMLElement>(PAGE).forEach(cut);
    const drawn = (event: Event) => {
      const page = (event.target as HTMLElement).parentElement;
      if (isDark() && page?.matches(PAGE)) cut(page);
    };
    inside.addEventListener("load", drawn, true);
  }, []);

  return { dark, start };
}

/** Which page it is, counted from 0. The viewer draws the pages in the order of its list. */
function indexOf(viewer: Viewer, page: HTMLElement): number {
  const place = page.parentElement!;
  const stage = viewer.tryGet(page.closest('[role="listbox"]') ? "thumbnails" : "stage");
  return stage?.listVisiblePages()[[...place.parentElement!.children].indexOf(place)]?.pageIndex ?? -1;
}

/** Leaves a page's photos as they are, or all of a page that is dark itself. */
function cutHoles(page: HTMLElement, picture: HTMLImageElement, photos: Box[]): void {
  const whole = { left: 0, top: 0, right: 1, bottom: picture.naturalHeight / picture.naturalWidth };
  const paper = isPaper(picture, whole);
  const holes = paper ? together(photos.filter((photo) => !isPaper(picture, photo))) : [whole];
  page.style.setProperty("--page-holes", holes.length > 0 ? shapeAround(holes) : "none");
  if (paper && holes.length > 0) page.style.setProperty("--photo-frames", framesAround(holes));
  else page.style.removeProperty("--photo-frames");
}

const SIZE = 32;
let canvas: CanvasRenderingContext2D | null = null;

/** Whether more than half of it is light, as white paper, a scan and most diagrams are. Few photos are. */
function isPaper(picture: HTMLImageElement, { left, top, right, bottom }: Box): boolean {
  canvas ??= Object.assign(document.createElement("canvas"), { width: SIZE, height: SIZE }).getContext("2d", { willReadFrequently: true })!;
  const width = picture.naturalWidth;
  canvas.drawImage(picture, left * width, top * width, (right - left) * width, (bottom - top) * width, 0, 0, SIZE, SIZE);
  const { data } = canvas.getImageData(0, 0, SIZE, SIZE);
  let light = 0;
  for (let at = 0; at < data.length; at += 4) {
    if (0.2126 * data[at]! + 0.7152 * data[at + 1]! + 0.0722 * data[at + 2]! > 0.75 * 255) light++;
  }
  return light > (SIZE * SIZE) / 2;
}

/** Makes one hole of those that overlap. In the shape below, a hole in a hole would be filled again. */
function together(boxes: Box[]): Box[] {
  const apart: Box[] = [];
  for (let box of boxes) {
    for (let index = apart.length - 1; index >= 0; index--) {
      const other = apart[index]!;
      if (box.left >= other.right || box.right <= other.left || box.top >= other.bottom || box.bottom <= other.top) continue;
      box = {
        left: Math.min(box.left, other.left),
        top: Math.min(box.top, other.top),
        right: Math.max(box.right, other.right),
        bottom: Math.max(box.bottom, other.bottom),
      };
      apart.splice(index, 1);
    }
    apart.push(box);
  }
  return apart;
}

/** The viewer draws a photo on whole pixels, so a hole has to end on one too. The layer starts 1px before the page. */
function shapeAround(holes: Box[]): string {
  const pixel = `${1 / window.devicePixelRatio}px`;
  const start = (widths: number) => `calc(1px + round(down, ${widths * 100}cqw, ${pixel}))`;
  const end = (widths: number) => `calc(1px + round(up, ${widths * 100}cqw, ${pixel}))`;
  const outlines = holes.map(({ left, top, right, bottom }) => {
    const [x1, y1, x2, y2] = [start(left), start(top), end(right), end(bottom)];
    return `${x1} ${y1}, ${x2} ${y1}, ${x2} ${y2}, ${x1} ${y2}, ${x1} ${y1}, 0 0`;
  });
  return `polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, ${outlines.join(", ")})`;
}

/**
 * A frame from a pixel outside each photo to a pixel inside it. The photo isn't always drawn exactly
 * where the PDF says, so it is two or three pixels wide.
 */
function framesAround(holes: Box[]): string {
  const pixel = 1 / window.devicePixelRatio;
  const at = (widths: number, way: "down" | "up", pixels: number) =>
    `calc(1px + round(${way}, ${widths * 100}cqw, ${pixel}px) + ${pixels * pixel}px)`;
  const outline = ([x1, y1, x2, y2]: string[]) => `${x1} ${y1}, ${x2} ${y1}, ${x2} ${y2}, ${x1} ${y2}, ${x1} ${y1}, 0 0`;
  const frames = holes.map(({ left, top, right, bottom }) => {
    const outside = [at(left, "down", -1), at(top, "down", -1), at(right, "up", 1), at(bottom, "up", 1)];
    const inside = [at(left, "up", 1), at(top, "up", 1), at(right, "down", -1), at(bottom, "down", -1)];
    return `${outline(outside)}, ${outline(inside)}`;
  });
  return `polygon(evenodd, 0 0, ${frames.join(", ")})`;
}
