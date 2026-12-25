import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { localEngine } from "@embedpdf/engine";
import type { OpenDocument } from "../lib/pdf.ts";
import { samplePdf, streamOf, temporaryData } from "./setup.ts";

const data = temporaryData();
const documents = await import("../lib/documents.ts");
const { areWhole, placesOn, wholeWords } = await import("../lib/explanations.ts");

const engine = localEngine({ runtime: { prefer: "wasm" } });
let pdf: OpenDocument;
let id: string;
before(async () => {
  const bytes = await samplePdf();
  id = (await documents.addDocument(streamOf(bytes), "book.pdf")).document.id;
  pdf = await engine.open({ kind: "bytes", bytes });
});
after(async () => {
  await engine.destroy();
  await data.cleanUp();
});

/** The words that have a place on a page, once for every printed line they're on. */
async function found(page: number, ...words: string[]) {
  const { pages } = await pdf.pages.list();
  const places = await placesOn(pdf, pages[page - 1]!.ref, words.map((words) => ({ words, text: "What it means" })));
  return places.map(({ explanation }) => explanation.words);
}

test("a word is found everywhere it's used, whatever its capitals", async () => {
  assert.deepEqual(await found(1, "owner"), Array(5).fill("owner"), "but not in “Ownership”");
  assert.deepEqual(await found(3, "borrowing"), ["borrowing", "borrowing"], "the heading and the text");
  assert.deepEqual(await found(3, "BORROWING"), ["BORROWING", "BORROWING"]);
  assert.deepEqual(await found(2, "borrowing"), [], "only the page that was asked for");
});

test("a sentence is found over its printed lines, and a word in it comes first", async () => {
  assert.deepEqual(await found(3, "This is called borrowing", "borrowing"), [
    "borrowing",
    "borrowing",
    "This is called borrowing",
    "This is called borrowing",
  ]);
});

test("a place is where the word is printed", async () => {
  const { pages } = await pdf.pages.list();
  const page = pages[3]!;
  const [place] = await placesOn(pdf, page.ref, [{ words: "dangling reference", text: "What it means" }]);
  const { rect: { x, y, width, height }, quad } = place!;
  const layout = await pdf.page(page.ref).text.layout();
  const under = layout.wordAt({ x: x + 5, y: y + height / 2 });
  assert.equal((await pdf.page(page.ref).text.slice(under!)).trim(), "dangling");
  assert.ok(width > height, "along the line");
  assert.deepEqual(quad.lowerRight, { x: x + width, y: y + height }, "and its lower corners are where the line goes");
});

test("a selection means whole words, without the punctuation around them", () => {
  for (const [before, selected, after, words] of [
    ["", "owner.", " When", "owner"], // What a double-click picks.
    ["garbage", "\ncollector. ", "Every", "collector"],
    ["This is called b", "orrowin", "g. You may", "borrowing"],
    ["ownership. T", "his is called\nborrowing.", " You", "This is called borrowing"],
    ["(see ", "“owner”).", "", "owner"],
    ["takes ", "O(n log n),", " which", "O(n log n)"],
    ["let s1 = ", 'String::from("hello");', "", 'String::from("hello")'],
    ["", "He said “hello.”", " Then", "He said “hello.”"],
    ["", "&mut ", "T", "&mut"],
    ["in ", "C++.", "", "C++"],
    ["shown by ", "[12].", "", "[12]"],
    ["a ", "=", " b", "="],
    ["", "...", "", "..."],
    ["वि", "चार", " है", "विचार"],
    ["的", "Rust", "语言", "Rust"],
    ["中的", "所有权", "系统", "所有权"],
  ] as const) {
    assert.equal(wholeWords(before, selected, after), words, `“${selected}” in “${before}${selected}${after}”`);
  }
});

test("a part of a longer word is another word", () => {
  for (const [before, match, after, whole] of [
    ["the ", "owner", ".", true],
    ["the ", "owner", "ship", false],
    ["co", "owner", " of", false],
    ["co-", "owner", " of", true],
    ["p", "->", "x", true],
    ["वि", "चार", " है", false], // The letter before it ends in a vowel sign.
    ["中的", "所有权", "系统", true],
    ["", "소유권", "은", true],
  ] as const) {
    assert.equal(areWhole({ before, match, after }), whole, `“${match}” in “${before}${match}${after}”`);
  }
});

test("a word has one explanation in each PDF, and an empty one is deleted", () => {
  assert.deepEqual(documents.listExplanations(id), []);
  documents.saveExplanation(id, { words: "Borrowing", text: " Using it without owning it.\n" });
  documents.saveExplanation(id, { words: "owner", text: "Who frees the value." });
  documents.saveExplanation(id, { words: "borrowing", text: "A loan." });
  assert.deepEqual(documents.listExplanations(id), [
    { words: "Borrowing", text: "A loan." },
    { words: "owner", text: "Who frees the value." },
  ]);

  documents.saveExplanation(id, { words: "OWNER", text: " " });
  assert.deepEqual(documents.listExplanations(id), [{ words: "Borrowing", text: "A loan." }]);
});

test("explanations belong to a PDF that's there, and go with it", async () => {
  assert.throws(() => documents.saveExplanation("zzzzzzzzzzzz", { words: "owner", text: "Who?" }), /not found/);
  await documents.deleteDocument(id);
  assert.deepEqual(documents.listExplanations(id), []);
});
