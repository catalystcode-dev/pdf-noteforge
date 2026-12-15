import assert from "node:assert/strict";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import { buildFits, noteBuild, notePackages, packagesFit } from "../scripts/prepare.ts";

const scratch = mkdtempSync(path.join(tmpdir(), "studio-test-"));
after(() => rmSync(scratch, { recursive: true, force: true }));

/** A small app folder as `./start.sh` leaves it: installed and built. */
function startedApp(name: string) {
  const root = path.join(scratch, name);
  const write = (file: string, text: string) => {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    writeFileSync(path.join(root, file), text);
  };
  write("package.json", "{}");
  write("package-lock.json", '{"lockfileVersion":3}');
  write("next.config.ts", "export default {};");
  write("app/page.tsx", "export default () => null;");
  write("lib/deep/inside.ts", "export const one = 1;");
  write("node_modules/next/package.json", "{}");
  write(".next/BUILD_ID", "abc");
  notePackages(root);
  noteBuild(root);
  return { root, write };
}

test("nothing is made again while the app stays as it is", () => {
  const { root, write } = startedApp("same");
  assert.ok(packagesFit(root) && buildFits(root));

  // A copy gives every file a new date. Files the computer or Next.js adds by itself don't count either.
  const later = new Date(Date.now() + 60_000);
  for (const file of ["app/page.tsx", "package-lock.json"]) utimesSync(path.join(root, file), later, later);
  write("app/.DS_Store", "");
  write("next-env.d.ts", "");
  assert.ok(packagesFit(root) && buildFits(root));
});

test("a change to the app is built, and a change to the packages is installed and built", () => {
  const { root, write } = startedApp("changed");
  write("lib/deep/inside.ts", "export const one = 2;");
  assert.ok(packagesFit(root) && !buildFits(root));

  noteBuild(root);
  write("components/New.tsx", "export const New = () => null;");
  assert.ok(!buildFits(root));

  noteBuild(root);
  write("package-lock.json", '{"lockfileVersion":3,"packages":{}}');
  assert.ok(!packagesFit(root) && !buildFits(root));
});

test("a copy in another folder is built again there", () => {
  const { root } = startedApp("here");
  const copy = path.join(scratch, "there");
  cpSync(root, copy, { recursive: true });
  assert.ok(packagesFit(copy) && !buildFits(copy));
});

test("packages from another kind of computer are installed again", () => {
  const { root } = startedApp("from-elsewhere");
  const note = path.join(root, "node_modules", ".installed-for");
  writeFileSync(note, readFileSync(note, "utf8").replace(`${process.platform}-${process.arch}`, "another-kind"));
  assert.ok(!packagesFit(root));
});

test("a build that didn't finish doesn't count", () => {
  const { root } = startedApp("half");
  rmSync(path.join(root, ".next", "BUILD_ID"));
  assert.ok(!buildFits(root));

  const fresh = path.join(scratch, "fresh");
  mkdirSync(fresh);
  writeFileSync(path.join(fresh, "package-lock.json"), "{}");
  assert.ok(!packagesFit(fresh) && !buildFits(fresh));
});
