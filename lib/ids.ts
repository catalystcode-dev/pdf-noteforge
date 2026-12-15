import { UserError } from "./errors.ts";

const ALPHABET = "0123456789abcdefghjkmnpqrstvwxyz";

/**
 * A short random id, safe to use in a URL and as a folder name. It works in the app and in the
 * browser, where a page names something new before the app knows about it, such as a chat.
 */
export function newId(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(12)), (byte) => ALPHABET[byte % 32]).join("");
}

/** Ids come from the URL and become folder names, so anything else is refused. */
export function checkId(id: string): string {
  if (!/^[0-9a-z]{12}$/.test(id)) throw new UserError("That address is not valid.", 404);
  return id;
}
