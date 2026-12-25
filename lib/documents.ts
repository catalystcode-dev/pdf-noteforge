import { createHash } from "node:crypto";
import { createReadStream, createWriteStream, existsSync } from "node:fs";
import { mkdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { all, one, run, transaction } from "./db.ts";
import { notFound, UserError } from "./errors.ts";
import { keyOf, type Explanation } from "./explanations.ts";
import { checkId, newId } from "./ids.ts";
import type { LastView } from "./last-view.ts";
import { dataPath } from "./paths.ts";
import { readPdf, readPdfMarks, type Mark, type OutlineEntry } from "./pdf.ts";
import { readPictures, type Box } from "./pictures.ts";

export const MAX_PDF_BYTES = 200 * 1024 * 1024;

export type DocumentInfo = {
  id: string;
  title: string;
  fileName: string;
  size: number;
  pageCount: number;
  /** How much text it has, in characters. */
  textChars: number;
  /** Too little text for its pages: a scan, which the AI can only read as pictures. */
  scanned: boolean;
  /** Goes up with every save of the highlights. */
  revision: number;
  lastView: LastView;
  createdAt: number;
  openedAt: number;
};

export type Highlight = Mark & { position: number };

type DocumentRow = {
  id: string;
  title: string;
  file_name: string;
  size: number;
  page_count: number;
  text_chars: number;
  revision: number;
  last_view: string;
  created_at: number;
  opened_at: number;
};

const COLUMNS =
  "id, title, file_name, size, page_count, text_chars, revision, last_view, created_at, opened_at";

const toInfo = (row: DocumentRow): DocumentInfo => ({
  id: row.id,
  title: row.title,
  fileName: row.file_name,
  size: row.size,
  pageCount: row.page_count,
  textChars: row.text_chars,
  scanned: row.text_chars < row.page_count * 40,
  revision: row.revision,
  lastView: JSON.parse(row.last_view),
  createdAt: row.created_at,
  openedAt: row.opened_at,
});

const folder = (id: string) => dataPath("files", checkId(id));
const originalFile = (id: string) => `${folder(id)}/original.pdf`;
const annotatedFile = (id: string) => `${folder(id)}/annotated.pdf`;
export const coverFile = (id: string) => `${folder(id)}/cover.png`;

export type DocumentSummary = DocumentInfo & { highlights: number; chats: number; hasNotes: boolean };

export function listDocuments(): DocumentSummary[] {
  type SummaryRow = DocumentRow & { highlights: number; chats: number; has_notes: number };
  return all<SummaryRow>(
    `SELECT ${COLUMNS}, trim(notes) <> '' AS has_notes,
       (SELECT count(*) FROM highlights WHERE document_id = documents.id) AS highlights,
       (SELECT count(*) FROM chats WHERE document_id = documents.id) AS chats
     FROM documents ORDER BY opened_at DESC`,
  ).map((row) => ({
    ...toInfo(row),
    highlights: row.highlights,
    chats: row.chats,
    hasNotes: row.has_notes === 1,
  }));
}

export function getDocument(id: string): DocumentInfo {
  const row = one<DocumentRow>(`SELECT ${COLUMNS} FROM documents WHERE id = ?`, checkId(id));
  if (!row) throw notFound("That PDF");
  return toInfo(row);
}

/** Stores an uploaded PDF and reads its text. The same file twice gives the document already there. */
export async function addDocument(
  body: ReadableStream<Uint8Array>,
  fileName: string,
): Promise<{ document: DocumentInfo; existing: boolean }> {
  const id = newId();
  const dir = folder(id);
  await mkdir(dir, { recursive: true, mode: 0o700 });
  try {
    const sha256 = await receive(body, originalFile(id));

    const same = one<{ id: string }>("SELECT id FROM documents WHERE sha256 = ?", sha256);
    if (same) {
      await rm(dir, { recursive: true, force: true });
      return { document: getDocument(same.id), existing: true };
    }

    const bytes = new Uint8Array(await readFile(originalFile(id)));
    const size = bytes.byteLength;
    const facts = await readPdf(bytes);
    if (facts.pages.length === 0) throw new UserError("This PDF has no pages.");
    if (facts.cover) await writeFile(coverFile(id), facts.cover);

    const now = Date.now();
    transaction(() => {
      run(
        `INSERT INTO documents (id, title, file_name, size, sha256, page_count, text_chars, outline, created_at, opened_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        id,
        titleFor(facts.title, fileName),
        fileName,
        size,
        sha256,
        facts.pages.length,
        facts.pages.reduce((sum, text) => sum + text.trim().length, 0),
        JSON.stringify(facts.outline),
        now,
        now,
      );
      facts.pages.forEach((text, index) => {
        run("INSERT INTO pages (document_id, page, text) VALUES (?, ?, ?)", id, index + 1, text);
      });
      storeMarks(id, facts.marks);
    });
    return { document: getDocument(id), existing: false };
  } catch (error) {
    await rm(dir, { recursive: true, force: true });
    throw error;
  }
}

/** Writes an upload to disk piece by piece, so a big PDF never sits in memory twice. */
async function receive(body: ReadableStream<Uint8Array>, file: string): Promise<string> {
  const hash = createHash("sha256");
  let size = 0;
  let start = Buffer.alloc(0);
  async function* check(source: AsyncIterable<Uint8Array>) {
    for await (const chunk of source) {
      size += chunk.byteLength;
      if (size > MAX_PDF_BYTES) throw new UserError("This PDF is larger than 200 MB, which is the limit.", 413);
      if (start.byteLength < 1024) start = Buffer.concat([start, chunk]).subarray(0, 1024);
      hash.update(chunk);
      yield chunk;
    }
  }
  await pipeline(
    Readable.fromWeb(body as Parameters<typeof Readable.fromWeb>[0]),
    check,
    createWriteStream(file, { mode: 0o600 }),
  );
  if (!start.includes("%PDF-")) throw new UserError("This file is not a PDF.");
  return hash.digest("hex");
}

function titleFor(title: string | null, fileName: string): string {
  const fromFile = fileName.replace(/\.pdf$/i, "").replace(/[_]+/g, " ").trim() || "Untitled PDF";
  // Programs often leave their own names here, such as "Microsoft Word - final2.docx" or "untitled".
  const useful = title && title.length > 3 && !/^(untitled|microsoft|slide \d|.*\.(docx?|pptx?|indd|tex|html?)$)/i.test(title);
  return (useful ? title : fromFile).slice(0, 200);
}

export type SavedPdf = { path: string; size: number; stream: () => ReadableStream<Uint8Array> };

/** The PDF with the saved highlights, or the file as it was uploaded. */
export async function pdfFile(id: string, version: "current" | "original" = "current"): Promise<SavedPdf> {
  getDocument(id);
  const path = version === "current" && existsSync(annotatedFile(id)) ? annotatedFile(id) : originalFile(id);
  const { size } = await stat(path).catch(() => {
    throw notFound("The PDF file");
  });
  return { path, size, stream: () => Readable.toWeb(createReadStream(path)) as ReadableStream<Uint8Array> };
}

/** Where the pictures are on every page. */
export async function getPictures(id: string): Promise<Box[][]> {
  const { path } = await pdfFile(id, "original");
  return readPictures(new Uint8Array(await readFile(path)));
}

/**
 * Saves the PDF with its highlights, and reads them into the database, so the list always says
 * what the file says. `revision` is the one the reader started from: when another tab saved in
 * the meantime, this one is refused instead of wiping that tab's work.
 */
export async function saveAnnotated(
  id: string,
  revision: number,
  body: ReadableStream<Uint8Array>,
): Promise<{ revision: number; highlights: Highlight[] }> {
  const document = getDocument(id);
  const file = `${folder(id)}/saving-${newId()}.pdf`;
  try {
    await receive(body, file);
    const { pageCount, marks } = await readPdfMarks(new Uint8Array(await readFile(file)));
    if (pageCount !== document.pageCount) {
      throw new UserError("The saved PDF has a different number of pages, so it was not stored.");
    }
    // Checked after the slow part, right before the file is replaced.
    if (getDocument(id).revision !== revision) {
      throw new UserError("This PDF was changed in another tab. Reload this page to see the latest highlights.", 409);
    }
    await rename(file, annotatedFile(id));
    transaction(() => {
      run("UPDATE documents SET revision = ? WHERE id = ?", revision + 1, id);
      storeMarks(id, marks);
    });
    return { revision: revision + 1, highlights: listHighlights(id) };
  } finally {
    await rm(file, { force: true });
  }
}

function storeMarks(id: string, marks: Mark[]): void {
  run("DELETE FROM highlights WHERE document_id = ?", id);
  marks.forEach((mark, position) => {
    run(
      "INSERT INTO highlights (document_id, position, page, kind, color, text, comment) VALUES (?, ?, ?, ?, ?, ?, ?)",
      id,
      position,
      mark.page,
      mark.kind,
      mark.color,
      mark.text,
      mark.comment,
    );
  });
}

export function listHighlights(id: string): Highlight[] {
  return all<Highlight>(
    "SELECT position, page, kind, color, text, comment FROM highlights WHERE document_id = ? ORDER BY position",
    checkId(id),
  );
}

export function renameDocument(id: string, title: string): void {
  getDocument(id);
  const clean = title.trim().slice(0, 200);
  if (!clean) throw new UserError("Please write a title.");
  run("UPDATE documents SET title = ? WHERE id = ?", clean, id);
}

/** Remembers how the reader is left. The chat that's open keeps the place too, for when it's opened again. */
export function rememberView(id: string, view: LastView): void {
  const { place, chat } = view;
  run("UPDATE documents SET last_view = ? WHERE id = ?", JSON.stringify(view), id);
  if (place && chat) run("UPDATE chats SET place = ? WHERE id = ? AND document_id = ?", JSON.stringify(place), chat, id);
}

export function markOpened(id: string): void {
  run("UPDATE documents SET opened_at = ? WHERE id = ?", Date.now(), checkId(id));
}

/** Deletes the PDF, its notes, highlights, explanations and chats. */
export async function deleteDocument(id: string): Promise<void> {
  getDocument(id);
  run("DELETE FROM documents WHERE id = ?", id);
  await rm(folder(id), { recursive: true, force: true });
}

export type Notes = { text: string; revision: number };

export function getNotes(id: string): Notes {
  const row = one<{ notes: string; notes_revision: number }>(
    "SELECT notes, notes_revision FROM documents WHERE id = ?",
    checkId(id),
  );
  if (!row) throw notFound("That PDF");
  return { text: row.notes, revision: row.notes_revision };
}

export const MAX_NOTES_CHARS = 2_000_000;

export function saveNotes(id: string, text: string, revision: number): number {
  const current = getNotes(id);
  if (current.revision !== revision) {
    throw new UserError("These notes were changed in another tab. Reload this page to see the latest version.", 409);
  }
  if (text.length > MAX_NOTES_CHARS) throw new UserError("These notes are too long to save.", 413);
  run("UPDATE documents SET notes = ?, notes_revision = ? WHERE id = ?", text, revision + 1, id);
  return revision + 1;
}

export function listExplanations(id: string): Explanation[] {
  return all<Explanation>("SELECT words, text FROM explanations WHERE document_id = ? ORDER BY key", checkId(id));
}

/** Keeps what's written about some words, in place of what was there. An empty text deletes it. */
export function saveExplanation(id: string, { words, text }: Explanation): void {
  getDocument(id);
  const key = keyOf(words);
  if (text.trim()) {
    run(
      `INSERT INTO explanations (document_id, key, words, text) VALUES (?, ?, ?, ?)
       ON CONFLICT (document_id, key) DO UPDATE SET text = excluded.text`,
      id,
      key,
      words,
      text.trim(),
    );
  } else {
    run("DELETE FROM explanations WHERE document_id = ? AND key = ?", id, key);
  }
}

export function getPages(id: string, pages?: number[]): { page: number; text: string }[] {
  checkId(id);
  if (!pages) {
    return all("SELECT page, text FROM pages WHERE document_id = ? ORDER BY page", id);
  }
  if (pages.length === 0) return [];
  const marks = pages.map(() => "?").join(", ");
  return all(`SELECT page, text FROM pages WHERE document_id = ? AND page IN (${marks}) ORDER BY page`, id, ...pages);
}

/** The PDF's own table of contents; empty when it has none. */
export function getOutline(id: string): OutlineEntry[] {
  return JSON.parse(one<{ outline: string }>("SELECT outline FROM documents WHERE id = ?", checkId(id))?.outline ?? "[]");
}

/** Pages that talk about the words in `question`, the closest match first. */
export function searchPages(id: string, question: string, limit: number): number[] {
  const words = [...new Set(question.toLowerCase().match(/[\p{L}\p{N}]{2,}/gu) ?? [])]
    .filter((word) => !COMMON_WORDS.has(word))
    .slice(0, 40);
  if (words.length === 0) return [];
  const query = words.map((word) => `"${word}"`).join(" OR ");
  return all<{ page: number }>(
    `SELECT pages.page AS page FROM pages_search
     JOIN pages ON pages.id = pages_search.rowid
     WHERE pages_search MATCH ? AND pages.document_id = ?
     ORDER BY bm25(pages_search) LIMIT ?`,
    query,
    checkId(id),
    limit,
  ).map((row) => row.page);
}

const COMMON_WORDS = new Set(
  `a about all also an and any are as at be because been but by can could did do does explain for from give had
   has have how i if in into is it its just like make me more most my no not of on one or our out page pdf
   please say show so some summarise summarize tell than that the their them then there these they this to
   us use was we were what when where which who why will with would you your`
    .split(/\s+/)
    .filter(Boolean),
);
