import assert from "node:assert/strict";
import { test } from "node:test";
import { readPictures } from "../lib/pictures.ts";

/** Draws the picture, which is 1 × 1 in itself, at a place and size in points. */
const draw = (x: number, y: number, width: number, height: number) => `q ${width} 0 0 ${height} ${x} ${y} cm /Picture Do Q`;

/** A PDF of pages with 400 × 800 points. `/Group Do` draws a group with a picture in it. */
function pdf(...pages: { content: string; more?: string }[]): Uint8Array {
  const things = "/Resources << /XObject << /Picture 3 0 R /Group 4 0 R >> >>";
  const stream = (about: string, content: string) => `<< ${about} /Length ${content.length} >>\nstream\n${content}\nendstream`;
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, index) => `${5 + index * 2} 0 R`).join(" ")}] >>`,
    stream("/Type /XObject /Subtype /Image /Width 1 /Height 1 /ColorSpace /DeviceGray /BitsPerComponent 8", "x"),
    stream(`/Type /XObject /Subtype /Form /BBox [0 0 400 400] /Matrix [0.5 0 0 0.5 100 200] ${things}`, draw(0, 0, 200, 200)),
    ...pages.flatMap(({ content, more = "" }, index) => [
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 400 800] ${more} ${things} /Contents ${6 + index * 2} 0 R >>`,
      stream("", content),
    ]),
  ];
  return new TextEncoder().encode(`%PDF-1.4\n${objects.map((object, index) => `${index + 1} 0 obj\n${object}\nendobj\n`).join("")}trailer << /Root 1 0 R >>\n%%EOF`);
}

test("pictures are found at the place where they show", async () => {
  const found = await readPictures(
    pdf(
      { content: draw(40, 600, 200, 100) },
      { content: "0 0 400 800 re f" },
      { content: `q 40 600 80 40 re W n ${draw(40, 600, 200, 100)} Q` },
      { content: "q 1 0 0 1 100 -100 cm /Group Do Q" },
      { content: draw(200, 400, 100, 100), more: "/CropBox [200 200 400 600] /Rotate 90" },
    ),
  );
  assert.deepEqual(found, [
    [{ left: 0.1, top: 0.25, right: 0.6, bottom: 0.5 }],
    [],
    // Only what shows in the frame around it.
    [{ left: 0.1, top: 0.4, right: 0.3, bottom: 0.5 }],
    // The group goes to (100, 200) at half its size, and then (100, -100) further.
    [{ left: 0.5, top: 1.5, right: 0.75, bottom: 1.75 }],
    // Measured on the part that shows, before it's turned.
    [{ left: 0, top: 0.5, right: 0.5, bottom: 1 }],
  ]);
});

test("a picture in pieces counts as one, and tiny ones don't count", async () => {
  const pieces = [draw(40, 600, 100, 50), draw(140, 600, 100, 50), draw(40, 650, 100, 50), draw(140, 650, 100, 50)].join("\n");
  const [whole, tiny] = await readPictures(pdf({ content: pieces }, { content: draw(40, 600, 10, 10) }));
  assert.deepEqual(whole, [{ left: 0.1, top: 0.25, right: 0.6, bottom: 0.5 }]);
  assert.deepEqual(tiny, []);
});

test("a file that can't be read has no pictures", async () => {
  assert.deepEqual(await readPictures(new TextEncoder().encode("not a PDF")), []);
});
