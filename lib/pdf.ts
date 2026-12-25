import { localEngine } from "@embedpdf/engine";
import { UserError } from "./errors.ts";
import { oneLine } from "./markdown.ts";

/**
 * Reads PDFs on the server: text for the AI, a cover picture, and the highlights saved in the file.
 *
 * It's the same engine the viewer uses, always in its WebAssembly form: a PDF from the internet
 * can be built to attack the program that opens it, and WebAssembly keeps it away from the rest
 * of the computer.
 */
type Engine = ReturnType<typeof localEngine>;
export type OpenDocument = Awaited<ReturnType<Engine["open"]>>;

const shared = globalThis as typeof globalThis & { studioPdfEngine?: Engine };
const engine = () => (shared.studioPdfEngine ??= localEngine({ runtime: { prefer: "wasm" } }));

/** For tests and scripts, which can't end while the engine is running. */
export async function closeEngine(): Promise<void> {
  await shared.studioPdfEngine?.destroy();
  shared.studioPdfEngine = undefined;
}

export type MarkKind = "highlight" | "underline" | "strikeout" | "note" | "text";

export type Mark = {
  /** Counted from 1. */
  page: number;
  kind: MarkKind;
  color: string;
  /** The words in the PDF that are marked; empty for a sticky note. */
  text: string;
  /** What the reader wrote about it. */
  comment: string;
};

async function withPdf<T>(bytes: Uint8Array, read: (doc: OpenDocument) => Promise<T>): Promise<T> {
  let doc: OpenDocument;
  try {
    doc = await engine().open({ kind: "bytes", bytes });
  } catch (error) {
    const code = (error as { code?: string }).code ?? "";
    if (code.startsWith("DocPassword")) {
      throw new UserError(
        "This PDF is locked with a password. Open it in a PDF reader, save a copy without the password, and upload that copy.",
      );
    }
    throw new UserError("This file could not be opened as a PDF. It may be damaged.");
  }
  try {
    return await read(doc);
  } finally {
    await doc.close();
  }
}

/** A line of the table of contents: `level` 0 is a chapter, 1 a part of it, and so on. */
export type OutlineEntry = { title: string; page: number; level: number };

export type PdfFacts = {
  title: string | null;
  /** The text of every page, in order. */
  pages: string[];
  outline: OutlineEntry[];
  marks: Mark[];
  /** The first page as a PNG. */
  cover: Uint8Array | null;
};

export function readPdf(bytes: Uint8Array): Promise<PdfFacts> {
  return withPdf(bytes, async (doc) => {
    const { pages } = await doc.pages.list();
    const texts: string[] = [];
    for (const page of pages) texts.push((await doc.page(page.ref).text.get()).text);
    const metadata = await doc.metadata.get().catch(() => null);
    return {
      title: metadata?.title?.trim() || null,
      pages: texts,
      outline: await readOutline(doc).catch(() => []),
      marks: await readMarks(doc),
      cover: pages[0] ? await drawCover(doc, pages[0].ref).catch(() => null) : null,
    };
  });
}

export function readPdfMarks(bytes: Uint8Array): Promise<{ pageCount: number; marks: Mark[] }> {
  return withPdf(bytes, async (doc) => {
    const { pages } = await doc.pages.list();
    return { pageCount: pages.length, marks: await readMarks(doc) };
  });
}

export type PageRef = Parameters<OpenDocument["page"]>[0];

async function drawCover(doc: OpenDocument, page: PageRef): Promise<Uint8Array> {
  const image = await doc.page(page).render.image({ viewport: { kind: "width", width: 480 } });
  return new Uint8Array(await (await image.blob()).arrayBuffer());
}

async function readOutline(doc: OpenDocument): Promise<OutlineEntry[]> {
  const numberOf = await pageNumbers(doc);
  const { items } = await doc.outline.get();
  const levels = new Map<string, number>();
  const entries: OutlineEntry[] = [];
  for (const item of items) {
    const level = item.parent ? (levels.get(JSON.stringify(item.parent)) ?? 0) + 1 : 0;
    levels.set(JSON.stringify(item.ref), level);
    const page = item.target?.kind === "goto" ? numberOf.get(JSON.stringify(item.target.destination.page)) : undefined;
    const title = item.title.replace(/\s+/g, " ").trim();
    if (page && title && entries.length < 1000) entries.push({ title: title.slice(0, 200), page, level });
  }
  return entries;
}

