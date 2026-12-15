"use client";

import { ExternalLink } from "lucide-react";
import { useState, type FormEvent, type ReactNode } from "react";
import { LanguagePicker, type LanguageChoice } from "@/components/chat/LanguagePicker";
import { ModelPicker } from "@/components/chat/ModelPicker";
import { messageOf, request } from "@/components/client";
import { chooseTheme, useTheme } from "@/components/theme";
import { Button, Field, hintClass, inputClass, Notice } from "@/components/ui";
import { FIRST_MODEL, keyOf, MODELS, parseModel, PRICES_CHECKED, priceOf, PROVIDER_IDS, PROVIDERS, type ProviderId } from "@/lib/ai/models.ts";
import type { MonthlyUsage } from "@/lib/ai/usage.ts";
import type { KeyStatus, Settings } from "@/lib/settings.ts";
import { THEMES, type Theme } from "@/lib/theme.ts";
import styles from "./SettingsForm.module.css";

type Props = { settings: Settings; keys: KeyStatus[]; usage: MonthlyUsage[]; dataFolder: string };
type Saved = { settings: Settings; keys: KeyStatus[] };

export function SettingsForm({ settings: first, keys: firstKeys, usage, dataFolder }: Props) {
  const [settings, setSettings] = useState(first);
  const [keys, setKeys] = useState(firstKeys);
  const ready = keys.filter((key) => key.from).map((key) => key.provider);

  async function change(update: Partial<Settings>) {
    const saved = await request<Saved>("/api/settings", { method: "PATCH", json: update });
    setSettings(saved.settings);
  }

  /** The first key also decides the model to start with, so ask the app what it is now. */
  async function keysChanged(next: KeyStatus[]) {
    setKeys(next);
    const saved = await request<Saved>("/api/settings");
    setSettings(saved.settings);
  }

  return (
    <div className={styles.page}>
      <h1>Settings</h1>

      <Section title="AI keys" about="One is enough. Keys are saved only on this computer and are never shown again or sent to a web page.">
        <div className={styles.keys}>
          {keys.map((key) => (
            <KeyRow key={key.provider} status={key} onChange={keysChanged} />
          ))}
        </div>
      </Section>

      <Section title="Models" about="You can also change the model while you chat.">
        <Field label="For chat">
          <ModelPicker className={inputClass} label="Model for chat" value={settings.chatModel} ready={ready} more={settings.moreModels} onChange={(chatModel) => void change({ chatModel })} />
        </Field>
        <MoreModels models={settings.moreModels} onChange={(moreModels) => change({ moreModels })} />
        <Prices />
      </Section>

      <Section title="Translate" about="The language that “Translate” uses when you select text in a PDF. Until you choose one, it asks.">
        <TranslateLanguage saved={settings.translateTo} onSave={(translateTo) => change({ translateTo })} />
      </Section>

      <Section title="Light or dark" about="In the dark, the pages of a PDF are dark too, and photos keep their colours. This browser remembers it.">
        <ThemePicker />
      </Section>

      <Section title="This month" about="An estimate from the price lists. The bill on each company's own site is what counts.">
        <UsageTable usage={usage} />
      </Section>

      <Section title="Your data" about="PDFs, notes, chats and keys are all in one folder. To back up, or to move to another computer, copy it while the app is not running.">
        <code className={styles.folder}>{dataFolder}</code>
      </Section>
    </div>
  );
}

function Section({ title, about, children }: { title: string; about: string; children: ReactNode }) {
  return (
    <section className={styles.section}>
      <div>
        <h2>{title}</h2>
        <p className={hintClass}>{about}</p>
      </div>
      <div className={styles.content}>{children}</div>
    </section>
  );
}

const THEME_NAMES: Record<Theme, string> = { system: "Same as this computer", light: "Light", dark: "Dark" };

function ThemePicker() {
  return (
    <select className={inputClass} aria-label="Light or dark" value={useTheme()} onChange={(event) => chooseTheme(event.target.value as Theme)}>
      {THEMES.map((theme) => (
        <option key={theme} value={theme}>
          {THEME_NAMES[theme]}
        </option>
      ))}
    </select>
  );
}

type Result = { tone: "good" | "problem"; text: string };

