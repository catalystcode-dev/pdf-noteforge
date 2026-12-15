import assert from "node:assert/strict";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import { showTheme } from "../lib/theme.ts";

/** Runs it as the page does: as text, with nothing else around. */
function themeFor(chosen: () => string | null, computerIsDark: boolean) {
  const dataset: { theme?: string } = {};
  runInNewContext(`(${showTheme})()`, {
    localStorage: { getItem: chosen },
    matchMedia: () => ({ matches: computerIsDark }),
    document: { documentElement: { dataset } },
  });
  return dataset.theme;
}

test("the app looks like the computer until a theme is chosen", () => {
  for (const nothing of [null, "system", "something else"]) {
    assert.equal(themeFor(() => nothing, true), "dark");
    assert.equal(themeFor(() => nothing, false), "light");
  }
  assert.equal(themeFor(() => "dark", false), "dark");
  assert.equal(themeFor(() => "light", true), "light");
});

test("a browser that stores nothing doesn't stop the app", () => {
  const blocked = () => {
    throw new Error("Access is denied for this document.");
  };
  assert.equal(themeFor(blocked, true), "dark");
  assert.equal(themeFor(blocked, false), "light");
});
