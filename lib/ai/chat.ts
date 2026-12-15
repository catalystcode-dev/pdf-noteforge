import { streamText, toUIMessageStream, type InferUIMessageChunk, type ToolSet } from "ai";
import { answerText, type StudioMessage } from "../chat-types.ts";
import { addAnswer, addQuestion, forgetLastAnswer, listMessages, type Ending, type Quote } from "../chats.ts";
import { getDocument, getNotes } from "../documents.ts";
import { UserError } from "../errors.ts";
import { newId } from "../ids.ts";
import { CHAT_INSTRUCTIONS, checkFile, conversation, FEW_PAGES_INSTRUCTIONS, lookupLimits, lookupTools, planAttached, resolveScope, type Scope } from "./context.ts";
import { explainAiError } from "./errors.ts";
import { keyOf, PROVIDERS } from "./models.ts";
import { modelThatTookOver, readyModel } from "./provider.ts";
import { recordUsage } from "./usage.ts";

/** With little room, an answer may be this long. Its tokens count towards the same limit as the pages. */
const ANSWER_TOKENS_WITH_ROOM = 1500;

/** What the reader asks in a chat, and what the AI may look at to answer it. */
export type Question = {
  documentId: string;
  model: string;
  scope: Scope;
  withNotes: boolean;
  currentPage: number;
  /** Answer the last question once more, instead of a new one. */
  again: boolean;
  text: string;
  quote?: Quote;
};

/**
 * Asks the AI in a chat and gives back the answer as it comes. The question is stored at once. The
 * answer is stored when the stream ends, also when it was stopped, so read the stream to its end.
 */
export async function answerQuestion(chatId: string, question: Question, signal: AbortSignal): Promise<ReadableStream<InferUIMessageChunk<StudioMessage>>> {
  const { chosen, model, options } = readyModel(question.model);
  // Set where only a few pages can go with a question: see `Provider.room`.
  const { room } = PROVIDERS[chosen.provider];
  const document = getDocument(question.documentId);
  if (resolveScope(question.scope, document) === "file") checkFile(document, chosen.provider);

  if (question.again) {
    forgetLastAnswer(chatId);
  } else {
    const { text, quote } = question;
    if (!text.trim() && !quote) throw new UserError("Write a question first.");
    const attached = planAttached({
      document,
      provider: chosen.provider,
      scope: question.scope,
      question: text,
      quote,
      currentPage: question.currentPage,
      notes: question.withNotes ? getNotes(document.id).text : null,
      earlier: listMessages(chatId).map((message) => message.meta.attached ?? {}),
    });
    addQuestion(chatId, document.id, text.trim(), { quote, attached });
  }

  const messages = listMessages(chatId);
  // With little room, only the newest question carries something.
  const attached = (room ? messages.slice(-1) : messages).map((message) => message.meta.attached ?? {});
  const seesEverything = attached.some((each) => each.all || each.file);
  const readPages = new Set(attached.flatMap((each) => each.pages ?? []));
  const answerId = newId();

  const result = streamText({
    model,
    instructions: room ? FEW_PAGES_INSTRUCTIONS : CHAT_INSTRUCTIONS,
    messages: await conversation(document, messages, room),
    // Every lookup is one more request, and with little room each of them counts.
    ...(seesEverything || room
      ? {}
      : { tools: lookupTools(document, (pages) => pages.forEach((page) => readPages.add(page))), ...lookupLimits }),
    ...(room ? { reasoning: "low" as const, maxOutputTokens: ANSWER_TOKENS_WITH_ROOM } : { reasoning: "medium" as const }),
    providerOptions: options,
    abortSignal: signal,
    onError: () => {}, // Reported below, to the person who asked.
  });

  let problem = false;
  let answering = chosen;
  const whoAnswered = () => ({ model: keyOf(answering), insteadOf: answering === chosen ? undefined : keyOf(chosen) });
  return toUIMessageStream<ToolSet, StudioMessage>({
    stream: result.stream,
    generateMessageId: () => answerId,
    sendReasoning: false,
    messageMetadata: ({ part }) => {
      answering = modelThatTookOver(part, chosen) ?? answering;
      if (part.type === "start") return whoAnswered();
      if (part.type !== "finish") return undefined;
      const { cost } = recordUsage(answering, "chat", part.totalUsage);
      const ending: Ending | undefined =
        part.finishReason === "length" ? "cut" : part.finishReason === "content-filter" ? "refused" : undefined;
      return { ...whoAnswered(), cost, ending, readPages: seesEverything ? undefined : [...readPages].sort((a, b) => a - b) };
    },
    onError: (error) => {
      problem = true;
      return explainAiError(error, chosen.provider);
    },
    onEnd: ({ responseMessage, isAborted }) => {
      const text = answerText(responseMessage.parts);
      if (!text) return;
      const { cost, ending, readPages: pages } = responseMessage.metadata ?? {};
      addAnswer(chatId, answerId, text, {
        ...whoAnswered(),
        cost,
        readPages: pages,
        ending: isAborted ? "stopped" : problem ? "failed" : ending,
      });
    },
  });
}
