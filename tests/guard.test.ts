import assert from "node:assert/strict";
import { test } from "node:test";
import { NextRequest } from "next/server";
import { refusal } from "../lib/guard.ts";
import { proxy } from "../proxy.ts";

const headers = (values: Record<string, string>) => new Headers(values);
const HOST = "127.0.0.1:3100";

/** What the browser gets for a page: "ok", "refused", or the address it's sent to. */
function open(address: string) {
  const { host } = new URL(address);
  const response = proxy(new NextRequest(address, { headers: { host } }));
  if (response.status === 403) return "refused";
  return response.headers.get("refresh")?.replace("0; url=", "") ?? "ok";
}

test("only this computer's own names are answered, and the app has just one", () => {
  assert.equal(open("http://127.0.0.1:3100/read/abc"), "ok");
  assert.equal(open("http://localhost:3100/read/abc?x=1"), "http://127.0.0.1:3100/read/abc?x=1");
  for (const name of ["evil.example", "127.0.0.1.evil.example:3100", "192.168.1.5:3100"]) {
    assert.equal(open(`http://${name}/`), "refused", name);
  }
});

test("a page under the computer's other name can't reach the app", () => {
  const other = { host: "localhost:3100", origin: "http://localhost:3100", "sec-fetch-site": "same-origin" };
  assert.notEqual(refusal("GET", headers(other)), null);
  assert.notEqual(refusal("POST", headers(other)), null);
  assert.notEqual(refusal("GET", headers({ ...other, host: HOST, "sec-fetch-site": "cross-site" })), null);
});

test("the app's own pages may read and write", () => {
  const own = headers({ host: HOST, origin: `http://${HOST}`, "sec-fetch-site": "same-origin" });
  assert.equal(refusal("GET", own), null);
  assert.equal(refusal("POST", own), null);
});

test("typing an address in the browser may read, not write", () => {
  const typed = headers({ host: HOST, "sec-fetch-site": "none" });
  assert.equal(refusal("GET", typed), null);
  assert.notEqual(refusal("DELETE", typed), null);
});

test("other websites and other local ports are refused", () => {
  assert.notEqual(refusal("POST", headers({ host: HOST, origin: "https://evil.example" })), null);
  assert.notEqual(refusal("GET", headers({ host: HOST, "sec-fetch-site": "cross-site" })), null);
  // Another app's dev server, on another port of the same computer.
  assert.notEqual(
    refusal("POST", headers({ host: HOST, origin: "http://localhost:3000", "sec-fetch-site": "same-site" })),
    null,
  );
  assert.notEqual(refusal("GET", headers({ host: "rebound.example:3100" })), null);
});
