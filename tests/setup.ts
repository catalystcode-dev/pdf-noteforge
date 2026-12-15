import { mkdtempSync, rmSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { closeDatabase } from "../lib/db.ts";
import { closeEngine } from "../lib/pdf.ts";

/** Gives a test file its own empty data folder, so tests never touch real notes or keys. */
export function temporaryData(): { dir: string; cleanUp: () => Promise<void> } {
  const dir = mkdtempSync(path.join(tmpdir(), "studio-test-"));
  process.env.STUDIO_DATA_DIR = dir;
  return {
    dir,
    async cleanUp() {
      closeDatabase();
      await closeEngine();
      rmSync(dir, { recursive: true, force: true });
    },
  };
}

export const samplePdf = async () =>
  new Uint8Array(await readFile(path.join(import.meta.dirname, "files", "sample.pdf")));

export const streamOf = (bytes: Uint8Array) => new Blob([bytes as Uint8Array<ArrayBuffer>]).stream();
