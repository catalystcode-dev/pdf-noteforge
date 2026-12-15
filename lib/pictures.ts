import { setImmediate } from "node:timers/promises";
import { createPdfRuntime, type Ptr } from "@embedpdf/engine-runtime";

/*
 * Where the pictures are on the pages of a PDF. The dark theme turns white paper dark, and a photo
 * would look like a negative, so the reader has to know its place.
 *
 * The engine in `pdf.ts` can't tell. This asks PDFium, the program inside that engine, directly. It
 * runs as WebAssembly here too.
 */

/** A place on a page, measured in page widths from its top left corner. So `right` is 1 at most, and `bottom` can be more. */
export type Box = { left: number; top: number; right: number; bottom: number };

/** A place in points. In a PDF, up is more. */
type Rect = { left: number; bottom: number; right: number; top: number };
type Matrix = number[];

/** PDFium's numbers for a picture, and for a group of things that is placed as one. */
const IMAGE = 3;
const GROUP = 5;

/** The pictures on every page, in order. Not the tiny ones, such as icons in the text. */
export async function readPictures(bytes: Uint8Array): Promise<Box[][]> {
  const runtime = await createPdfRuntime({ prefer: "wasm" });
  const { fn, mem } = runtime;
  fn.FPDF_InitLibrary();

  // PDFium writes its answers here: up to six numbers.
  const answer = mem.alloc(6 * 4);
  const slot = (index: number) => (answer + BigInt(index * 4)) as Ptr;
  const answers = (count: number) => Array.from({ length: count }, (_, index) => Number(mem.peek(answer, "f32", index * 4)));

  /** What a thing is cut down to, such as a frame around a bigger photo. */
  function frameOf(object: Ptr, frame: Rect, toPage: Matrix): Rect {
    const clip = fn.FPDFPageObj_GetClipPath(object);
    for (let path = 0; path < fn.FPDFClipPath_CountPaths(clip); path++) {
      const points: number[][] = [];
      for (let index = 0; index < fn.FPDFClipPath_CountPathSegments(clip, path); index++) {
        if (fn.FPDFPathSegment_GetPoint(fn.FPDFClipPath_GetPathSegment(clip, path, index), slot(0), slot(1))) points.push(answers(2));
      }
      frame = overlap(frame, around(points, toPage));
    }
    return frame;
  }

  function* picturesIn(count: number, get: (index: number) => Ptr, frame: Rect, toPage: Matrix): Generator<Rect> {
    for (let index = 0; index < count; index++) {
      const object = get(index);
      const type = fn.FPDFPageObj_GetType(object);
      if (type === IMAGE && fn.FPDFPageObj_GetBounds(object, slot(0), slot(1), slot(2), slot(3))) {
        const [left, bottom, right, top] = answers(4) as [number, number, number, number];
        yield overlap(around([[left, bottom], [left, top], [right, bottom], [right, top]], toPage), frameOf(object, frame, toPage));
      } else if (type === GROUP && fn.FPDFPageObj_GetMatrix(object, answer)) {
        const inner = multiply(answers(6), toPage);
        yield* picturesIn(fn.FPDFFormObj_CountObjects(object), (each) => fn.FPDFFormObj_GetObject(object, each), frameOf(object, frame, toPage), inner);
      }
    }
  }

  try {
    const file = mem.alloc(bytes.byteLength);
    mem.writeBytes(file, bytes);
    const doc = fn.FPDF_LoadMemDocument64(file, bytes.byteLength, "");
    const pages: Box[][] = [];
    for (let index = 0; doc && index < fn.FPDF_GetPageCount(doc); index++) {
      const page = fn.FPDF_LoadPage(doc, index);
      if (page && fn.FPDF_GetPageBoundingBox(page, answer)) {
        const [left, top, right, bottom] = answers(4) as [number, number, number, number];
        const paper = { left, bottom, right, top };
        pages.push(boxesOn(paper, [...picturesIn(fn.FPDFPage_CountObjects(page), (each) => fn.FPDFPage_GetObject(page, each), paper, [1, 0, 0, 1, 0, 0])]));
        fn.FPDF_ClosePage(page);
      } else pages.push([]);
      // A big PDF takes a while. The rest of the app gets its turn in between.
      if (index % 20 === 19) await setImmediate();
    }
    return pages;
  } finally {
    await runtime.destroy();
  }
}

/** One matrix after the other, as PDF writes them: x' = ax + cy + e, y' = bx + dy + f. */
const multiply = ([a, b, c, d, e, f]: Matrix, [A, B, C, D, E, F]: Matrix): Matrix =>
  [a! * A! + b! * C!, a! * B! + b! * D!, c! * A! + d! * C!, c! * B! + d! * D!, e! * A! + f! * C! + E!, e! * B! + f! * D! + F!];

/** The smallest upright rectangle around some points. */
function around(points: number[][], [a, b, c, d, e, f]: Matrix): Rect {
  const xs = points.map(([x, y]) => a! * x! + c! * y! + e!);
  const ys = points.map(([x, y]) => b! * x! + d! * y! + f!);
  return { left: Math.min(...xs), bottom: Math.min(...ys), right: Math.max(...xs), top: Math.max(...ys) };
}

const overlap = (one: Rect, other: Rect): Rect => ({
  left: Math.max(one.left, other.left),
  bottom: Math.max(one.bottom, other.bottom),
  right: Math.min(one.right, other.right),
  top: Math.min(one.top, other.top),
});

function boxesOn(paper: Rect, pictures: Rect[]): Box[] {
  const widths = (points: number) => Math.round((points / (paper.right - paper.left)) * 1e5) / 1e5;
  return joined(pictures)
    .map(({ left, right, top, bottom }) => ({
      left: widths(left - paper.left),
      top: widths(paper.top - top),
      right: widths(right - paper.left),
      bottom: widths(paper.top - bottom),
    }))
    .filter(({ left, right, top, bottom }) => right - left > 0.03 && bottom - top > 0.03);
}

/** Some programs cut a picture into strips or tiles. This puts them together again. */
function joined(pictures: Rect[]): Rect[] {
  const near = (one: number, other: number) => Math.abs(one - other) < 1;
  const whole = pictures.filter(({ left, right, top, bottom }) => right > left && top > bottom).map((picture) => ({ ...picture }));

  const join = (from: "left" | "bottom", to: "right" | "top", start: "left" | "bottom", end: "right" | "top") => {
    whole.sort((one, other) => Math.round(one[from] - other[from]) || Math.round(one[to] - other[to]) || one[start] - other[start]);
    for (let index = whole.length - 1; index > 0; index--) {
      const [one, next] = [whole[index - 1]!, whole[index]!];
      if (near(one[from], next[from]) && near(one[to], next[to]) && near(one[end], next[start])) {
        one[end] = next[end];
        whole.splice(index, 1);
      }
    }
  };
  join("left", "right", "bottom", "top");
  join("bottom", "top", "left", "right");
  return whole;
}
