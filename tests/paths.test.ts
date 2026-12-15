import assert from "node:assert/strict";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import { dataDir, dataPath } from "../lib/paths.ts";

const scratch = mkdtempSync(path.join(tmpdir(), "studio-test-"));
after(() => rmSync(scratch, { recursive: true, force: true }));

test("the data folder is the one that was named, and is made when it's missing", () => {
  process.env.STUDIO_DATA_DIR = path.join(scratch, "named", "deep");
  assert.equal(dataDir(), path.join(scratch, "named", "deep"));
  assert.ok(existsSync(path.join(scratch, "named", "deep")));
  assert.equal(dataPath("files", "abc"), path.join(scratch, "named", "deep", "files", "abc"));
});

test('"~" is the home folder of whoever runs the app, so one setting fits every computer', () => {
  process.env.HOME = path.join(scratch, "home");
  process.env.STUDIO_DATA_DIR = "~/pdf-noteforge-data";
  assert.equal(dataDir(), path.join(scratch, "home", "pdf-noteforge-data"));
});

test("a folder that can't be used says so, and names the setting", () => {
  writeFileSync(path.join(scratch, "a-file"), "");
  process.env.STUDIO_DATA_DIR = path.join(scratch, "a-file", "data");
  assert.throws(dataDir, /The data folder can't be used: .*a-file.*STUDIO_DATA_DIR/);
});

test('without a name, it\'s the folder "data" where the app runs', () => {
  delete process.env.STUDIO_DATA_DIR;
  process.chdir(scratch);
  assert.equal(dataDir(), path.join(process.cwd(), "data"));
  assert.ok(existsSync(path.join(scratch, "data")));
});
