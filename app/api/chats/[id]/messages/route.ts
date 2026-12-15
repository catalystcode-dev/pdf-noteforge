import { consumeStream, createUIMessageStreamResponse } from "ai";
import { z } from "zod";
import { answerQuestion } from "@/lib/ai/chat.ts";
import { api, type IdContext } from "@/lib/guard.ts";
import { readJson } from "@/lib/http.ts";
import { checkId } from "@/lib/ids.ts";

const Question = z.object({
  documentId: z.string(),
  model: z.string(),
  scope: z.enum(["auto", "pages", "text", "file"]),
  withNotes: z.boolean(),
  currentPage: z.number().int(),
  /** Answer the last question once more, instead of a new one. */
  again: z.boolean(),
  text: z.string().max(20_000),
  quote: z.object({ text: z.string().max(40_000), pages: z.array(z.number().int()).max(100) }).optional(),
});

/** Asks the AI. The answer streams back and is stored when it ends, also when it was stopped. */
export const POST = api<IdContext>(async (request, { params }) => {
  const chatId = checkId((await params).id);
  const stream = await answerQuestion(chatId, await readJson(request, Question), request.signal);
  // Reads the stream to its end even when the page stops listening, so the answer is always stored.
  return createUIMessageStreamResponse({ stream, consumeSseStream: consumeStream });
});
