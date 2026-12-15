import type { Tokens } from "./ai/models.ts";
import { all, one, run, transaction } from "./db.ts";
import { getDocument } from "./documents.ts";
import { notFound, UserError } from "./errors.ts";
import { checkId, newId } from "./ids.ts";
import type { Place } from "./last-view.ts";
import { oneLine } from "./markdown.ts";

export type Quote = { text: string; pages: number[] };

/** What went to the AI together with a question, so the same conversation can be built again. */
export type Attached = {
  /** The PDF file itself. */
  file?: true;
  /** The text of every page. */
  all?: true;
  /** The text of these pages. */
  pages?: number[];
  /** The reader's notes, as they were then. */
  notes?: string;
};

export type Ending = "stopped" | "cut" | "refused" | "failed";

export type MessageMeta = {
  /** On a question. */
  quote?: Quote;
  attached?: Attached;
  /** On an answer. */
  model?: string;
  /** The model that was asked, when it declined and another one answered. */
  insteadOf?: string;
  /** Pages the AI read to answer. */
  readPages?: number[];
  tokens?: Tokens;
  cost?: number | null;
  /** Why an answer isn't complete. */
  ending?: Ending;
};

export type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  text: string;
  meta: MessageMeta;
  createdAt: number;
};

export type ChatInfo = { id: string; documentId: string; title: string; updatedAt: number };

const CHAT = "id, document_id AS documentId, title, updated_at AS updatedAt";

export function listChats(documentId: string): ChatInfo[] {
  return all(`SELECT ${CHAT} FROM chats WHERE document_id = ? ORDER BY updated_at DESC`, checkId(documentId));
}

/** A chat, and where the PDF was when it was last open. */
export function getChat(id: string): ChatInfo & { place: Place | null } {
  const chat = one<ChatInfo & { place: string | null }>(`SELECT ${CHAT}, place FROM chats WHERE id = ?`, checkId(id));
  if (!chat) throw notFound("That chat");
  return { ...chat, place: chat.place ? JSON.parse(chat.place) : null };
}

type MessageRow = { id: string; role: "user" | "assistant"; text: string; meta: string; created_at: number };

const toMessage = (row: MessageRow): ChatMessage => ({
  id: row.id,
  role: row.role,
  text: row.text,
  meta: JSON.parse(row.meta),
  createdAt: row.created_at,
});

export function listMessages(chatId: string): ChatMessage[] {
  return all<MessageRow>(
    "SELECT id, role, text, meta, created_at FROM messages WHERE chat_id = ? ORDER BY position",
    checkId(chatId),
  ).map(toMessage);
}

function addMessage(chatId: string, id: string, role: ChatMessage["role"], text: string, meta: MessageMeta): void {
  const { next } = one<{ next: number }>(
    "SELECT coalesce(max(position), -1) + 1 AS next FROM messages WHERE chat_id = ?",
    chatId,
  )!;
  run(
    "INSERT INTO messages (id, chat_id, position, role, text, meta, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
    id,
    chatId,
    next,
    role,
    text,
    JSON.stringify(meta),
    Date.now(),
  );
  run("UPDATE chats SET updated_at = ? WHERE id = ?", Date.now(), chatId);
}

/** Stores a question. The first one in a chat also creates the chat. */
export function addQuestion(chatId: string, documentId: string, text: string, meta: MessageMeta): void {
  checkId(chatId);
  const { place } = getDocument(documentId).lastView;
  transaction(() => {
    const existing = one<{ document_id: string }>("SELECT document_id FROM chats WHERE id = ?", chatId);
    if (existing && existing.document_id !== documentId) throw new UserError("That chat belongs to another PDF.");
    if (!existing) {
      run(
        "INSERT INTO chats (id, document_id, title, created_at, updated_at, place) VALUES (?, ?, ?, ?, ?, ?)",
        chatId,
        documentId,
        titleFor(text, meta.quote),
        Date.now(),
        Date.now(),
        place ? JSON.stringify(place) : null,
      );
    }
    addMessage(chatId, newId(), "user", text, meta);
  });
}

function titleFor(text: string, quote?: Quote): string {
  const full = oneLine(quote ? `${text} “${quote.text}”` : text) || "New chat";
  return full.length > 70 ? `${full.slice(0, 69).trimEnd()}…` : full;
}

/** Stores an answer, if the chat wasn't deleted while it was being written. */
export function addAnswer(chatId: string, id: string, text: string, meta: MessageMeta): void {
  if (one("SELECT 1 FROM chats WHERE id = ?", checkId(chatId))) addMessage(chatId, id, "assistant", text, meta);
}

/** Takes the last answer away, to ask the same question again. */
export function forgetLastAnswer(chatId: string): void {
  const last = listMessages(chatId).at(-1);
  if (last?.role === "assistant") run("DELETE FROM messages WHERE id = ?", last.id);
  if (listMessages(chatId).at(-1)?.role !== "user") throw new UserError("There is no question to answer again.");
}

export function renameChat(id: string, title: string): void {
  getChat(id);
  const clean = oneLine(title).slice(0, 120);
  if (!clean) throw new UserError("Please write a name.");
  run("UPDATE chats SET title = ? WHERE id = ?", clean, id);
}

export function deleteChat(id: string): void {
  if (!run("DELETE FROM chats WHERE id = ?", checkId(id))) throw notFound("That chat");
}
