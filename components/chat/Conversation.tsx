"use client";

import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { ArrowUp, Check, Copy, LoaderCircle, NotebookPen, RotateCcw, Square, X } from "lucide-react";
import { useCallback, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type Ref } from "react";
import { messageOf, NOT_ANSWERING } from "@/components/client";
import { smallDollars } from "@/components/format";
import { Button, Notice } from "@/components/ui";
import type { Scope } from "@/lib/ai/context.ts";
import { parseModel, PROVIDERS, type ProviderId } from "@/lib/ai/models.ts";
import { answerText, type StudioMessage } from "@/lib/chat-types.ts";
import type { ChatMessage, Quote } from "@/lib/chats.ts";
import type { DocumentInfo } from "@/lib/documents.ts";
import { oneLine, pageHref } from "@/lib/markdown.ts";
import styles from "./Conversation.module.css";
import { Markdown } from "./Markdown";
import { ModelPicker } from "./ModelPicker";

export type ConversationHandle = {
  /** Sends a question right away. */
  ask: (text: string, quote?: Quote) => void;
  /** Puts selected text above the box, to write a question about it. */
  quote: (quote: Quote) => void;
};

export type ChatOptions = { model: string; scope: Scope; withNotes: boolean };

type Props = {
  chatId: string;
  document: DocumentInfo;
  /** The most text that "Automatic" sends whole. */
  wholeTextChars: number;
  initial: ChatMessage[];
  options: ChatOptions;
  onOptions: (change: Partial<ChatOptions>) => void;
  ready: ProviderId[];
  moreModels: string[];
  currentPage: () => number;
  /** Saves the notes, so the AI reads the latest ones. */
  saveNotes: () => Promise<void>;
  onAnswered: () => void;
  onAddToNotes: (markdown: string) => void;
  ref: Ref<ConversationHandle>;
};

const toUi = (message: ChatMessage): StudioMessage => ({
  id: message.id,
  role: message.role,
  parts: [{ type: "text", text: message.text }],
  metadata: message.meta,
});

/** The words of a question, as they were typed. */
const typedText = (message: StudioMessage) => message.parts.map((part) => (part.type === "text" ? part.text : "")).join("");

