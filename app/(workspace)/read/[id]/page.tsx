import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Reader } from "@/components/reader/Reader";
import { WHOLE_TEXT_CHARS } from "@/lib/ai/context.ts";
import { listChats } from "@/lib/chats.ts";
import { getDocument, getNotes, listExplanations, listHighlights, markOpened } from "@/lib/documents.ts";
import { UserError } from "@/lib/errors.ts";
import { getSettings, readyProviders } from "@/lib/settings.ts";

type Props = { params: Promise<{ id: string }> };

function find(id: string) {
  try {
    return getDocument(id);
  } catch (error) {
    if (error instanceof UserError) notFound();
    throw error;
  }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: find((await params).id).title };
}

export default async function ReadPage({ params }: Props) {
  const { id } = await params;
  const document = find(id);
  markOpened(id);
  const settings = getSettings();
  const chats = listChats(id);
  const { chat: lastChat = chats[0]?.id } = document.lastView;
  return (
    <Reader
      document={document}
      notes={getNotes(id)}
      highlights={listHighlights(id)}
      explanations={listExplanations(id)}
      chat={{
        chats,
        open: chats.find((chat) => chat.id === lastChat)?.id ?? null,
        model: settings.chatModel,
        moreModels: settings.moreModels,
        ready: readyProviders(),
        translateTo: settings.translateTo,
        wholeTextChars: WHOLE_TEXT_CHARS,
      }}
    />
  );
}
