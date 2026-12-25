import { oneLine } from "./markdown.ts";
import type { OpenDocument, PageRef } from "./pdf.ts";

/**
 * What the reader wrote about a word or a sentence of a PDF. Pointing at those words shows it,
 * wherever the PDF uses them. This finds them, in the browser: one page at a time, because a look
 * through a whole book takes seconds.
 */
export type Explanation = { words: string; text: string };

export const MAX_EXPLANATION_CHARS = 10_000;

/** The same for "Borrowing" and "borrowing", which have one explanation. */
export const keyOf = (words: string) => words.normalize("NFKD").toUpperCase().toLowerCase();

/**
 * What a word is made of. A mark belongs to its letter, such as a vowel in Hindi. In Chinese,
 * Japanese, Korean, Thai and a few more, other letters follow a word without a space, so theirs
 * don't tell where a word ends.
 */
const LETTER = String.raw`(?![\p{scx=Han}\p{scx=Hiragana}\p{scx=Katakana}\p{scx=Hangul}\p{scx=Thai}\p{scx=Lao}\p{scx=Khmer}\p{scx=Myanmar}])[\p{L}\p{M}\p{N}_]`;
/** Characters that don't show, such as a soft hyphen, can be in between. */
const HIDDEN = String.raw`\p{Cf}*`;
const STARTS_WITH_LETTER = new RegExp(`^${HIDDEN}${LETTER}`, "u");
const ENDS_WITH_LETTER = new RegExp(`${LETTER}${HIDDEN}$`, "u");
const FIRST_LETTERS = new RegExp(`^(?:${HIDDEN}${LETTER})*`, "u");
const LAST_LETTERS = new RegExp(`(?:${LETTER}${HIDDEN})*$`, "u");

const STOPS = String.raw`\s.,;:!?…、。，．；：！？।॥؟،؛`;
const OPENING = new RegExp(String.raw`^[${STOPS}\p{Ps}\p{Pi}"']+`, "u");
const CLOSING = new RegExp(String.raw`[${STOPS}\p{Pe}\p{Pf}"']*$`, "u");
const LAST_STOPS = new RegExp(`[${STOPS}]+$`, "u");

/**
 * The words that are meant by a selection. `before` and `after` are the text around it: a word that's
 * only half selected is taken whole. The full stops, quotes and brackets around the words go, so
 * they're found elsewhere too. What closes something inside them stays, as in "O(n)".
 */
export function wholeWords(before: string, selected: string, after: string): string {
  const start = STARTS_WITH_LETTER.test(selected) ? before.match(LAST_LETTERS)![0] : "";
  const end = ENDS_WITH_LETTER.test(selected) ? after.match(FIRST_LETTERS)![0] : "";
  const all = oneLine(start + selected + end);

  const words = all.replace(OPENING, "");
  const inside = words.replace(CLOSING, "");
  const closing = /[\p{Ps}\p{Pi}"]/u.test(inside) ? words.slice(inside.length).replace(LAST_STOPS, "") : "";
  // Without a letter, the brackets matter: "[12]" is a source, and 12 can be anything.
  return /\p{L}/u.test(inside) ? inside + closing : all.replace(LAST_STOPS, "") || all;
}

/** Whether words that were found aren't a part of a longer word, as "own" is in "owner". */
export function areWhole({ before, match, after }: { before: string; match: string; after: string }): boolean {
  const cutBefore = ENDS_WITH_LETTER.test(before) && STARTS_WITH_LETTER.test(match);
  const cutAfter = ENDS_WITH_LETTER.test(match) && STARTS_WITH_LETTER.test(after);
  return !cutBefore && !cutAfter;
}

/** One printed line of explained words, in the page's own measure. A sentence can take several. */
export type Place = {
  explanation: Explanation;
  rect: { x: number; y: number; width: number; height: number };
  /** Its lower corners as you read it. Words that stand sideways have them on another side of `rect`. */
  quad: Record<"lowerLeft" | "lowerRight", { x: number; y: number }>;
};

/** Everywhere a page uses explained words. The shortest come first: a word before the sentence it's in. */
export async function placesOn(
  pdf: Pick<OpenDocument, "search">,
  page: PageRef,
  explanations: Explanation[],
): Promise<Place[]> {
  const found = await Promise.all(
    explanations.map(async (explanation) => {
      const { matches } = await pdf.search.query({
        text: explanation.words,
        matchDiacritics: true,
        snippets: true,
        from: page,
        limit: { pages: 1 },
      });
      return matches
        .filter(({ snippet }) => areWhole(snippet!))
        .flatMap(({ segments }) => segments.map(({ rect, quad }) => ({ explanation, rect, quad })));
    }),
  );
  return found.flat().sort((a, b) => a.explanation.words.length - b.explanation.words.length);
}
