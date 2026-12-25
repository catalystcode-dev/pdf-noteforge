import { z } from "zod";
import { listExplanations, saveExplanation } from "@/lib/documents.ts";
import { MAX_EXPLANATION_CHARS } from "@/lib/explanations.ts";
import { api, type IdContext } from "@/lib/guard.ts";
import { readJson } from "@/lib/http.ts";

const Save = z.object({
  words: z.string().trim().min(1).max(MAX_EXPLANATION_CHARS),
  text: z.string().max(MAX_EXPLANATION_CHARS),
});

/** Answers with all of them, so the page also shows one that was added in another tab. */
export const PUT = api<IdContext>(async (request, { params }) => {
  const { id } = await params;
  saveExplanation(id, await readJson(request, Save));
  return Response.json(listExplanations(id));
});
