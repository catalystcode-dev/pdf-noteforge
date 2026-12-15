import assert from "node:assert/strict";
import { test } from "node:test";
import { LANGUAGES, OFTEN_USED } from "../lib/languages.ts";
import { changeSettings } from "../lib/settings.ts";
import { temporaryData } from "./setup.ts";

test("the list of languages has no doubles, goes from A to Z, and has the often used ones", () => {
  assert.ok(LANGUAGES.length > 600);
  assert.equal(new Set(LANGUAGES).size, LANGUAGES.length);
  const firstLetters = LANGUAGES.map((name) => name.normalize("NFD")[0]!.toUpperCase());
  assert.deepEqual(firstLetters, [...firstLetters].sort());
  for (const language of OFTEN_USED) assert.ok(LANGUAGES.includes(language), language);
});

test("every language in the list is saved as it is, and so is one that was typed", async () => {
  const data = temporaryData();
  try {
    for (const language of [...LANGUAGES, "Chhattisgarhi"]) {
      assert.equal(changeSettings({ translateTo: language }).translateTo, language);
    }
    assert.equal(changeSettings({ translateTo: "" }).translateTo, "");
  } finally {
    await data.cleanUp();
  }
});
