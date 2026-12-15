"use client";

import { KeyRound, Plus, Trash2, X } from "lucide-react";
import { useCallback, useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import { messageOf, request } from "@/components/client";
import { pageOfClick } from "@/components/pageLinks";
import { Button, ButtonLink, Notice } from "@/components/ui";
import type { ProviderId } from "@/lib/ai/models.ts";
import type { ChatInfo, ChatMessage, Quote } from "@/lib/chats.ts";
import type { DocumentInfo } from "@/lib/documents.ts";
import { newId } from "@/lib/ids.ts";
import type { Place } from "@/lib/last-view.ts";
import styles from "./ChatDrawer.module.css";
import { Conversation, type ChatOptions, type ConversationHandle } from "./Conversation";
import { LanguagePicker, NO_LANGUAGE } from "./LanguagePicker";

export type ChatSetup = {
  chats: ChatInfo[];
  /** The one to start with; `null` for a new one. */
  open: string | null;
  model: string;
  moreModels: string[];
  /** Companies there is an API key for. */
  ready: ProviderId[];
  translateTo: string;
  wholeTextChars: number;
};

export type ChatHandle = { act: (action: "explain" | "translate" | "ask", quote: Quote) => void };

type Props = {
  document: DocumentInfo;
  setup: ChatSetup;
  onClose: () => void;
  /** Another chat is open now. With `place`, the PDF should go there. */
  onOpen: (id: string, place?: Place | null) => void;
  currentPage: () => number;
  onGoToPage: (page: number) => void;
  saveNotes: () => Promise<void>;
  onAddToNotes: (markdown: string) => void;
  ref: Ref<ChatHandle>;
};

type Open = { id: string; messages: ChatMessage[] };

export function ChatDrawer({ document, setup, onClose, onOpen, currentPage, onGoToPage, saveNotes, onAddToNotes, ref }: Props) {
  const [chats, setChats] = useState(setup.chats);
  const [open, setOpen] = useState<Open | null>(null);
  const [options, setOptions] = useState<ChatOptions>({ model: setup.model, scope: "auto", withNotes: false });
  const [language, setLanguage] = useState(setup.translateTo);
  const [toTranslate, setToTranslate] = useState<Quote | null>(null);
  const [chosen, setChosen] = useState(NO_LANGUAGE);
  const [problem, setProblem] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const conversation = useRef<ConversationHandle>(null);
  const waiting = useRef<((handle: ConversationHandle) => void) | null>(null);

  const show = useCallback(
    async (id: string | null, { andPlace = false } = {}) => {
      setProblem(null);
      setDeleting(false);
      if (!id) {
        const fresh = newId();
        setOpen({ id: fresh, messages: [] });
        onOpen(fresh);
        return;
      }
      try {
        const { chat, messages } = await request<{ chat: { place: Place | null }; messages: ChatMessage[] }>(`/api/chats/${id}`);
        setOpen({ id, messages });
        onOpen(id, andPlace ? chat.place : null);
      } catch (error) {
        setProblem(messageOf(error));
      }
    },
    [onOpen],
  );

  // At the start, the PDF finds its last place by itself.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads the last chat once
    void show(setup.open);
  }, [setup.open, show]);

  const refresh = useCallback(async () => {
    const { chats: list } = await request<{ chats: ChatInfo[] }>(`/api/documents/${document.id}/chats`).catch(() => ({ chats: null }));
    if (list) setChats(list);
  }, [document.id]);

  /** Runs now, or as soon as the conversation is on screen. */
  const withConversation = (work: (handle: ConversationHandle) => void) => {
    if (conversation.current) work(conversation.current);
    else waiting.current = work;
  };
  const attach = useCallback((handle: ConversationHandle | null) => {
    conversation.current = handle;
    if (handle && waiting.current) {
      waiting.current(handle);
      waiting.current = null;
    }
  }, []);

  const translate = (quote: Quote, to: string) => withConversation((chat) => chat.ask(`Translate this into ${to}.`, quote));

  useImperativeHandle(ref, () => ({
    act: (action, quote) => {
      if (setup.ready.length === 0) return;
      if (action === "explain") withConversation((chat) => chat.ask("Explain this in simple words.", quote));
      else if (action === "ask") withConversation((chat) => chat.quote(quote));
      else if (language) translate(quote, language);
      else setToTranslate(quote);
    },
  }));

  function changeOptions(change: Partial<ChatOptions>) {
    setOptions((now) => ({ ...now, ...change }));
    if (change.model) void request("/api/settings", { method: "PATCH", json: { chatModel: change.model } }).catch(() => {});
  }

  async function remove() {
    if (!open) return;
    try {
      await request(`/api/chats/${open.id}`, { method: "DELETE" });
      setChats(chats.filter((chat) => chat.id !== open.id));
      await show(null);
    } catch (error) {
      setProblem(messageOf(error));
    }
  }

  const stored = open !== null && chats.some((chat) => chat.id === open.id);

  return (
    <section
      className={styles.drawer}
      aria-label="AI chat"
      onClickCapture={(event) => {
        // `#page-12` links in answers and quotes jump to that page of the PDF.
        const page = pageOfClick(event);
        if (!page) return;
        event.preventDefault();
        onGoToPage(page);
      }}
    >
      <header className={styles.header}>
        <select
          className={styles.chats}
          aria-label="Chats about this PDF"
          value={stored ? open.id : ""}
          onChange={(event) => void show(event.target.value || null, { andPlace: true })}
        >
          {!stored && <option value="">New chat</option>}
          {chats.map((chat) => (
            <option key={chat.id} value={chat.id}>
              {chat.title}
            </option>
          ))}
        </select>
        {stored && (
          <>
            <Button small iconOnly look="quiet" aria-label="New chat" title="New chat" onClick={() => void show(null)}>
              <Plus size={16} aria-hidden />
            </Button>
            <Button small iconOnly look="danger" aria-label="Delete this chat" title="Delete this chat" onClick={() => setDeleting(true)}>
              <Trash2 size={15} aria-hidden />
            </Button>
          </>
        )}
        <Button small iconOnly look="quiet" aria-label="Close the chat" title="Close the chat" onClick={onClose}>
          <X size={16} aria-hidden />
        </Button>
      </header>

      {deleting && (
        <div className={styles.strip}>
          <p>Delete this chat and its answers?</p>
          <Button small look="danger" onClick={() => void remove()}>
            Delete
          </Button>
          <Button small look="quiet" onClick={() => setDeleting(false)}>
            Keep it
          </Button>
        </div>
      )}
      {problem && (
        <div className={styles.padded}>
          <Notice tone="problem">{problem}</Notice>
        </div>
      )}
      {toTranslate && (
        <form
          className={`${styles.strip} ${styles.translate}`}
          onSubmit={(event) => {
            event.preventDefault();
            const to = chosen.language.trim();
            if (!to) return;
            setLanguage(to);
            void request("/api/settings", { method: "PATCH", json: { translateTo: to } }).catch(() => {});
            translate(toTranslate, to);
            setToTranslate(null);
            setChosen(NO_LANGUAGE);
          }}
        >
          <label htmlFor="translate-to">Translate into</label>
          <LanguagePicker id="translate-to" none="Choose a language…" choice={chosen} onChange={setChosen} autoFocus />
          <Button small look="primary" type="submit" disabled={!chosen.language.trim()}>
            Translate
          </Button>
        </form>
      )}

      {setup.ready.length === 0 ? (
        <div className={styles.noKey}>
          <KeyRound size={26} aria-hidden />
          <p>To ask AI, first add an API key for Claude, ChatGPT, Gemini or Groq. One is enough.</p>
          <ButtonLink look="primary" href="/settings">
            Add a key
          </ButtonLink>
        </div>
      ) : (
        open && (
          <Conversation
            key={open.id}
            ref={attach}
            chatId={open.id}
            document={document}
            wholeTextChars={setup.wholeTextChars}
            initial={open.messages}
            options={options}
            onOptions={changeOptions}
            ready={setup.ready}
            moreModels={setup.moreModels}
            currentPage={currentPage}
            saveNotes={saveNotes}
            onAnswered={refresh}
            onAddToNotes={onAddToNotes}
          />
        )
      )}
    </section>
  );
}
