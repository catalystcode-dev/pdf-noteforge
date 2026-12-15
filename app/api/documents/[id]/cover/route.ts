import { readFile } from "node:fs/promises";
import { coverFile } from "@/lib/documents.ts";
import { notFound } from "@/lib/errors.ts";
import { api, type IdContext } from "@/lib/guard.ts";

export const GET = api<IdContext>(async (_request, { params }) => {
  const image = await readFile(coverFile((await params).id)).catch(() => {
    throw notFound("The cover");
  });
  return new Response(new Uint8Array(image), {
    headers: { "content-type": "image/png", "cache-control": "private, max-age=31536000, immutable" },
  });
});
