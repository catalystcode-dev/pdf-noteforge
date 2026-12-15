import { mkdirSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";

/**
 * Where PDFs, notes, chats and keys are kept: the folder "data" of the app, or the one that
 * STUDIO_DATA_DIR names. It's worked out while the app runs, so a copy of the app on another
 * computer uses its own folder there.
 */
export function dataDir(): string {
  const chosen = process.env.STUDIO_DATA_DIR?.trim();
  const dir = chosen
    ? path.resolve(/* turbopackIgnore: true */ fromHome(chosen))
    : path.join(/* turbopackIgnore: true */ process.cwd(), "data");
  try {
    mkdirSync(dir, { recursive: true, mode: 0o700 });
  } catch (cause) {
    const hint = chosen ? " Check STUDIO_DATA_DIR in .env.local: it may name a folder of another computer." : "";
    throw new Error(`The data folder can't be used: ${dir}.${hint}`, { cause });
  }
  return dir;
}

/** "~/notes" is "notes" in the home folder of whoever runs the app. */
const fromHome = (dir: string) =>
  dir === "~" || dir.startsWith("~/") ? path.join(/* turbopackIgnore: true */ homedir(), dir.slice(1)) : dir;

export function dataPath(...parts: string[]): string {
  return path.join(dataDir(), ...parts);
}
