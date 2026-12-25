import type { Place } from "@/lib/explanations.ts";

/**
 * A dashed line under words that have an explanation, for inside the viewer. In the dark theme, the
 * layer over a page changes this colour like everything else on it, so it has to work on both.
 */
export const WORD_MARKS = `.word-marks { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none }
.word-marks path { fill: none; stroke: #3a9468; stroke-width: 1.5px; stroke-dasharray: 4 3; vector-effect: non-scaling-stroke }`;

/** Draws these lines on a page, in place of the ones it had. `size` is in the page's own measure, like the places. */
export function markWords(page: HTMLElement, size: { width: number; height: number }, places: Place[]) {
  page.querySelector(":scope > .word-marks")?.remove();
  if (places.length === 0) return;
  // A word in an explained sentence has the sentence's line. Its own would only fill the gaps in that one.
  const apart = places.filter(({ rect }, index) => !places.slice(index + 1).some((longer) => isIn(rect, longer.rect)));
  // From corner to corner of the printed line, so it's also right under words that stand sideways.
  const lines = apart.map(({ quad: { lowerLeft, lowerRight } }) => `M${lowerLeft.x} ${lowerLeft.y}L${lowerRight.x} ${lowerRight.y}`);
  page.insertAdjacentHTML(
    "beforeend",
    `<svg class="word-marks" aria-hidden="true" viewBox="0 0 ${size.width} ${size.height}" preserveAspectRatio="none"><path d="${lines.join("")}"/></svg>`,
  );
}

/** Letters differ in height, so a word can stand out from its line by a little. */
const isIn = (word: Place["rect"], line: Place["rect"]) =>
  word.x >= line.x - 1 &&
  word.y >= line.y - 1 &&
  word.x + word.width <= line.x + line.width + 1 &&
  word.y + word.height <= line.y + line.height + 1;
