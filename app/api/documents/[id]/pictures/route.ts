import { getPictures } from "@/lib/documents.ts";
import { api, type IdContext } from "@/lib/guard.ts";

export const GET = api<IdContext>(async (_request, { params }) => Response.json(await getPictures((await params).id)));
