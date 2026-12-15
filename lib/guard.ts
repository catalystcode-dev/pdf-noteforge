import { UserError } from "./errors.ts";
import { APP_HOST, hostName } from "./hosts.ts";

/**
 * The app has no login, because only this computer can reach it. A website open in the
 * same browser could still try to send it requests, so every request is checked:
 *
 * - The address must be the app's own (stops "DNS rebinding", where another site's name is
 *   pointed at 127.0.0.1).
 * - The request must come from the app's own pages, not from another site or another local port.
 */

/** Why a request is refused, or `null` when it's fine. */
export function refusal(method: string, headers: Headers): string | null {
  const host = headers.get("host");
  if (hostName(host) !== APP_HOST) return "This app only answers on this computer.";

  const site = headers.get("sec-fetch-site");
  const reading = method === "GET" || method === "HEAD";
  if (site && site !== "same-origin" && !(reading && site === "none")) {
    return "This request came from another website, so it was blocked.";
  }

  const origin = headers.get("origin");
  if (origin && origin !== `http://${host}`) {
    return "This request came from another website, so it was blocked.";
  }
  return null;
}

type Handler<Context> = (request: Request, context: Context) => Promise<Response> | Response;

/** Wraps every API route: checks where the request came from, and turns errors into plain messages. */
export function api<Context = unknown>(handler: Handler<Context>): Handler<Context> {
  return async (request, context) => {
    const refused = refusal(request.method, request.headers);
    if (refused) return Response.json({ error: refused }, { status: 403 });
    try {
      return await handler(request, context);
    } catch (error) {
      if (error instanceof UserError) {
        return Response.json({ error: error.message }, { status: error.status });
      }
      console.error(error);
      return Response.json(
        { error: "Something went wrong inside the app. The terminal shows the details." },
        { status: 500 },
      );
    }
  };
}

/** The context of a route with one `[id]` in its path. */
export type IdContext = { params: Promise<{ id: string }> };
