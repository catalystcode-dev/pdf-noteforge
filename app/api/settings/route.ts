import { z } from "zod";
import { api } from "@/lib/guard.ts";
import { readJson } from "@/lib/http.ts";
import { changeSettings, getSettings, keyStatus } from "@/lib/settings.ts";

const Change = z.object({
  chatModel: z.string().optional(),
  moreModels: z.array(z.string()).optional(),
  translateTo: z.string().optional(),
});

export const GET = api(() => Response.json({ settings: getSettings(), keys: keyStatus() }));

export const PATCH = api(async (request) =>
  Response.json({ settings: changeSettings(await readJson(request, Change)), keys: keyStatus() }),
);
