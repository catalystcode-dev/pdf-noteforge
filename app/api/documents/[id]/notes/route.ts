import { z } from "zod";
import { getNotes, saveNotes } from "@/lib/documents.ts";
import { api, type IdContext } from "@/lib/guard.ts";
import { readJson } from "@/lib/http.ts";

const Save = z.object({ text: z.string(), revision: z.number().int() });

export const GET = api<IdContext>(async (_request, { params }) => Response.json(getNotes((await params).id)));

export const PUT = api<IdContext>(async (request, { params }) => {
  const { text, revision } = await readJson(request, Save);
  return Response.json({ revision: saveNotes((await params).id, text, revision) });
});
