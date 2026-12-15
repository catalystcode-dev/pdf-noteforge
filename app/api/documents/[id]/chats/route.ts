import { listChats } from "@/lib/chats.ts";
import { getDocument } from "@/lib/documents.ts";
import { api, type IdContext } from "@/lib/guard.ts";

export const GET = api<IdContext>(async (_request, { params }) => {
  const { id } = await params;
  getDocument(id);
  return Response.json({ chats: listChats(id) });
});