/** Page numbers, counted from 1, by what the engine calls each page. */
async function pageNumbers(doc: OpenDocument): Promise<Map<string, number>> {
  const { pages } = await doc.pages.list();
  return new Map(pages.map((page) => [JSON.stringify(page.ref), page.index + 1]));
}

type Point = { x: number; y: number };
type Quad = { upperLeft: Point; upperRight: Point; lowerLeft: Point; lowerRight: Point };

const MARKUP = new Set(["highlight", "underline", "strikeout", "squiggly"]);

async function readMarks(doc: OpenDocument): Promise<Mark[]> {
  const numberOf = await pageNumbers(doc);
  const { annotations } = await doc.annotations.list();
  const marks: (Mark & { top: number; left: number })[] = [];

  for (const annotation of annotations) {
    // Replies belong to the mark they answer.
    if (annotation.reply) continue;
    const page = numberOf.get(JSON.stringify(annotation.page));
    if (!page) continue;
    const place = { page, top: annotation.rect.y, left: annotation.rect.x };
    const comment = (annotation.contents ?? "").trim();

    if (MARKUP.has(annotation.subtype) && "quadPoints" in annotation) {
      const text = await textUnder(doc, annotation.page, annotation.quadPoints as Quad[]);
      const kind = annotation.subtype === "squiggly" ? "underline" : (annotation.subtype as MarkKind);
      marks.push({ ...place, kind, color: colorOf(annotation), text, comment });
    } else if (annotation.subtype === "text" && comment) {
      // The PDF standard calls a sticky note "text".
      marks.push({ ...place, kind: "note", color: colorOf(annotation), text: "", comment });
    } else if (annotation.subtype === "free-text" && comment) {
      marks.push({ ...place, kind: "text", color: colorOf(annotation), text: "", comment });
    }
  }

  return marks
    .sort((a, b) => a.page - b.page || a.top - b.top || a.left - b.left)
    .map(({ page, kind, color, text, comment }) => ({ page, kind, color, text, comment }));
}

function colorOf(annotation: object): string {
  const color = "color" in annotation ? annotation.color : null;
  return typeof color === "string" && /^#[0-9a-f]{6}$/i.test(color) ? color.toLowerCase() : "#000000";
}

/** A mark stores where it is, not what it covers, so the words are found from their places. */
async function textUnder(doc: OpenDocument, pageRef: PageRef, quads: Quad[]): Promise<string> {
  const page = doc.page(pageRef);
  const layout = await page.text.layout();
  const boxes = quads.map(boxOf);

  const ranges: { start: number; end: number }[] = [];
  let gapHasText = false;
  for (let i = 0; i < layout.charCount; i++) {
    const quad = layout.charQuad(i);
    if (!quad) continue; // a line break: part of the range it's in the middle of
    const { x, y, width, height } = boxOf(quad);
    const middle = { x: x + width / 2, y: y + height / 2 };
    const covered = boxes.some(
      (box) =>
        middle.x >= box.x && middle.x <= box.x + box.width && middle.y >= box.y && middle.y <= box.y + box.height,
    );
    if (!covered) {
      gapHasText = true;
      continue;
    }
    const last = ranges.at(-1);
    if (last && !gapHasText) last.end = i;
    else ranges.push({ start: i, end: i });
    gapHasText = false;
  }

  const parts: string[] = [];
  for (const { start, end } of ranges) parts.push(await page.text.slice({ start, count: end - start + 1 }));
  return oneLine(parts.join(" "));
}

function boxOf(quad: Quad) {
  const xs = [quad.upperLeft.x, quad.upperRight.x, quad.lowerLeft.x, quad.lowerRight.x];
  const ys = [quad.upperLeft.y, quad.upperRight.y, quad.lowerLeft.y, quad.lowerRight.y];
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}
