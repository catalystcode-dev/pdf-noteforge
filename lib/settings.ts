import { chmodSync, existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { FIRST_MODEL, parseModel, PROVIDER_IDS, PROVIDERS, type ProviderId } from "./ai/models.ts";
import { one, run } from "./db.ts";
import { UserError } from "./errors.ts";
import { dataPath } from "./paths.ts";

export type Settings = {
  /** The model for chat, as `provider:id`. */
  chatModel: string;
  /** More models to offer, for ones newer than this app. */
  moreModels: string[];
  /** The language "Translate" uses; empty until it's chosen. */
  translateTo: string;
};

/** What was saved. Settings that an older version had may still be in there, and are left alone. */
const saved = (): Partial<Settings> =>
  JSON.parse(one<{ value: string }>("SELECT value FROM settings WHERE key = 'settings'")?.value ?? "{}");

export function getSettings(): Settings {
  const { chatModel, moreModels, translateTo } = saved();
  return {
    chatModel: chatModel ?? FIRST_MODEL[PROVIDER_IDS.find((id) => apiKey(id)) ?? "anthropic"],
    moreModels: moreModels ?? [],
    translateTo: translateTo ?? "",
  };
}

export function changeSettings(change: Partial<Settings>): Settings {
  const clean: Partial<Settings> = {};
  if (change.chatModel !== undefined) {
    if (!parseModel(change.chatModel)) throw new UserError("That model name is not valid.");
    clean.chatModel = change.chatModel;
  }
  if (change.moreModels) {
    const models = [...new Set(change.moreModels.map((model) => model.trim()))].slice(0, 20);
    if (!models.every(parseModel)) throw new UserError("That model name is not valid.");
    clean.moreModels = models;
  }
  if (change.translateTo !== undefined) clean.translateTo = change.translateTo.trim().slice(0, 60);

  run(
    "INSERT INTO settings (key, value) VALUES ('settings', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value",
    JSON.stringify({ ...saved(), ...clean }),
  );
  return getSettings();
}

/*
 * API keys. They live in one file that only this account on the computer can read, or in the
 * environment, and never go to the browser: a page only learns whether a key is there and how it ends.
 */
const ENVIRONMENT: Record<ProviderId, string[]> = {
  anthropic: ["ANTHROPIC_API_KEY"],
  openai: ["OPENAI_API_KEY"],
  google: ["GOOGLE_GENERATIVE_AI_API_KEY", "GEMINI_API_KEY"],
  groq: ["GROQ_API_KEY"],
};

const keyFile = () => dataPath("keys.json");

function savedKeys(): Partial<Record<ProviderId, string>> {
  return existsSync(keyFile()) ? JSON.parse(readFileSync(keyFile(), "utf8")) : {};
}

const environmentKey = (provider: ProviderId) =>
  ENVIRONMENT[provider].map((name) => process.env[name]?.trim()).find(Boolean) ?? null;

export const apiKey = (provider: ProviderId): string | null => savedKeys()[provider] ?? environmentKey(provider);

export type KeyStatus = { provider: ProviderId; from: "settings" | "environment" | null; ending: string | null };

export function keyStatus(): KeyStatus[] {
  const saved = savedKeys();
  return PROVIDER_IDS.map((provider) => {
    const key = saved[provider] ?? environmentKey(provider);
    return {
      provider,
      from: saved[provider] ? "settings" : key ? "environment" : null,
      ending: key ? key.slice(-4) : null,
    };
  });
}

/** The companies there is an API key for. */
export const readyProviders = (): ProviderId[] =>
  keyStatus()
    .filter((key) => key.from)
    .map((key) => key.provider);

export function saveKey(provider: ProviderId, key: string | null): void {
  const keys = savedKeys();
  if (key === null) {
    delete keys[provider];
  } else {
    const clean = key.trim();
    if (!/^[\x21-\x7e]{20,400}$/.test(clean)) throw new UserError("That does not look like an API key.");
    const other = PROVIDER_IDS.find((id) => id !== provider && PROVIDERS[id].keyPattern.test(clean));
    if (other && !PROVIDERS[provider].keyPattern.test(clean)) {
      throw new UserError(`That looks like a key from ${PROVIDERS[other].name}. Paste it in the ${PROVIDERS[other].assistant} box.`);
    }
    keys[provider] = clean;
  }
  // Written beside the old file and swapped in, so a crash can't leave half a file.
  const temporary = `${keyFile()}.new`;
  writeFileSync(temporary, JSON.stringify(keys), { mode: 0o600 });
  chmodSync(temporary, 0o600);
  renameSync(temporary, keyFile());
}
