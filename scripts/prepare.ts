/**
 * Installs the packages and builds the app, each only when what is there doesn't fit.
 *
 * A folder copied from another computer brings its installed packages and its build along, and
 * both were made for that computer. The dates of files can't show that, because a copy changes
 * them. So the packages and the build each carry a note that says what they were made from, and
 * they are made again when the note doesn't fit.
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

/** The kind of computer, such as "darwin-arm64" or "linux-x64". Some packages exist once for each kind. */
const COMPUTER = `${process.platform}-${process.arch}`;

/** What the build is made from, besides the packages: these folders, and these files next to them. */
const SOURCE_FOLDERS = ["app", "components", "lib", "public"];
const SOURCE_FILE = /\.(ts|tsx|json)$/;
/** Next.js writes this one itself, differently for `npm run dev` and for a build. */
const WRITTEN_BY_NEXT = "next-env.d.ts";

const packagesNote = (root: string) => path.join(root, "node_modules", ".installed-for");
const buildNote = (root: string) => path.join(root, ".next", "BUILT_FROM");

function hashOf(...parts: (string | Uint8Array)[]): string {
  const hash = createHash("sha256");
  for (const part of parts) hash.update(part).update("\0");
  return hash.digest("hex");
}

function noteIn(file: string): string {
  try {
    return readFileSync(file, "utf8").trim();
  } catch {
    return "";
  }
}

/** What the packages have to be installed for: this kind of computer, and this exact list of packages. */
const packagesFor = (root: string) => `${COMPUTER} ${hashOf(readFileSync(path.join(root, "package-lock.json")))}`;

/** One code for: these exact files, in this folder, on this kind of computer. */
function buildFrom(root: string): string {
  const beside = readdirSync(root, { withFileTypes: true })
    .filter((entry) => entry.isFile() && SOURCE_FILE.test(entry.name) && entry.name !== WRITTEN_BY_NEXT)
    .map((entry) => entry.name);
  const files = [...beside, ...SOURCE_FOLDERS.flatMap((folder) => filesIn(root, folder))].sort();
  return hashOf(COMPUTER, root, ...files.flatMap((file) => [file, readFileSync(path.join(root, file))]));
}

/** Every file in a folder, named from the app's folder. Hidden files, such as the Mac's .DS_Store, don't count. */
function filesIn(root: string, folder: string): string[] {
  if (!existsSync(path.join(root, folder))) return [];
  return readdirSync(path.join(root, folder), { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => path.relative(root, path.join(entry.parentPath, entry.name)).split(path.sep).join("/"))
    .filter((name) => !name.split("/").some((part) => part.startsWith(".")));
}

export const packagesFit = (root: string) => noteIn(packagesNote(root)) === packagesFor(root);

export const buildFits = (root: string) =>
  existsSync(path.join(root, ".next", "BUILD_ID")) && noteIn(buildNote(root)) === buildFrom(root);

/** To call right after the packages were installed. */
export const notePackages = (root: string) => writeFileSync(packagesNote(root), `${packagesFor(root)}\n`);

/** To call right after the app was built. */
export const noteBuild = (root: string) => writeFileSync(buildNote(root), `${buildFrom(root)}\n`);

export function prepare(root: string): void {
  const npm = (...args: string[]) => {
    const { status } = spawnSync("npm", args, { cwd: root, stdio: "inherit" });
    if (status !== 0) process.exit(status ?? 1);
  };
  if (!packagesFit(root)) {
    console.log("📦 Installing…");
    npm("ci", "--no-audit", "--no-fund");
    notePackages(root);
  }
  if (!buildFits(root)) {
    console.log("🔨 Building…");
    rmSync(buildNote(root), { force: true });
    npm("run", "build");
    noteBuild(root);
  }
}