function KeyRow({ status, onChange }: { status: KeyStatus; onChange: (keys: KeyStatus[]) => Promise<void> }) {
  const provider = PROVIDERS[status.provider];
  const [value, setValue] = useState("");
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState<"save" | "test" | "remove" | null>(null);
  const [result, setResult] = useState<Result | null>(null);

  async function run(kind: "save" | "test" | "remove", work: () => Promise<Result | null>) {
    setBusy(kind);
    setResult(null);
    try {
      setResult(await work());
    } catch (error) {
      setResult({ tone: "problem", text: messageOf(error) });
    } finally {
      setBusy(null);
    }
  }

  const put = async (key: string | null) =>
    onChange((await request<{ keys: KeyStatus[] }>("/api/settings/keys", { method: "PUT", json: { provider: status.provider, key } })).keys);

  function save(event: FormEvent) {
    event.preventDefault();
    void run("save", async () => {
      await put(value);
      setValue("");
      setEditing(false);
      return { tone: "good", text: "Saved. Test it to see if it works." };
    });
  }

  const test = () =>
    run("test", async () => {
      const answer = await request<{ ok: boolean; problem?: string }>("/api/settings/test", {
        method: "POST",
        json: { model: testModel(status.provider) },
      });
      return answer.ok ? { tone: "good", text: "It works." } : { tone: "problem", text: answer.problem ?? "It did not work." };
    });

  const showForm = !status.from || editing;
  return (
    <div className={styles.key}>
      <div className={styles.keyHead}>
        <h3>
          {provider.assistant} {provider.assistant !== provider.name && <span>by {provider.name}</span>}
        </h3>
        {status.from ? (
          <span className={styles.hasKey}>
            Key ends in {status.ending}
            {status.from === "environment" && " (from your terminal's environment)"}
          </span>
        ) : (
          <a href={provider.keyPage} target="_blank" rel="noreferrer">
            Get a key <ExternalLink size={13} aria-hidden />
          </a>
        )}
      </div>
      {showForm && (
        <form className={styles.keyForm} onSubmit={save}>
          <input
            type="password"
            className={inputClass}
            value={value}
            placeholder={provider.keyExample}
            aria-label={`${provider.assistant} API key`}
            autoComplete="off"
            spellCheck={false}
            onChange={(event) => setValue(event.target.value)}
          />
          <Button type="submit" look="primary" busy={busy === "save"} disabled={!value.trim()}>
            Save
          </Button>
          {editing && <Button onClick={() => setEditing(false)}>Cancel</Button>}
        </form>
      )}
      {status.from && !editing && (
        <div className={styles.keyActions}>
          <Button small busy={busy === "test"} onClick={() => void test()} title="Asks the cheapest model for one word">
            Test
          </Button>
          <Button small onClick={() => setEditing(true)}>
            Change
          </Button>
          {status.from === "settings" && (
            <Button
              small
              look="danger"
              busy={busy === "remove"}
              onClick={() =>
                void run("remove", async () => {
                  await put(null);
                  return null;
                })
              }
            >
              Remove
            </Button>
          )}
        </div>
      )}
      {result && <Notice tone={result.tone}>{result.text}</Notice>}
      <p className={hintClass}>{provider.privacy}</p>
    </div>
  );
}

/** A cheap model is enough to see whether a key works. */
function testModel(provider: ProviderId): string {
  const cheapest = MODELS.filter((model) => model.provider === provider).sort((a, b) => a.price.output - b.price.output)[0];
  return cheapest ? keyOf(cheapest) : FIRST_MODEL[provider];
}

