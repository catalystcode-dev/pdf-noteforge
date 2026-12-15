import assert from "node:assert/strict";
import { test } from "node:test";
import { BESIDE_WIDTH, besideFrom, panesFrom } from "../lib/last-view.ts";

test("a PDF opens with the notes beside it the first time", () => {
  assert.deepEqual(besideFrom(undefined), { side: "notes", open: true, width: BESIDE_WIDTH });
});

test("the notes or the chat open again as they were left, as wide as they were", () => {
  assert.deepEqual(besideFrom({ pdf: 65, notes: 35, chat: 0 }), { side: "notes", open: true, width: 35 });
  assert.deepEqual(besideFrom({ pdf: 70, notes: 0, chat: 30 }), { side: "chat", open: true, width: 30 });
  assert.deepEqual(besideFrom({ pdf: 100, notes: 0, chat: 0 }), { side: "notes", open: false, width: BESIDE_WIDTH });
});

test("notes and chat that were open side by side before become the notes alone", () => {
  assert.deepEqual(besideFrom({ pdf: 44, notes: 28, chat: 28 }), { side: "notes", open: true, width: BESIDE_WIDTH });
});

test("what is saved reads back the same", () => {
  for (const beside of [
    { side: "notes", open: true, width: 35 },
    { side: "chat", open: true, width: 42 },
  ] as const) {
    assert.deepEqual(besideFrom(panesFrom(beside)), beside);
  }
  assert.deepEqual(panesFrom({ side: "chat", open: false, width: 42 }), { pdf: 100, notes: 0, chat: 0 });
});
