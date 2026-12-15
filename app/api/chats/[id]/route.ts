import { z } from "zod";
import { deleteChat, getChat, listMessages, renameChat } from "@/lib/chats.ts";
import { api, type IdContext } from "@/lib/guard.ts";
import { readJson } from "@/lib/http.ts";

export const GET = api<IdContext>(async (_request, { params }) => {
  const { id } = await params;
  return Response.json({ chat: getChat(id), messages: listMessages(id) });
});

export const PATCH = api<IdContext>(async (request, { params }) => {
  const { id } = await params;
  renameChat(id, (await readJson(request, z.object({ title: z.string() }))).title);
  return Response.json({ chat: getChat(id) });
});

export const DELETE = api<IdContext>(async (_request, { params }) => {
  deleteChat((await params).id);
  return new Response(null, { status: 204 });
});
