import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readdir } from "node:fs/promises";
import path from "node:path";
import { after, before, test } from "node:test";
import { localEngine } from "@embedpdf/engine";
import { samplePdf, streamOf, temporaryData } from "./setup.ts";

const data = temporaryData();
const documents = await import("../lib/documents.ts");

let pdf: Uint8Array;
let id: string;

before(async () => {
  pdf = await samplePdf();
  id = (await documents.addDocument(streamOf(pdf), "my_rust-notes.pdf")).document.id;
});
after(data.cleanUp);

/** What the viewer does: adds marks to the PDF and gives back the new file. */
async function annotate(source: Uint8Array, marks: { find: string; kind: "highlight" | "strikeout"; color: string; comment?: string }[]) {
  const engine = localEngine({ runtime: { prefer: "wasm" } });
  const doc = await engine.open({ kind: "bytes", bytes: source.slice() });
  for (const mark of marks) {
    const match = (await doc.search.query({ text: mark.find })).matches[0];
    assert.ok(match, `"${mark.find}" is in the PDF`);
    await doc.page(match.page).annotations.create({
      subtype: mark.kind,
      quadPoints: match.segments.map((segment) => segment.quad),
      color: mark.color,
      ...(mark.comment ? { contents: mark.comment } : {}),
    });
  }
  const bytes = await doc.download();
  await doc.close();
  await engine.destroy();
  return new Uint8Array(bytes);
}

test("an uploaded PDF keeps its title, pages, text and cover", () => {
  const document = documents.getDocument(id);
  assert.equal(document.title, "Rust Ownership Primer");
  assert.equal(document.fileName, "my_rust-notes.pdf");
  assert.equal(document.pageCount, 4);
  assert.equal(document.scanned, false);
  assert.match(documents.getPages(id, [3])[0]!.text, /This is called\s+borrowing/);
  assert.ok(existsSync(documents.coverFile(id)));
});

test("the same file again opens the PDF already there", async () => {
  const again = await documents.addDocument(streamOf(pdf), "copy.pdf");
  assert.equal(again.existing, true);
  assert.equal(again.document.id, id);
  assert.equal((await readdir(path.join(data.dir, "files"))).length, 1);
});

test("files that are not PDFs are refused and leave nothing behind", async () => {
  const bytes = (text: string) => streamOf(new TextEncoder().encode(text));
  await assert.rejects(documents.addDocument(bytes("<html>hello</html>"), "page.pdf"), /not a PDF/);
  await assert.rejects(documents.addDocument(bytes("%PDF-1.7 then nothing"), "broken.pdf"), /could not be opened/);
  assert.equal((await readdir(path.join(data.dir, "files"))).length, 1);
});

test("saving highlights reads back the words, the colour and the comment", async () => {
  const marked = await annotate(pdf, [
    { find: "Every value in Rust has a single owner. When the owner goes out of scope", kind: "highlight", color: "#fde047" },
    { find: "dangling reference", kind: "highlight", color: "#86efac", comment: "Explain this with a picture" },
    { find: "they implement the Copy trait", kind: "strikeout", color: "#dc2626" },
  ]);
  const saved = await documents.saveAnnotated(id, 0, streamOf(marked));
  assert.equal(saved.revision, 1);
  assert.deepEqual(
    saved.highlights.map(({ page, kind, color, text, comment }) => ({ page, kind, color, text, comment })),
    [
      {
        page: 1,
        kind: "highlight",
        color: "#fde047",
        text: "Every value in Rust has a single owner. When the owner goes out of scope",
        comment: "",
      },
      { page: 2, kind: "strikeout", color: "#dc2626", text: "they implement the Copy trait", comment: "" },
      { page: 4, kind: "highlight", color: "#86efac", text: "dangling reference", comment: "Explain this with a picture" },
    ],
  );
});

test("a second tab can't wipe out newer highlights", async () => {
  const marked = await annotate(pdf, [{ find: "Borrowing", kind: "highlight", color: "#fde047" }]);
  await assert.rejects(documents.saveAnnotated(id, 0, streamOf(marked)), /another tab/);
  assert.equal(documents.listHighlights(id).length, 3);
  const files = await readdir(path.join(data.dir, "files", id));
  assert.deepEqual(files.sort(), ["annotated.pdf", "cover.png", "original.pdf"]);
});

test("the original file is never changed", async () => {
  const original = await documents.pdfFile(id, "original");
  const current = await documents.pdfFile(id);
  assert.equal(original.size, pdf.byteLength);
  assert.ok(current.size > original.size);
});

test("notes are saved, and an old tab can't overwrite newer ones", () => {
  assert.equal(documents.saveNotes(id, "# First", 0), 1);
  assert.equal(documents.getNotes(id).text, "# First");
  assert.throws(() => documents.saveNotes(id, "old tab", 0), /another tab/);
});

test("searching finds the right page, and odd text doesn't break it", () => {
  assert.equal(documents.searchPages(id, "What is a dangling reference?", 3)[0], 4);
  assert.equal(documents.searchPages(id, "how does borrow work", 3)[0], 3);
  assert.deepEqual(documents.searchPages(id, '"* OR NEAR( ) -- ;', 3), []);
  assert.deepEqual(documents.searchPages(id, "what is the", 3), []);
});

test("ids from the address can't reach other folders", async () => {
  for (const bad of ["../../etc/pass", "..", "", "ABCDEFGHIJKL", "a/b"]) {
    assert.throws(() => documents.getDocument(bad), /not valid/);
    await assert.rejects(documents.deleteDocument(bad), /not valid/);
  }
});

test("deleting a PDF removes its files, pages and highlights", async () => {
  await documents.deleteDocument(id);
  assert.throws(() => documents.getDocument(id), /not found/);
  assert.equal((await readdir(path.join(data.dir, "files"))).length, 0);
  assert.deepEqual(documents.searchPages(id, "borrowing", 3), []);
});