function MoreModels({ models, onChange }: { models: string[]; onChange: (models: string[]) => Promise<void> }) {
  const [provider, setProvider] = useState<ProviderId>("anthropic");
  const [id, setId] = useState("");
  const [problem, setProblem] = useState<string | null>(null);

  async function update(next: string[]) {
    setProblem(null);
    try {
      await onChange(next);
      setId("");
    } catch (error) {
      setProblem(messageOf(error));
    }
  }

  return (
    <details className={styles.more}>
      <summary>Add a newer model</summary>
      <p className={hintClass}>When a company brings out a model that is not in the list yet, add its exact name here.</p>
      <form
        className={styles.keyForm}
        onSubmit={(event) => {
          event.preventDefault();
          void update([...models, `${provider}:${id.trim()}`]);
        }}
      >
        <select className={inputClass} value={provider} aria-label="Company" onChange={(event) => setProvider(event.target.value as ProviderId)}>
          {PROVIDER_IDS.map((each) => (
            <option key={each} value={each}>
              {PROVIDERS[each].assistant}
            </option>
          ))}
        </select>
        <input className={inputClass} value={id} aria-label="Model name" placeholder="Exact model name" spellCheck={false} onChange={(event) => setId(event.target.value)} />
        <Button type="submit" disabled={!id.trim()}>
          Add
        </Button>
      </form>
      {problem && <Notice tone="problem">{problem}</Notice>}
      {models.length > 0 && (
        <ul>
          {models.map((model) => (
            <li key={model}>
              <code>{parseModel(model)?.id}</code>
              <Button small look="danger" onClick={() => void update(models.filter((each) => each !== model))}>
                Remove
              </Button>
            </li>
          ))}
        </ul>
      )}
    </details>
  );
}

function Prices() {
  return (
    <details className={styles.more}>
      <summary>What the models cost</summary>
      <p className={hintClass}>
        US dollars for a million tokens, about 750,000 English words. Checked on {PRICES_CHECKED}. A model with a free tier or plan costs nothing up to
        the company&apos;s daily limit.
      </p>
      <div className={styles.tableWrap}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th scope="col">Model</th>
              <th scope="col">Reads</th>
              <th scope="col">Writes</th>
              <th scope="col">Good to know</th>
            </tr>
          </thead>
          <tbody>
            {MODELS.map((model) => {
              const price = priceOf(model);
              return (
                <tr key={keyOf(model)}>
                  <th scope="row">{model.name}</th>
                  <td>{dollars(price.input)}</td>
                  <td>{dollars(price.output)}</td>
                  <td>{model.about}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </details>
  );
}

const dollars = (value: number) => `$${value.toFixed(2)}`;

/** A language from the list is saved at once, and a typed one when it's finished. */
function TranslateLanguage({ saved, onSave }: { saved: string; onSave: (language: string) => Promise<void> }) {
  const [choice, setChoice] = useState<LanguageChoice>({ language: saved, typing: false });
  const [result, setResult] = useState<Result | null>(null);

  async function save(language: string) {
    try {
      await onSave(language);
      // Unless another one was chosen while this one was on its way.
      setChoice((now) => (now.language.trim() === language ? { language, typing: false } : now));
      setResult({ tone: "good", text: "Saved." });
    } catch (error) {
      setResult({ tone: "problem", text: messageOf(error) });
    }
  }

  return (
    <form
      className={styles.language}
      onSubmit={(event) => {
        event.preventDefault();
        void save(choice.language.trim());
      }}
    >
      <div>
        <LanguagePicker
          label="Language"
          none="Not chosen yet"
          choice={choice}
          onChange={(next) => {
            setChoice(next);
            setResult(null);
            if (!next.typing) void save(next.language);
          }}
        />
        {choice.typing && (
          <Button type="submit" disabled={!choice.language.trim()}>
            Save
          </Button>
        )}
      </div>
      {result && <Notice tone={result.tone}>{result.text}</Notice>}
    </form>
  );
}

function UsageTable({ usage }: { usage: MonthlyUsage[] }) {
  if (usage.length === 0) return <p className={hintClass}>You have not asked an AI anything this month.</p>;
  const total = usage.reduce((sum, each) => sum + (each.cost ?? 0), 0);
  return (
    <div className={styles.tableWrap}>
      <table className={styles.table}>
        <thead>
          <tr>
            <th scope="col">Model</th>
            <th scope="col">Requests</th>
            <th scope="col">Tokens</th>
            <th scope="col">About</th>
          </tr>
        </thead>
        <tbody>
          {usage.map((each) => (
            <tr key={each.model}>
              <th scope="row">{parseModel(each.model)?.name ?? each.model}</th>
              <td>{each.requests.toLocaleString("en")}</td>
              <td>{each.tokens.toLocaleString("en")}</td>
              <td>{each.cost === null ? "price unknown" : dollars(each.cost)}</td>
            </tr>
          ))}
        </tbody>
        {usage.length > 1 && (
          <tfoot>
            <tr>
              <th scope="row" colSpan={3}>
                Together
              </th>
              <td>{dollars(total)}</td>
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}
