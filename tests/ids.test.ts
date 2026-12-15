import assert from "node:assert/strict";
import { test } from "node:test";
import { checkId, newId } from "../lib/ids.ts";

test("a new id is a valid address, and no two are the same", () => {
  const ids = Array.from({ length: 500 }, newId);
  for (const id of ids) assert.equal(checkId(id), id);
  assert.equal(new Set(ids).size, ids.length);
});

test("anything that is not an id is refused", () => {
  for (const wrong of ["", "abc", "0123456789abc", "ABCDEFGHJKMN", "../../../etc", "0123456789a/", "0123456789a."]) {
    assert.throws(() => checkId(wrong), { name: "UserError", status: 404 }, wrong);
  }
});