export function Conversation(props: Props) {
  const { chatId, document, initial, options, ready, currentPage, saveNotes, onAnswered, ref } = props;

  const transport = useMemo(
    () =>
      new DefaultChatTransport<StudioMessage>({
        // Only the new question is sent. The app already has the rest of the conversation.
        prepareSendMessagesRequest: ({ messages, trigger, body }) => {
          const last = messages.at(-1);
          return {
            api: `/api/chats/${chatId}/messages`,
            body: {
              ...body, // From `asked`.
              documentId: document.id,
              again: trigger === "regenerate-message",
              text: last?.role === "user" ? typedText(last) : "",
              quote: last?.metadata?.quote,
            },
          };
        },
      }),
    [chatId, document.id],
  );

  const { messages, sendMessage, regenerate, setMessages, status, stop, error, clearError } = useChat<StudioMessage>({
    id: chatId,
    messages: useMemo(() => initial.map(toUi), [initial]),
    transport,
    throttle: 60,
    onFinish: ({ message, isAbort }) => {
      if (isAbort) {
        // The app stored what there was. The end of the stream, which says so, never came.
        setMessages((all) =>
          all.map((each) => (each.id === message.id ? { ...each, metadata: { ...each.metadata, ending: "stopped" } } : each)),
        );
      }
      onAnswered();
    },
  });

  const [draft, setDraft] = useState("");
  const [quote, setQuote] = useState<Quote | null>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const busy = status === "submitted" || status === "streaming";

  /** What goes with a question: the model, what it may read, and the page that is open. */
  const asked = useCallback(() => ({ body: { ...options, currentPage: currentPage() } }), [options, currentPage]);

  const send = useCallback(
    async (text: string, about?: Quote) => {
      if (options.withNotes) await saveNotes();
      void sendMessage({ text, metadata: about ? { quote: about } : {} }, asked());
    },
    [options.withNotes, saveNotes, sendMessage, asked],
  );

  useImperativeHandle(
    ref,
    () => ({
      ask: (text, about) => void send(text, about),
      quote: (about) => {
        setQuote(about);
        box.current?.focus();
      },
    }),
    [send],
  );

  function submit() {
    const text = draft.trim();
    if (busy || (!text && !quote)) return;
    void send(text || "Explain this.", quote ?? undefined);
    setDraft("");
    setQuote(null);
  }

  const lastMessage = messages.at(-1);
  /** Stopped early, declined, or the app was closed while the AI was writing. */
  const unanswered = !busy && !error && lastMessage && (lastMessage.role === "user" || !answerText(lastMessage.parts));

  /** A question that never got to the AI goes back into the box, so nothing is typed twice. */
  const notStored = error && lastMessage?.role === "user" && /^\{"error"/.test(error.message);
  function backToBox() {
    if (lastMessage) {
      setDraft(typedText(lastMessage));
      setQuote(lastMessage.metadata?.quote ?? null);
      setMessages(messages.slice(0, -1));
    }
    clearError();
  }

  // Stay at the newest text while it's written, unless the reader scrolled up.
  const list = useRef<HTMLDivElement>(null);
  const following = useRef(true);
  useLayoutEffect(() => {
    if (following.current) list.current?.scrollTo({ top: list.current.scrollHeight });
  }, [messages, status, error]);

  return (
    <>
      <div
        ref={list}
        className={styles.list}
        onScroll={(event) => {
          const { scrollHeight, scrollTop, clientHeight } = event.currentTarget;
          following.current = scrollHeight - scrollTop - clientHeight < 60;
        }}
      >
        {messages.length === 0 && (
          <div className={styles.empty}>
            <p>Ask anything about this PDF.</p>
            <p>Or select text in it and choose Explain, Translate or Ask AI.</p>
          </div>
        )}
        {messages.map((message, index) =>
          message.role === "user" ? (
            <Question key={message.id} message={message} />
          ) : (
            <AnswerView
              key={message.id}
              message={message}
              writing={busy && index === messages.length - 1}
              onAddToNotes={props.onAddToNotes}
              onAgain={!busy && index === messages.length - 1 ? () => void regenerate(asked()) : undefined}
            />
          ),
        )}
        {status === "submitted" && lastMessage?.role === "user" && <Working label="Thinking…" />}
        {unanswered && (
          <Notice>
            <p>This question has no answer yet.</p>
            <div className={styles.errorActions}>
              <Button small onClick={() => void regenerate(asked())}>
                <RotateCcw size={13} aria-hidden /> Ask again
              </Button>
            </div>
          </Notice>
        )}
        {error && (
          <Notice tone="problem">
            <p>{plainError(error)}</p>
            <div className={styles.errorActions}>
              {notStored ? (
                <Button small onClick={backToBox}>
                  Edit question
                </Button>
              ) : (
                <Button small onClick={() => void regenerate(asked())}>
                  <RotateCcw size={13} aria-hidden /> Try again
                </Button>
              )}
            </div>
          </Notice>
        )}
      </div>

      <form
        className={styles.composer}
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        {quote && (
          <div className={styles.quoteChip}>
            <p>
              “{oneLine(quote.text)}” <span>p. {quote.pages.join(", ")}</span>
            </p>
            <button type="button" aria-label="Remove the quote" onClick={() => setQuote(null)}>
              <X size={14} aria-hidden />
            </button>
          </div>
        )}
        <textarea
          ref={box}
          value={draft}
          rows={2}
          placeholder={quote ? "Ask about this text…" : "Ask about this PDF…"}
          aria-label="Your question"
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault();
              submit();
            }
          }}
        />
        <div className={styles.row}>
          <ModelPicker
            className={styles.select}
            value={options.model}
            onChange={(model) => props.onOptions({ model })}
            ready={ready}
            more={props.moreModels}
          />
          <ScopePicker
            document={document}
            model={options.model}
            wholeTextChars={props.wholeTextChars}
            value={options.scope}
            onChange={(scope) => props.onOptions({ scope })}
          />
          <label className={styles.check} title="Let the AI read your notes about this PDF too">
            <input type="checkbox" checked={options.withNotes} onChange={(event) => props.onOptions({ withNotes: event.target.checked })} />
            My notes
          </label>
          {busy ? (
            <Button small iconOnly className={styles.send} aria-label="Stop" title="Stop" onClick={() => void stop()}>
              <Square size={13} fill="currentColor" aria-hidden />
            </Button>
          ) : (
            <Button small iconOnly look="primary" className={styles.send} type="submit" aria-label="Send" title="Send" disabled={!draft.trim() && !quote}>
              <ArrowUp size={16} aria-hidden />
            </Button>
          )}
        </div>
      </form>
    </>
  );
}

