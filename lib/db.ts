import type { DatabaseSync, SQLInputValue } from "node:sqlite";
import { dataPath } from "./paths.ts";

// Node's own SQLite, so there is no native package to install. It's asked for at run time
// because bundlers don't know the module yet.
const sqlite = () => process.getBuiltinModule("node:sqlite");

/**
 * Each one runs once, in this order. A finished one is never changed: there is data made with it.
 * So the first one still makes `drafts` and `messages.in_draft`, for a feature that is gone. Nothing
 * reads them now, and nothing that someone wrote there is deleted.
 */
export const MIGRATIONS = [
  `
  CREATE TABLE documents (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    file_name TEXT NOT NULL,
    size INTEGER NOT NULL,
    sha256 TEXT NOT NULL,
    page_count INTEGER NOT NULL,
    text_chars INTEGER NOT NULL,
    outline TEXT NOT NULL DEFAULT '[]',
    revision INTEGER NOT NULL DEFAULT 0,
    last_page INTEGER NOT NULL DEFAULT 1,
    notes TEXT NOT NULL DEFAULT '',
    notes_revision INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    opened_at INTEGER NOT NULL
  );

  CREATE TABLE pages (
    id INTEGER PRIMARY KEY,
    document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    page INTEGER NOT NULL,
    text TEXT NOT NULL,
    UNIQUE (document_id, page)
  );
  CREATE VIRTUAL TABLE pages_search USING fts5(text, content='pages', content_rowid='id', tokenize='porter unicode61');
  CREATE TRIGGER pages_added AFTER INSERT ON pages BEGIN
    INSERT INTO pages_search(rowid, text) VALUES (new.id, new.text);
  END;
  CREATE TRIGGER pages_removed AFTER DELETE ON pages BEGIN
    INSERT INTO pages_search(pages_search, rowid, text) VALUES ('delete', old.id, old.text);
  END;

  CREATE TABLE highlights (
    document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    position INTEGER NOT NULL,
    page INTEGER NOT NULL,
    kind TEXT NOT NULL,
    color TEXT NOT NULL,
    text TEXT NOT NULL,
    comment TEXT NOT NULL,
    PRIMARY KEY (document_id, position)
  );

  CREATE TABLE chats (
    id TEXT PRIMARY KEY,
    document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE INDEX chats_by_document ON chats(document_id, updated_at DESC);

  CREATE TABLE messages (
    id TEXT PRIMARY KEY,
    chat_id TEXT NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
    position INTEGER NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
    text TEXT NOT NULL,
    meta TEXT NOT NULL DEFAULT '{}',
    in_draft INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    UNIQUE (chat_id, position)
  );

  CREATE TABLE drafts (
    id TEXT PRIMARY KEY,
    document_id TEXT REFERENCES documents(id) ON DELETE SET NULL,
    stage TEXT NOT NULL CHECK (stage IN ('outline', 'writing')),
    plan TEXT NOT NULL,
    outline TEXT,
    title TEXT NOT NULL,
    details TEXT NOT NULL,
    body TEXT NOT NULL DEFAULT '',
    revision INTEGER NOT NULL DEFAULT 0,
    saves TEXT NOT NULL DEFAULT '[]',
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );

  CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);

  CREATE TABLE usage (
    id INTEGER PRIMARY KEY,
    created_at INTEGER NOT NULL,
    model TEXT NOT NULL,
    purpose TEXT NOT NULL,
    input_tokens INTEGER NOT NULL,
    cached_tokens INTEGER NOT NULL,
    output_tokens INTEGER NOT NULL,
    cost REAL
  );
  CREATE INDEX usage_by_time ON usage(created_at);
  `,
  // Not only the last page, but also the spot on it, the zoom, the panes and the open chat.
  `
  ALTER TABLE documents ADD COLUMN last_view TEXT NOT NULL DEFAULT '{}';
  UPDATE documents SET last_view = json_object('place', json_object('page', last_page)) WHERE last_page > 1;
  ALTER TABLE documents DROP COLUMN last_page;
  ALTER TABLE chats ADD COLUMN place TEXT;
  `,
  // Pages fit the pane now. A zoom from before was often made to get around that, so it ends here.
  `
  UPDATE documents SET last_view = json_set(last_view, '$.place.viewpoint.zoom', json('{"mode":"fit-width"}'))
    WHERE json_type(last_view, '$.place.viewpoint.zoom') IS NOT NULL;
  UPDATE chats SET place = json_set(place, '$.viewpoint.zoom', json('{"mode":"fit-width"}'))
    WHERE json_type(place, '$.viewpoint.zoom') IS NOT NULL;
  `,
  // What the reader wrote about words of a PDF. `key` is the words without their capitals.
  `
  CREATE TABLE explanations (
    document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    key TEXT NOT NULL,
    words TEXT NOT NULL,
    text TEXT NOT NULL,
    PRIMARY KEY (document_id, key)
  );
  `,
];

function open(): DatabaseSync {
  const { DatabaseSync } = sqlite();
  const db = new DatabaseSync(dataPath("studio.db"));
  db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;");
  const { user_version: version } = db.prepare("PRAGMA user_version").get() as { user_version: number };
  for (let i = version; i < MIGRATIONS.length; i++) {
    db.exec("BEGIN");
    try {
      db.exec(MIGRATIONS[i]!);
      db.exec(`PRAGMA user_version = ${i + 1}`);
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  }
  return db;
}

// Kept on globalThis: the dev server reloads this file on every change, and each reload would
// otherwise open the database again.
const shared = globalThis as typeof globalThis & { studioDb?: DatabaseSync };
const database = () => (shared.studioDb ??= open());

export type Row = Record<string, unknown>;

export function all<T = Row>(sql: string, ...values: SQLInputValue[]): T[] {
  return database().prepare(sql).all(...values).map((row) => ({ ...row })) as T[];
}

export function one<T = Row>(sql: string, ...values: SQLInputValue[]): T | null {
  const row = database().prepare(sql).get(...values);
  return row ? ({ ...row } as T) : null;
}

/** Runs a change and says how many rows it touched. */
export function run(sql: string, ...values: SQLInputValue[]): number {
  return Number(database().prepare(sql).run(...values).changes);
}

/** Everything inside happens, or none of it does. Not for async work. */
export function transaction<T>(work: () => T): T {
  const db = database();
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = work();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

/** For tests: closes the database so its folder can be deleted. */
export function closeDatabase(): void {
  shared.studioDb?.close();
  shared.studioDb = undefined;
}
