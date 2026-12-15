/**
 * What start.sh asks before it starts the app. The answers are worked out here, in Node, so they
 * are the same on a Mac and on Linux.
 */
import { setTimeout as sleep } from "node:timers/promises";
import { prepare } from "./prepare.ts";

const APP_NAME = "PDF Noteforge";

/** Who answers at the address: this app, another program, or nothing. */
async function whoAnswers(url: string, patience: number): Promise<"app" | "other" | "nothing"> {
  try {
    const page = await fetch(url, { signal: AbortSignal.timeout(patience) });
    return (await page.text()).includes(APP_NAME) ? "app" : "other";
  } catch {
    return "nothing";
  }
}

function isRunning(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    // "Not allowed" still means that it's there.
    return (error as NodeJS.ErrnoException).code === "EPERM";
  }
}

/** Waits until the app answers. Gives up after half a minute, or when the process that starts it is gone. */
async function appeared(url: string, starter: number): Promise<boolean> {
  for (let tries = 0; tries < 60 && isRunning(starter); tries++) {
    if ((await whoAnswers(url, 2000)) === "app") return true;
    await sleep(500);
  }
  return false;
}

const [question, url = "", starter = ""] = process.argv.slice(2);
if (question === "answers") console.log(await whoAnswers(url, 5000));
else if (question === "prepare") prepare(process.cwd());
else if (question === "wait") process.exitCode = (await appeared(url, Number(starter))) ? 0 : 1;
else throw new Error(`start.ts doesn't know "${question}". It knows: answers, prepare, wait.`);
