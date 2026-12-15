import { z } from "zod";

/** A spot in a PDF to come back to. */
const PlaceSchema = z.object({
  page: z.number().int().min(1),
  /** The point at the top left corner, and the zoom, the way the viewer describes them. */
  viewpoint: z
    .object({
      anchor: z.object({ pageIndex: z.number().int().min(0), fractionX: z.number(), fractionY: z.number() }),
      zoom: z.union([
        z.object({ mode: z.enum(["automatic", "fit-page", "fit-width", "fit-all"]) }),
        z.object({ level: z.number().positive() }),
        z.object({ pageWidth: z.number().positive() }),
        z.object({ pageHeight: z.number().positive() }),
      ]),
    })
    .optional(),
});

/** How the reader was left, so a PDF opens the same way next time. */
export const LastViewSchema = z.object({
  place: PlaceSchema.optional(),
  /** One page or two, sideways scrolling, rotation. */
  display: z
    .object({
      flow: z.enum(["continuous", "paged"]),
      layout: z.enum(["vertical", "horizontal", "grid"]),
      spread: z.enum(["none", "odd", "even"]),
      viewRotation: z.union([z.literal(0), z.literal(90), z.literal(180), z.literal(270)]),
    })
    .optional(),
  /** The chat that was open. If it's not in the list of chats, it was a new one without questions. */
  chat: z.string().max(40).optional(),
  /** How wide each pane is, in percent; 0 is closed. */
  panes: z.object({ pdf: z.number(), notes: z.number(), chat: z.number() }).optional(),
});

export type Place = z.infer<typeof PlaceSchema>;
export type LastView = z.infer<typeof LastViewSchema>;

/** Beside the PDF: the notes or the chat, one at a time like tabs, in one pane with its own width. */
export type Side = "notes" | "chat";
export type Beside = { side: Side; open: boolean; width: number };

/** How wide that pane is the first time, in percent. */
export const BESIDE_WIDTH = 40;

/** What the saved panes mean. The notes and the chat used to be open side by side; then it's the notes. */
export function besideFrom(panes: LastView["panes"]): Beside {
  const notes = panes?.notes ?? 0;
  const chat = panes?.chat ?? 0;
  if (!panes || (notes > 0 && chat > 0)) return { side: "notes", open: true, width: BESIDE_WIDTH };
  if (chat > 0) return { side: "chat", open: true, width: chat };
  return { side: "notes", open: notes > 0, width: notes > 0 ? notes : BESIDE_WIDTH };
}

/** And back, to be saved. */
export function panesFrom({ side, open, width }: Beside): NonNullable<LastView["panes"]> {
  const shown = open ? width : 0;
  return { pdf: 100 - shown, notes: side === "notes" ? shown : 0, chat: side === "chat" ? shown : 0 };
}
