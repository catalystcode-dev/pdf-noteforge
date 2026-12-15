/**
 * The AI models the app offers. Only facts here, no keys, so the browser may read it too.
 *
 * Prices are US dollars for a million tokens, from each company's price page: Groq's on
 * 16 December 2026, the others' on 14 December 2026. They're only used to show an estimate: the
 * bill on the company's own site is what counts.
 */
export const PRICES_CHECKED = "14 to 16 December 2026";

export type ProviderId = "anthropic" | "openai" | "google" | "groq";

export type Provider = {
  id: ProviderId;
  /** The company, as people know it. */
  name: string;
  assistant: string;
  keyPage: string;
  billingPage: string;
  /** What an API key of theirs looks like, to catch a wrong paste. */
  keyPattern: RegExp;
  keyExample: string;
  /** The largest PDF a question can carry; `null` when it can't read a PDF file, only its text. */
  pdf: { megabytes: number; pages: number | null } | null;
  /**
   * Set where a free plan takes little text a minute: the most a question may carry, in characters.
   * Every question then gets its own few pages again, and can't look up more.
   */
  room?: number;
  privacy: string;
};

export const PROVIDERS: Record<ProviderId, Provider> = {
  anthropic: {
    id: "anthropic",
    name: "Anthropic",
    assistant: "Claude",
    keyPage: "https://platform.claude.com/settings/keys",
    billingPage: "https://platform.claude.com/settings/billing",
    keyPattern: /^sk-ant-/,
    keyExample: "sk-ant-…",
    pdf: { megabytes: 128, pages: 600 },
    privacy: "API content is not used for training by default.",
  },
  openai: {
    id: "openai",
    name: "OpenAI",
    assistant: "ChatGPT",
    keyPage: "https://platform.openai.com/api-keys",
    billingPage: "https://platform.openai.com/settings/organization/billing",
    keyPattern: /^sk-(?!ant-)/,
    keyExample: "sk-…",
    pdf: { megabytes: 50, pages: null },
    privacy: "API content is not used for training by default.",
  },
  google: {
    id: "google",
    name: "Google",
    assistant: "Gemini",
    keyPage: "https://aistudio.google.com/apikey",
    billingPage: "https://aistudio.google.com/usage",
    keyPattern: /^(AIza|AQ\.)/,
    keyExample: "AIza…",
    pdf: { megabytes: 50, pages: 1000 },
    privacy:
      "On the free tier, Google may use what you send to improve its products, and people may read it. Don't send private PDFs there. Paid use is not used for that.",
  },
  groq: {
    id: "groq",
    name: "Groq",
    assistant: "Groq",
    keyPage: "https://console.groq.com/keys",
    billingPage: "https://console.groq.com/settings/billing",
    keyPattern: /^gsk_/,
    keyExample: "gsk_…",
    pdf: null,
    // The free plan takes 8,000 tokens a minute, and the answer counts too.
    room: 14_000,
    privacy:
      "Free plan: about 100 questions a day with each model, and only a few pages of the PDF go with each one. Groq does not keep what you send, except for up to 30 days when it looks into a failure or abuse.",
  },
};

export const PROVIDER_IDS = Object.keys(PROVIDERS) as ProviderId[];

type Price = { input: number; cached: number; output: number };

export type Model = {
  provider: ProviderId;
  id: string;
  name: string;
  about: string;
  price: Price;
  /** Other prices for long questions: from `tokens` up. */
  longPrice?: Price & { tokens: number };
  /** A price change the company has announced. */
  nextPrice?: Price & { from: string };
  freeTier?: boolean;
  /** When its safety check stops a question, Anthropic can have another Claude model answer it. */
  standIn?: boolean;
};