function plainError(error: Error): string {
  try {
    return JSON.parse(error.message).error ?? error.message;
  } catch {
    return /failed to fetch|network/i.test(error.message) ? NOT_ANSWERING : messageOf(error);
  }
}

const tokens = (chars: number) => {
  const thousands = chars / 4 / 1000;
  return thousands < 1 ? "under 1k tokens" : `about ${Math.round(thousands)}k tokens`;
};

type ScopeProps = { document: DocumentInfo; model: string; wholeTextChars: number; value: Scope; onChange: (scope: Scope) => void };

/** How much of the PDF the AI reads. More costs more. */
function ScopePicker({ document, model, wholeTextChars, value, onChange }: ScopeProps) {
  const company = PROVIDERS[parseModel(model)?.provider ?? "anthropic"];
  if (document.scanned) {
    return company.pdf ? (
      <span className={styles.scan} title="This PDF has no text inside, only pictures of pages. The AI gets the whole file, which costs more.">
        Reads the scanned pages
      </span>
    ) : (
      <span className={styles.scan} title={`This PDF has no text inside, only pictures of pages. ${company.assistant} can only read text: choose Claude, ChatGPT or Gemini for it.`}>
        Can&apos;t read scanned pages
      </span>
    );
  }
  // With little room (see `Provider.room`), about half of it is left for the pages.
  const automatic = document.textChars <= (company.room ? company.room / 2 : wholeTextChars) ? "all text" : "best pages";
  return (
    <select
      className={styles.select}
      value={value}
      aria-label="How much of the PDF the AI reads"
      title="How much of the PDF the AI reads. More costs more."
      onChange={(event) => onChange(event.target.value as Scope)}
    >
      <option value="auto">Automatic: {automatic}</option>
      <option value="pages">Best pages</option>
      <option value="text">All text ({tokens(document.textChars)})</option>
      <option value="file" disabled={!company.pdf}>
        {company.pdf ? "PDF with pictures (costs most)" : `PDF with pictures (not with ${company.assistant})`}
      </option>
    </select>
  );
}

function Question({ message }: { message: StudioMessage }) {
  const { quote } = message.metadata ?? {};
  return (
    <div className={styles.question}>
      {quote && (
        <blockquote>
          {oneLine(quote.text)}{" "}
          {quote.pages[0] && <a href={pageHref(quote.pages[0])}>p. {quote.pages[0]}</a>}
        </blockquote>
      )}
      {message.parts.map((part, index) => part.type === "text" && <p key={index}>{part.text}</p>)}
    </div>
  );
}

const Working = ({ label }: { label: string }) => (
  <p className={styles.working} role="status">
    <LoaderCircle size={14} aria-hidden /> {label}
  </p>
);

