/** Text from a PDF as plain words in Markdown: nothing in it turns into formatting or tags. */
export function escapeMarkdown(text: string): string {
  return text
    .replace(/[\\`*_{}[\]<>|~$&]/g, "\\$&")
    .replace(/^(\s*)([#+-])(?=\s|$|[#-])/gm, "$1\\$2")
    .replace(/^(\s*\d{1,9})([.)])(?=\s|$)/gm, "$1\\$2");
}

/** Whether lines copied from a PDF look like program code, whose line breaks matter. */
export function looksLikeCode(text: string): boolean {
  const lines = text.split("\n").map((line) => line.trim()).filter(Boolean);
  if (lines.length < 2) return false;
  const codeLines = lines.filter(
    (line) =>
      /[;{}]$|^[})\]]|^(\/\/|#include\b|\/\*)|\)\s*(->.*)?[{:]$/.test(line) ||
      /^(let|const|var|fn|pub|use|impl|struct|enum|def|class|import|from|return|if|for|while|match|function|public|private|int|void|auto|std::)\b.*[;:{(=]/.test(line),
  );
  return codeLines.length / lines.length >= 0.5;
}

/** A fence longer than any run of backticks inside, so the code can't end it early. */
export function codeFence(code: string, language = ""): string {
  const longest = Math.max(0, ...(code.match(/`+/g) ?? []).map((run) => run.length));
  const fence = "`".repeat(Math.max(3, longest + 1));
  return `${fence}${language}\n${code.replace(/\s+$/, "")}\n${fence}`;
}

/** The address of a page of the PDF, in the notes and in the chat. Whoever shows such a link jumps to the page. */
export const pageHref = (page: number | string) => `#page-${page}`;

/** The page that an address like that leads to, or `null` for any other address. */
export function pageOfHref(href: string | null | undefined): number | null {
  const page = Number(href?.match(/^#page-(\d+)$/)?.[1]);
  return page >= 1 ? page : null;
}

const pageLink = (page: number) => `[Page ${page}](${pageHref(page)})`;

/** A piece of the PDF for the notes: the quote, what was written about it, and a link to its page. */
export function quoteForNotes(quote: { text: string; page: number; comment?: string }): string {
  const parts: string[] = [];
  if (quote.text) {
    parts.push(
      looksLikeCode(quote.text)
        ? `${codeFence(quote.text)}\n\n${pageLink(quote.page)}`
        : `> ${escapeMarkdown(oneLine(quote.text))} ${pageLink(quote.page)}`,
    );
  }
  if (quote.comment) {
    const comment = escapeMarkdown(quote.comment.trim());
    parts.push(quote.text ? comment : `${comment} ${pageLink(quote.page)}`);
  }
  return parts.join("\n\n");
}

/** Printed lines as one line, with words split at a line's end put back together. */
export function oneLine(text: string): string {
  return text
    .replace(/­\s*\n?\s*/g, "")
    .replace(/(\p{Ll})-\s*\n\s*(\p{Ll})/gu, "$1$2")
    .replace(/\s+/g, " ")
    .trim();
}