export const MODELS: Model[] = [
  {
    provider: "anthropic",
    id: "claude-opus-5-5",
    name: "Claude Opus 5.5",
    about: "Anthropic's strongest",
    price: { input: 4, cached: 0.2, output: 20 },
    standIn: true,
  },
  {
    provider: "anthropic",
    id: "claude-sonnet-5-5",
    name: "Claude Sonnet 5.5",
    about: "Good quality at half the price",
    price: { input: 2, cached: 0.1, output: 10 },
    standIn: true,
  },
  {
    provider: "anthropic",
    id: "claude-haiku-5-5",
    name: "Claude Haiku 5.5",
    about: "Very cheap, for quick questions",
    price: { input: 0.1, cached: 0.01, output: 0.5 },
    longPrice: { tokens: 100_000, input: 0.5, cached: 0.05, output: 2.5 },
  },
  {
    provider: "openai",
    id: "gpt-6.3-astra",
    name: "GPT-6.3 Astra",
    about: "OpenAI's strongest, and the most expensive here",
    price: { input: 8, cached: 0.4, output: 40 },
  },
  {
    provider: "openai",
    id: "gpt-6.2-sol",
    name: "GPT-6.2 Sol",
    about: "Good all-rounder",
    price: { input: 2, cached: 0.1, output: 10 },
  },
  {
    provider: "openai",
    id: "gpt-6.1-terra",
    name: "GPT-6.1 Terra",
    about: "Cheaper",
    price: { input: 1, cached: 0.05, output: 5 },
  },
  {
    provider: "openai",
    id: "gpt-6-luna",
    name: "GPT-6 Luna",
    about: "Very cheap, for quick questions",
    price: { input: 0.1, cached: 0.01, output: 0.5 },
  },
  {
    provider: "google",
    id: "gemini-4-carbon",
    name: "Gemini 4 Carbon",
    about: "Google's strongest",
    price: { input: 4, cached: 0.2, output: 20 },
  },
  {
    provider: "google",
    id: "gemini-4-hydrogen",
    name: "Gemini 4 Hydrogen",
    about: "Good all-rounder, has a free tier",
    price: { input: 1.5, cached: 0.075, output: 7.5 },
    freeTier: true,
  },
  {
    provider: "google",
    id: "gemini-3.8-flash",
    name: "Gemini 3.8 Flash",
    about: "Fast, has a free tier",
    price: { input: 0.75, cached: 0.075, output: 3.75 },
    nextPrice: { from: "2027-01-01", input: 1.5, cached: 0.15, output: 7.5 },
    freeTier: true,
  },
  {
    provider: "google",
    id: "gemini-3.5-flash-lite",
    name: "Gemini 3.5 Flash-Lite",
    about: "Cheap, has a free tier",
    price: { input: 0.3, cached: 0.03, output: 2.5 },
    freeTier: true,
  },
  {
    provider: "groq",
    id: "openai/gpt-oss-120b",
    name: "GPT-OSS 120B",
    about: "OpenAI's open model, run by Groq: very fast, has a free plan",
    price: { input: 0.33, cached: 0.17, output: 0.71 },
    freeTier: true,
  },
  {
    provider: "groq",
    id: "openai/gpt-oss-20b",
    name: "GPT-OSS 20B",
    about: "Smaller and faster still, has a free plan",
    price: { input: 0.17, cached: 0.09, output: 0.36 },
    freeTier: true,
  },
  {
    provider: "groq",
    id: "qwen/qwen3.8-27b",
    name: "Qwen 3.8 27B",
    about: "Alibaba's open model, a preview at Groq, has a free plan",
    price: { input: 0.8, cached: 0.8, output: 4 },
    freeTier: true,
  },
];

/** Which model to start with, by whose key is there. */
export const FIRST_MODEL: Record<ProviderId, string> = {
  anthropic: "anthropic:claude-opus-5-5",
  openai: "openai:gpt-6.2-sol",
  google: "google:gemini-4-hydrogen",
  groq: "groq:openai/gpt-oss-120b",
};

/** A model as `provider:id`, which is how it's saved and sent. */
export const keyOf = (model: { provider: ProviderId; id: string }) => `${model.provider}:${model.id}`;

export type ChosenModel = { provider: ProviderId; id: string; name: string; known: Model | null };

/** A Claude model that isn't in the list, as people know it: “Claude Opus 4.8” for `claude-opus-4-8`. */
function claudeName(id: string): string | null {
  const [, family, major, minor] = /^claude-([a-z]+)-(\d{1,2})(?:-(\d{1,2}))?(?:-\d{8})?$/.exec(id) ?? [];
  return family ? `Claude ${family[0]!.toUpperCase()}${family.slice(1)} ${minor ? `${major}.${minor}` : major}` : null;
}

export function parseModel(key: string): ChosenModel | null {
  const split = key.indexOf(":");
  const provider = key.slice(0, split) as ProviderId;
  const id = key.slice(split + 1);
  if (!PROVIDER_IDS.includes(provider) || !/^[\w.:/-]{2,100}$/.test(id)) return null;
  const known = MODELS.find((model) => model.provider === provider && model.id === id) ?? null;
  return { provider, id, name: known?.name ?? claudeName(id) ?? id, known };
}

export type Tokens = { input: number; cached: number; cacheWrite: number; output: number };

/** The price of a model on a day. */
export function priceOf(model: Model, now = new Date()): Price {
  return model.nextPrice && now >= new Date(model.nextPrice.from) ? model.nextPrice : model.price;
}

/** What a question cost, in dollars; `null` for a model without a known price. */
export function costOf(chosen: ChosenModel, tokens: Tokens, now = new Date()): number | null {
  if (!chosen.known) return null;
  const { longPrice } = chosen.known;
  const rate = longPrice && tokens.input > longPrice.tokens ? longPrice : priceOf(chosen.known, now);
  const fresh = Math.max(0, tokens.input - tokens.cached - tokens.cacheWrite);
  // Claude charges a quarter more for text it stores for the next question.
  const write = chosen.provider === "anthropic" ? rate.input * 1.25 : rate.input;
  return (
    (fresh * rate.input + tokens.cacheWrite * write + tokens.cached * rate.cached + tokens.output * rate.output) /
    1_000_000
  );
}
