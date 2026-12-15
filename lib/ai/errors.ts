import { APICallError, RetryError } from "ai";
import { UserError } from "../errors.ts";
import { PROVIDERS, type ProviderId } from "./models.ts";

/** Says in plain words why an AI request failed and what to do about it. */
export function explainAiError(error: unknown, provider: ProviderId): string {
  if (error instanceof UserError) return error.message;
  const cause = RetryError.isInstance(error) ? error.lastError : error;
  const { name, assistant, billingPage, room } = PROVIDERS[provider];

  if (!APICallError.isInstance(cause)) {
    console.error(cause);
    const message = cause instanceof Error ? cause.message : String(cause);
    if (/fetch failed|network|ECONN|ENOTFOUND|socket|terminated/i.test(message)) {
      return `The connection to ${name} was lost. Check your internet and try again.`;
    }
    return `${assistant} stopped with a problem: ${shorten(message)}`;
  }

  const said = `${cause.message} ${cause.responseBody ?? ""}`;
  const status = cause.statusCode;
  if (!status) return `Could not reach ${name}. Check your internet and try again.`;
  // A rate limit can come with a link to the billing page, which is no reason to ask for money.
  const limited = /rate.limit|request too large/i.test(said);
  if (room && (limited || status === 429 || status === 413)) {
    return status === 413
      ? `That is more text than ${name}'s free plan takes at once. Ask a shorter question or select less text.`
      : `You reached the limit of ${name}'s free plan for now: a few pages a minute, and about 100 questions a day. Wait a minute and try again, or choose another model.`;
  }
  if (/credit balance|insufficient_quota|billing|exceeded your current quota/i.test(said) && !/free_tier/i.test(said) && !limited) {
    return `Your ${name} account has no credit left for this. Add some here, then try again: ${billingPage}`;
  }
  if (status === 401 || /api[_ ]key[_ ](not valid|invalid)|invalid[_ ]api[_ ]key|API_KEY_INVALID/i.test(said)) {
    return `${name} did not accept your API key. Check it in Settings.`;
  }
  if (status === 403) return `Your ${name} key is not allowed to do this: ${shorten(cause.message)}`;
  if (status === 404) return `Your ${name} account can't use this model. Choose another one.`;
  if (status === 429) return `You reached ${name}'s limit for now. Wait a little and try again, or choose another model.`;
  if (status === 413 || /too long|too large|context (length|window)|maximum context|token count.*exceeds|too many (tokens|pages)/i.test(said)) {
    return "That is too much text for one question. Let the AI read only the best pages, or start a new chat.";
  }
  if (status >= 500) return `${name} is busy or having problems. Try again in a minute.`;
  return `${name} refused the request: ${shorten(cause.message)}`;
}

const shorten = (text: string) => (text.length > 300 ? `${text.slice(0, 300)}…` : text);
