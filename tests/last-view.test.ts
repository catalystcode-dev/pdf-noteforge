import assert from "node:assert/strict";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { after, before, test } from "node:test";
import type { LastView, Place } from "../lib/last-view.ts";
import { samplePdf, streamOf, temporaryData } from "./setup.ts";

const data = temporaryData();
const { closeDatabase, MIGRATIONS } = await import("../lib/db.ts");
const documents = await import("../lib/documents.ts");
const chats = await import("../lib/chats.ts");
const { LastViewSchema } = await import("../lib/last-view.ts");

/** In the middle of a page, zoomed in by hand. */
const at = (page: number, level: number): Place => ({
  page,
  viewpoint: { anchor: { pageIndex: page - 1, fractionX: 0.1, fractionY: 0.42 }, zoom: { level } },
});
const [first, second, unsaved] = ["aaaaaaaaaaaa", "bbbbbbbbbbbb", "cccccccccccc"];

let id: string;
before(async () => {
  id = (await documents.addDocument(streamOf(await samplePdf()), "book.pdf")).document.id;
});
after(data.cleanUp);

test("a new PDF has no place yet, so it opens the way the PDF itself wants", () => {
  assert.deepEqual(documents.getDocument(id).lastView, {});
});

test("the page, the spot on it, the zoom and the panes are remembered", () => {
  const view: LastView = {
    place: at(3, 1.25),
    display: { flow: "continuous", layout: "vertical", spread: "none", viewRotation: 0 },
    chat: first,
    panes: { pdf: 44, notes: 28, chat: 28 },
  };
  documents.rememberView(id, LastViewSchema.parse(view));
  assert.deepEqual(documents.getDocument(id).lastView, view);
});

test("every chat keeps its own place", () => {
  documents.rememberView(id, { place: at(3, 1.25), chat: first });
  chats.addQuestion(first, id, "What is borrowing?", {});
  assert.deepEqual(chats.getChat(first).place, at(3, 1.25), "a new chat starts where the PDF is");

  documents.rememberView(id, { place: at(2, 0.8), chat: second });
  chats.addQuestion(second, id, "What is a lifetime?", {});
  documents.rememberView(id, { place: at(4, 2), chat: second });
  assert.deepEqual(chats.getChat(second).place, at(4, 2));
  assert.deepEqual(chats.getChat(first).place, at(3, 1.25), "the other chat's place didn't move");

  documents.rememberView(id, { place: at(1, 1), chat: unsaved });
  assert.deepEqual(chats.getChat(second).place, at(4, 2), "a chat without questions changes no other chat");
});

test("a chat of another PDF is left alone", () => {
  documents.rememberView("zzzzzzzzzzzz", { place: at(1, 1), chat: first });
  assert.deepEqual(chats.getChat(first).place, at(3, 1.25));
});

test("a place that makes no sense is refused", () => {
  for (const wrong of [
    { place: { page: 0 } },
    { place: { page: 2.5 } },
    { place: { ...at(2, 1), viewpoint: { ...at(2, 1).viewpoint, zoom: { level: -1 } } } },
    { place: { ...at(2, 1), viewpoint: { ...at(2, 1).viewpoint, zoom: { mode: "huge" } } } },
    { display: { flow: "continuous", layout: "vertical", spread: "none", viewRotation: 45 } },
    { panes: { pdf: "wide", notes: 0, chat: 0 } },
  ]) {
    assert.equal(LastViewSchema.safeParse(wrong).success, false, JSON.stringify(wrong));
  }
});

/** Opens the app with data that an older version of it has left. */
function withOldData(version: number, fill: (db: DatabaseSync) => void, check: () => void) {
  closeDatabase();
  const old = temporaryData();
  try {
    const db = new DatabaseSync(path.join(old.dir, "studio.db"));
    for (const migration of MIGRATIONS.slice(0, version)) db.exec(migration);
    db.exec(`PRAGMA user_version = ${version}`);
    fill(db);
    db.close();
    check();
  } finally {
    closeDatabase();
    process.env.STUDIO_DATA_DIR = data.dir;
  }
}

test("data from the first version keeps everything, and its last page becomes the place", () => {
  withOldData(
    1,
    (db) => {
      const add = db.prepare(
        `INSERT INTO documents (id, title, file_name, size, sha256, page_count, text_chars, outline, last_page, created_at, opened_at)
         VALUES (?, ?, 'book.pdf', 1, ?, 320, 1000, '[]', ?, 5, 6)`,
      );
      add.run("dddddddddddd", "Read until page 39", "one", 39);
      add.run("eeeeeeeeeeee", "Just opened", "two", 1);
      db.prepare("INSERT INTO chats (id, document_id, title, created_at, updated_at) VALUES (?, ?, 'Old chat', 7, 8)").run(first, "dddddddddddd");
    },
    () => {
      const read = documents.getDocument("dddddddddddd");
      assert.deepEqual(read.lastView, { place: { page: 39 } });
      assert.equal(read.title, "Read until page 39");
      assert.equal(read.openedAt, 6);
      assert.deepEqual(documents.getDocument("eeeeeeeeeeee").lastView, {}, "page 1 means nothing is known");
      assert.deepEqual(chats.getChat(first), { id: first, documentId: "dddddddddddd", title: "Old chat", updatedAt: 8, place: null });
    },
  );
});

test("a zoom from before pages fitted the pane ends, and everything else stays", () => {
  const fitted = (page: number): Place => ({ page, viewpoint: { ...at(page, 1).viewpoint!, zoom: { mode: "fit-width" } } });
  const panes = { pdf: 44, notes: 28, chat: 28 };
  withOldData(
    2,
    (db) => {
      const add = db.prepare(
        `INSERT INTO documents (id, title, file_name, size, sha256, page_count, text_chars, outline, last_view, created_at, opened_at)
         VALUES (?, 'Book', 'book.pdf', 1, ?, 320, 1000, '[]', ?, 5, 6)`,
      );
      add.run("dddddddddddd", "one", JSON.stringify({ place: at(39, 1.25), chat: first, panes }));
      add.run("eeeeeeeeeeee", "two", JSON.stringify({ place: { page: 12 } }));
      add.run("ffffffffffff", "three", "{}");
      const addChat = db.prepare("INSERT INTO chats (id, document_id, title, created_at, updated_at, place) VALUES (?, 'dddddddddddd', 'Chat', 7, 8, ?)");
      addChat.run(first, JSON.stringify(at(39, 1.25)));
      addChat.run(second, null);
    },
    () => {
      assert.deepEqual(documents.getDocument("dddddddddddd").lastView, { place: fitted(39), chat: first, panes });
      assert.deepEqual(documents.getDocument("eeeeeeeeeeee").lastView, { place: { page: 12 } });
      assert.deepEqual(documents.getDocument("ffffffffffff").lastView, {});
      assert.deepEqual(chats.getChat(first).place, fitted(39));
      assert.equal(chats.getChat(second).place, null);
    },
  );
});
