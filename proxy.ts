import { NextResponse, type NextRequest } from "next/server";
import { APP_HOST, hostName } from "./lib/hosts.ts";

/** The computer's other name. Whoever comes by it is sent on to the app's own one. */
const OTHER_NAME = "localhost";

/** Pages answer only under the app's own name on this computer. API routes do their own, stricter check. */
export function proxy(request: NextRequest) {
  const host = request.headers.get("host");
  const name = hostName(host);
  if (name === APP_HOST) return NextResponse.next();
  if (name !== OTHER_NAME) return new NextResponse("This app only answers on this computer.", { status: 403 });
  const { pathname, search } = request.nextUrl;
  // Not a redirect: for Next.js both names are the same, so it would send the browser back here.
  return new NextResponse(null, { headers: { refresh: `0; url=http://${host!.toLowerCase().replace(name, APP_HOST)}${pathname}${search}` } });
}

// Not on /api: a proxy copies the request into memory and cuts it at 10 MB, which would break
// PDF uploads.
export const config = { matcher: "/((?!api/|_next/static/).*)" };
