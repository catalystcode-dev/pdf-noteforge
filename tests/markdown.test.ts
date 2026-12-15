import assert from "node:assert/strict";
import { test } from "node:test";
import { codeFence, escapeMarkdown, looksLikeCode, oneLine, pageHref, pageOfHref, quoteForNotes } from "../lib/markdown.ts";

test("a page link leads to its page, and no other link does", () => {
  assert.equal(pageHref(12), "#page-12");
  assert.equal(pageOfHref(pageHref(12)), 12);
  for (const other of ["#page-0", "#page-x", "#page-1.5", "#page--3", "#top", "https://example.com/#page-2", "", null, undefined]) {
    assert.equal(pageOfHref(other), null, String(other));
  }
});

test("printed lines become normal sentences", () => {
  assert.equal(oneLine("a value is dis-\ncarded when\nit goes"), "a value is discarded when it goes");
  assert.equal(oneLine("the UTF-\n8 format"), "the UTF- 8 format");
});

test("text from a PDF can't turn into tags, code or formatting", () => {
  assert.equal(escapeMarkdown("Vec<T> and {x} *now*"), "Vec\\<T\\> and \\{x\\} \\*now\\*");
  assert.equal(escapeMarkdown("# not a heading"), "\\# not a heading");
  assert.equal(escapeMarkdown("1. not a list"), "1\\. not a list");
  assert.equal(escapeMarkdown("C# and 3.5 - fine"), "C# and 3.5 - fine");
});

test("code keeps its lines, prose doesn't", () => {
  const code = 'let s1 = String::from("hi");\nlet s2 = s1;\nprintln!("{}", s1);';
  assert.equal(looksLikeCode(code), true);
  assert.equal(looksLikeCode("When the owner goes out of scope,\nthe value is dropped."), false);
  assert.equal(quoteForNotes({ text: code, page: 2 }), "```\n" + code + "\n```\n\n[Page 2](#page-2)");
  assert.equal(quoteForNotes({ text: "a value is\ndropped", page: 1 }), "> a value is dropped [Page 1](#page-1)");
});

test("a fence is always longer than the backticks inside it", () => {
  assert.equal(codeFence("a\n```\nb", "md"), "````md\na\n```\nb\n````");
});

test("a comment goes with its quote", () => {
  assert.equal(
    quoteForNotes({ text: "dangling reference", page: 4, comment: "Explain with a picture" }),
    "> dangling reference [Page 4](#page-4)\n\nExplain with a picture",
  );
  assert.equal(quoteForNotes({ text: "", page: 4, comment: "Check this" }), "Check this [Page 4](#page-4)");
});
