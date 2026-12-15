import { createAnthropic, type AnthropicLanguageModelOptions } from "@ai-sdk/anthropic";
import { createGoogle } from "@ai-sdk/google";
import { createGroq } from "@ai-sdk/groq";
import { createOpenAI, type OpenAILanguageModelResponsesOptions } from "@ai-sdk/openai";
import { generateText, type LanguageModel, type TextStreamPart, type ToolSet } from "ai";
import { UserError } from "../errors.ts";
import { apiKey } from "../settings.ts";
import { explainAiError } from "./errors.ts";
import { parseModel, PROVIDERS, type ChosenModel } from "./models.ts";
import { recordUsage } from "./usage.ts";

/** Only for tests: sends requests to a fake server on this computer instead of the real one. */
function testAddress(name: string): string | undefined {
  const url = process.env[name];
  return url && /^http:\/\/127\.0\.0\.1:\d+(\/|$)/.test(url) ? url : undefined;
}

export type ReadyModel = { chosen: ChosenModel; model: LanguageModel; options: ReturnType<typeof optionsFor> };

/** The model to ask, with its key, or a message that says what's missing. */
export function readyModel(key: string): ReadyModel {
  const chosen = parseModel(key);
  if (!chosen) throw new UserError("That model name is not valid. Choose another model.");
  const secret = apiKey(chosen.provider);
  if (!secret) {
    const { assistant } = PROVIDERS[chosen.provider];
    throw new UserError(`There is no ${assistant} API key yet. Add one in Settings, or choose another model.`, 409);
  }
  return { chosen, model: create(chosen, secret), options: optionsFor(chosen) };
}

function create({ provider, id }: ChosenModel, apiKey: string): LanguageModel {
  switch (provider) {
    case "anthropic":
      return createAnthropic({ apiKey, baseURL: testAddress("STUDIO_TEST_ANTHROPIC_URL") })(id);
    case "openai":
      return createOpenAI({ apiKey, baseURL: testAddress("STUDIO_TEST_OPENAI_URL") }).responses(id);
    case "google":
      return createGoogle({ apiKey, baseURL: testAddress("STUDIO_TEST_GOOGLE_URL") })(id);
    case "groq":
      return createGroq({ apiKey, baseURL: testAddress("STUDIO_TEST_GROQ_URL") })(id);
  }
}

/** Settings each company needs, on top of the ones every request has. */
const optionsFor = ({ known }: ChosenModel) => ({
  // Claude's safety check sometimes stops a harmless question. With this, Anthropic answers it
  // with another of its models instead of sending back nothing.
  anthropic: (known?.standIn ? { fallbacks: "default" } : {}) satisfies AnthropicLanguageModelOptions,
  openai: {
    // Nothing is kept on OpenAI's side to read back later, and no summary of its thinking is
    // asked for: some accounts aren't allowed one, and the whole request would fail.
    store: false,
    reasoningSummary: null,
  } satisfies OpenAILanguageModelResponsesOptions,
});

type KeyTest = { ok: true; cost: number | null } | { ok: false; problem: string };

/** Asks a model for one word, to see whether its key works. */
export async function tryModel(key: string, signal: AbortSignal): Promise<KeyTest> {
  const { chosen, model, options } = readyModel(key);
  try {
    const { usage } = await generateText({
      model,
      prompt: "Reply with the single word: ready",
      reasoning: "low",
      providerOptions: options,
      maxRetries: 0,
      abortSignal: AbortSignal.any([signal, AbortSignal.timeout(60_000)]),
    });
    return { ok: true, cost: recordUsage(chosen, "test", usage).cost };
  } catch (error) {
    return { ok: false, problem: explainAiError(error, chosen.provider) };
  }
}

/**
 * The Claude model that answered in place of the chosen one (see `fallbacks`): either from the
 * start, or it took over in the middle and went on with the text.
 */
export function modelThatTookOver(part: TextStreamPart<ToolSet>, chosen: ChosenModel): ChosenModel | null {
  if (!chosen.known?.standIn) return null;
  let id: string | undefined;
  if (part.type === "finish-step") id = part.response.modelId;
  if (part.type === "custom" && part.kind === "anthropic.fallback") id = (part.providerMetadata?.anthropic?.to as { model?: string } | undefined)?.model;
  return id && !id.startsWith(chosen.id) ? parseModel(`anthropic:${id}`) : null;
}
