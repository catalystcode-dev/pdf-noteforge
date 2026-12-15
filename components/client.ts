"use client";

/** What a page says when the app itself can't be reached. */
export const NOT_ANSWERING = "The app is not answering. Check that it is still running in the terminal.";

/** Calls one of the app's own routes. A refused request throws the server's plain message. */
export async function request<T = unknown>(url: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const { json, ...rest } = init;
  let response: Response;
  try {
    response = await fetch(url, {
      ...rest,
      ...(json === undefined
        ? {}
        : { body: JSON.stringify(json), headers: { "content-type": "application/json", ...rest.headers } }),
    });
  } catch (error) {
    if ((error as Error).name === "AbortError") throw error;
    throw new Error(NOT_ANSWERING);
  }
  if (response.status === 204) return undefined as T;
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    throw Object.assign(new Error(body?.error ?? `The request failed (${response.status}).`), {
      status: response.status,
    });
  }
  return body as T;
}

export const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));
