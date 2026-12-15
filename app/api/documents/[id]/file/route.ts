import { getDocument, pdfFile, saveAnnotated } from "@/lib/documents.ts";
import { UserError } from "@/lib/errors.ts";
import { api, type IdContext } from "@/lib/guard.ts";

/** The PDF: with the saved highlights, or as it was uploaded with `?version=original`. */
export const GET = api<IdContext>(async (request, { params }) => {
  const { id } = await params;
  const query = new URL(request.url).searchParams;
  const file = await pdfFile(id, query.get("version") === "original" ? "original" : "current");
  const headers: Record<string, string> = {
    "content-type": "application/pdf",
    "content-length": String(file.size),
    "cache-control": "no-store",
  };
  if (query.has("download")) {
    const name = encodeURIComponent(getDocument(id).fileName.replace(/\.pdf$/i, "") + " - highlighted.pdf");
    headers["content-disposition"] = `attachment; filename*=UTF-8''${name}`;
  }
  return new Response(file.stream(), { headers });
});

/** Saves the PDF with its highlights. */
export const PUT = api<IdContext>(async (request, { params }) => {
  const { id } = await params;
  const revision = Number(request.headers.get("x-revision"));
  if (!request.body || !Number.isInteger(revision)) throw new UserError("There was nothing to save.");
  return Response.json(await saveAnnotated(id, revision, request.body));
});
