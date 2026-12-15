import type { UIMessage } from "ai";
import type { Ending, Quote } from "./chats.ts";

/** What travels with a chat message in the browser. Shared by the server and the pages. */
export type StudioMessage = UIMessage<{
  quote?: Quote;
  model?: string;
  /** The model that was asked, when it declined and another one answered. */
  insteadOf?: string;
  readPages?: number[];
  cost?: number | null;
  ending?: Ending;
}>;

/**
 * The answer in a message. Before looking something up the AI often writes a line such as "Let me
 * check chapter 3", so only what it wrote after its last lookup counts.
 */
export function answerText(parts: StudioMessage["parts"]): string {
  const textOf = (some: StudioMessage["parts"]) =>
    some
      .reduce((text, part, index) => {
        if (part.type !== "text" || !part.text) return text;
        // After a "custom" part, another model went on in the middle of the text.
        const goesOn = some[index - 1]?.type === "custom";
        return text + (text && !goesOn ? "\n\n" : "") + part.text;
      }, "")
      .trim();
  const lastLookup = parts.findLastIndex((part) => part.type.startsWith("tool-"));
  return textOf(parts.slice(lastLookup + 1)) || textOf(parts);
}