const ENDINGS = {
  stopped: "You stopped this answer.",
  cut: "This answer was too long and was cut off. Ask it to go on.",
  refused: "The AI declined to finish this answer.",
  failed: "The connection broke, so this answer is not complete.",
};

type AnswerProps = {
  message: StudioMessage;
  writing: boolean;
  onAddToNotes: (markdown: string) => void;
  onAgain?: () => void;
};

function AnswerView({ message, writing, onAddToNotes, onAgain }: AnswerProps) {
  const [done, setDone] = useState<"copied" | "added" | null>(null);
  const text = answerText(message.parts);
  const { model, insteadOf, readPages, cost, ending } = message.metadata ?? {};
  const lastPart = message.parts.at(-1);

  function finish(what: "copied" | "added") {
    setDone(what);
    window.setTimeout(() => setDone(null), 1500);
  }

  return (
    <div className={styles.answer}>
      {text && <Markdown>{text}</Markdown>}
      {writing && lastPart?.type.startsWith("tool-") && <Working label={lookupLabel(lastPart)} />}
      {writing && !text && !lastPart?.type.startsWith("tool-") && <Working label="Thinking…" />}
      {ending && <p className={styles.ending}>{ENDINGS[ending]}</p>}
      {!writing && text && (
        <>
          <div className={styles.actions}>
            <button
              type="button"
              onClick={async () => {
                // Loaded on first use: it brings a Markdown writer with it.
                const { answerForNotes } = await import("./forNotes");
                onAddToNotes(answerForNotes(text));
                finish("added");
              }}
            >
              {done === "added" ? <Check size={13} aria-hidden /> : <NotebookPen size={13} aria-hidden />} Add to notes
            </button>
            <button
              type="button"
              onClick={async () => {
                await navigator.clipboard.writeText(text);
                finish("copied");
              }}
            >
              {done === "copied" ? <Check size={13} aria-hidden /> : <Copy size={13} aria-hidden />} Copy
            </button>
            {onAgain && (
              <button type="button" onClick={onAgain}>
                <RotateCcw size={13} aria-hidden /> Answer again
              </button>
            )}
          </div>
          <p className={styles.facts}>
            {[
              model && `${parseModel(model)?.name}${insteadOf ? ` answered, because ${parseModel(insteadOf)?.name} declined` : ""}`,
              readPages && readPages.length > 0 && `read ${readPages.length === 1 ? "page" : "pages"} ${ranges(readPages)}`,
              typeof cost === "number" && <Cost key="cost" cost={cost} model={model} />,
            ]
              .filter(Boolean)
              .map((item, index) => (
                <span key={index}>{item}</span>
              ))}
          </p>
        </>
      )}
    </div>
  );
}

function Cost({ cost, model }: { cost: number; model?: string }) {
  const parsed = model ? parseModel(model) : null;
  const free = parsed?.known?.freeTier ? ` On ${PROVIDERS[parsed.provider].name}'s free tier or plan this is free.` : "";
  return (
    <span title={`An estimate from the model's price list.${free}`}>
      about {smallDollars(cost)}
    </span>
  );
}

function lookupLabel(part: StudioMessage["parts"][number]): string {
  const input = ("input" in part ? part.input : null) as { from?: number; to?: number; words?: string } | null;
  if (part.type === "tool-read_pages" && input?.from) {
    return input.to && input.to !== input.from ? `Reading pages ${input.from}–${input.to}…` : `Reading page ${input.from}…`;
  }
  return input?.words ? `Searching for “${input.words}”…` : "Looking in the PDF…";
}

/** 3, 4, 5, 9 as "3–5, 9". */
export function ranges(pages: number[]): string {
  const runs: [number, number][] = [];
  for (const page of pages) {
    const last = runs.at(-1);
    if (last && page === last[1] + 1) last[1] = page;
    else runs.push([page, page]);
  }
  return runs.map(([from, to]) => (from === to ? `${from}` : `${from}–${to}`)).join(", ");
}
