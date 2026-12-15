import { z } from "zod";
import { deleteDocument, getDocument, rememberView, renameDocument } from "@/lib/documents.ts";
import { api, type IdContext } from "@/lib/guard.ts";
import { readJson } from "@/lib/http.ts";
import { LastViewSchema } from "@/lib/last-view.ts";

const Change = z.object({ title: z.string().optional(), lastView: LastViewSchema.optional() });

export const GET = api<IdContext>(async (_request, { params }) =>
  Response.json({ document: getDocument((await params).id) }),
);

export const PATCH = api<IdContext>(async (request, { params }) => {
  const { id } = await params;
  const change = await readJson(request, Change);
  if (change.title !== undefined) renameDocument(id, change.title);
  if (change.lastView !== undefined) rememberView(id, change.lastView);
  return Response.json({ document: getDocument(id) });
});

export const DELETE = api<IdContext>(async (_request, { params }) => {
  await deleteDocument((await params).id);
  return new Response(null, { status: 204 });
});
