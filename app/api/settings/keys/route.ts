import { z } from "zod";
import { api } from "@/lib/guard.ts";
import { readJson } from "@/lib/http.ts";
import { keyStatus, saveKey } from "@/lib/settings.ts";

const Key = z.object({ provider: z.enum(["anthropic", "openai", "google", "groq"]), key: z.string().nullable() });

/** Saves an API key, or removes it with `null`. The key itself is never sent back. */
export const PUT = api(async (request) => {
  const { provider, key } = await readJson(request, Key);
  saveKey(provider, key);
  return Response.json({ keys: keyStatus() });
});
