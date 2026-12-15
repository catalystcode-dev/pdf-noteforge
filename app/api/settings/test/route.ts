import { z } from "zod";
import { tryModel } from "@/lib/ai/provider.ts";
import { api } from "@/lib/guard.ts";
import { readJson } from "@/lib/http.ts";

/** Asks a model for one word, to see whether its key works. */
export const POST = api(async (request) => {
  const { model } = await readJson(request, z.object({ model: z.string() }));
  return Response.json(await tryModel(model, request.signal));
});
