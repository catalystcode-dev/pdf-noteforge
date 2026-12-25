"use client";

import type { MDXEditorMethods } from "@mdxeditor/editor";
import { Download, MessageSquareText, NotebookPen } from "lucide-react";
import dynamic from "next/dynamic";
import { useCallback, useRef, useState, type MouseEvent } from "react";
import { Group, Panel, Separator, type GroupImperativeHandle, type Layout } from "react-resizable-panels";
import { ChatDrawer, type ChatHandle, type ChatSetup } from "@/components/chat/ChatDrawer";
import { request } from "@/components/client";
import { pageOfClick } from "@/components/pageLinks";
import { Button, cx } from "@/components/ui";
import { useAutosave, type SaveState } from "@/components/useAutosave";
import { Tabs, ToolGroup, ToolLabel, TopBar, Workspace } from "@/components/workspace";
import type { DocumentInfo, Highlight, Notes } from "@/lib/documents.ts";
import type { Explanation } from "@/lib/explanations.ts";
import { besideFrom, panesFrom, type Beside, type Place, type Side } from "@/lib/last-view.ts";
import { quoteForNotes } from "@/lib/markdown.ts";
import { HighlightList } from "./HighlightList";
import { PdfPane, type PdfHandle, type Selected, type SelectionAction } from "./PdfPane";
import styles from "./Reader.module.css";
import { useLastView } from "./useLastView";

const NotesEditor = dynamic(() => import("./NotesEditor"), {
  ssr: false,
  loading: () => <p className={styles.loading}>Opening your notes…</p>,
});

type Props = {
  document: DocumentInfo;
  notes: Notes;
  highlights: Highlight[];
  explanations: Explanation[];
  chat: ChatSetup;
};

/** Sizes in percent. A closed pane is only hidden: what's in it stays. */
const layoutOf = ({ open, width }: Beside): Layout => ({ pdf: open ? 100 - width : 100, beside: open ? width : 0 });

export function Reader({ document, notes, highlights: savedHighlights, explanations, chat: chatSetup }: Props) {
  const pdf = useRef<PdfHandle>(null);
  const chat = useRef<ChatHandle>(null);
  const group = useRef<GroupImperativeHandle>(null);
  const editor = useRef<MDXEditorMethods>(null);
  const [highlights, setHighlights] = useState(savedHighlights);
  const [pdfSave, setPdfSave] = useState<SaveState>({ status: "saved" });
  const [start] = useState(() => besideFrom(document.lastView.panes));
  const [beside, setBeside] = useState(start);
  const [tab, setTab] = useState<"notes" | "highlights">("notes");

  const inPdf = useCallback(() => pdf.current?.view() ?? {}, []);
  const { changed: viewChanged, save: saveView } = useLastView(document.id, document.lastView, inPdf);

  const now = useRef(start);
  const change = useCallback(
    (next: Beside) => {
      now.current = next;
      setBeside(next);
      viewChanged({ panes: panesFrom(next) });
    },
    [viewChanged],
  );
  /**
   * Shows the notes or the chat beside the PDF, or neither. They take turns like tabs, in one pane
   * that keeps its width, so the PDF stays as it is.
   */
  const show = useCallback(
    (side: Side | null) => {
      const next = { ...now.current, side: side ?? now.current.side, open: side !== null };
      const resize = next.open !== now.current.open;
      change(next);
      if (resize) group.current?.setLayout(layoutOf(next));
    },
    [change],
  );
  const shows = (side: Side) => beside.open && beside.side === side;

  const text = useRef(notes.text);
  const notesRevision = useRef(notes.revision);
  const saveNotes = useCallback(async () => {
    const saved = await request<{ revision: number }>(`/api/documents/${document.id}/notes`, {
      method: "PUT",
      json: { text: text.current, revision: notesRevision.current },
    });
    notesRevision.current = saved.revision;
  }, [document.id]);
  const { state: notesSave, changed: notesChanged, flush: flushNotes } = useAutosave(saveNotes);

  const onNotes = useCallback(
    (markdown: string) => {
      text.current = markdown;
      notesChanged();
    },
    [notesChanged],
  );

  /** `reveal`: switches to the notes. From the chat, it doesn't: the answer gets a tick there instead. */
  const addToNotes = useCallback(
    (markdown: string, reveal = true) => {
      const next = [text.current.trimEnd(), markdown].filter(Boolean).join("\n\n") + "\n";
      onNotes(next);
      editor.current?.setMarkdown(next);
      if (reveal) {
        show("notes");
        setTab("notes");
      }
      // Once the new text is drawn, show it: now, or when the notes are shown next.
      requestAnimationFrame(() => {
        const box = window.document.querySelector(`.${styles.notesBody} .mdxeditor-root-contenteditable`);
        box?.scrollTo({ top: box.scrollHeight, behavior: reveal ? "smooth" : "instant" });
      });
    },
    [onNotes, show],
  );

  const onSelection = useCallback(
    (action: SelectionAction, selected: Selected) => {
      if (action === "note") {
        addToNotes(quoteForNotes({ text: selected.text, page: selected.pages[0] ?? 1 }));
        return;
      }
      show("chat");
      chat.current?.act(action, selected);
    },
    [addToNotes, show],
  );

  const goToPage = useCallback((page: number) => pdf.current?.goToPage(page), []);
  const currentPage = useCallback(() => pdf.current?.currentPage() ?? 1, []);

  /** Every chat keeps its own place in the PDF. `place` is where this one was left. */
  const onChat = useCallback(
    (id: string, place?: Place | null) => {
      saveView(); // Until now, the place belonged to the chat before.
      viewChanged({ chat: id });
      if (place) pdf.current?.goToPlace(place);
    },
    [saveView, viewChanged],
  );

  /** `[Page 3](#page-3)` in the notes jumps to that page of the PDF. */
  const followPageLink = useCallback((event: MouseEvent) => {
    const page = pageOfClick(event);
    if (!page) return;
    event.preventDefault();
    event.stopPropagation();
    pdf.current?.goToPage(page);
  }, []);

  return (
    <Workspace>
      <TopBar
        back={{ href: "/", label: "Back to your PDFs" }}
        title={document.title}
        saves={[
          { name: "Highlights", state: pdfSave, retry: () => void pdf.current?.flush() },
          { name: "Notes", state: notesSave, retry: () => void flushNotes() },
        ]}
      >
        <Button
          small
          look="quiet"
          onClick={async () => {
            await pdf.current?.flush();
            window.location.assign(`/api/documents/${document.id}/file?download`);
          }}
        >
          <Download size={15} aria-hidden />
          <ToolLabel>PDF with highlights</ToolLabel>
        </Button>
        {/* Like tabs: one of them beside the PDF. The one that's shown hides it again. */}
        <ToolGroup label="Beside the PDF">
          <Button small aria-pressed={shows("notes")} onClick={() => show(shows("notes") ? null : "notes")}>
            <NotebookPen size={15} aria-hidden />
            <ToolLabel>Notes</ToolLabel>
          </Button>
          <Button small aria-pressed={shows("chat")} onClick={() => show(shows("chat") ? null : "chat")}>
            <MessageSquareText size={15} aria-hidden />
            <ToolLabel>Ask AI</ToolLabel>
          </Button>
        </ToolGroup>
      </TopBar>

      <Group
        id="reader"
        orientation="horizontal"
        className={styles.panes}
        // The strip to drag the last pane sticks out. With `hidden`, the whole reader could shift by it.
        style={{ overflow: "clip" }}
        groupRef={group}
        defaultLayout={layoutOf(start)}
        onLayoutChanged={(layout) => {
          // Dragging the pane shut closes it too, and dragging it open shows what was there last.
          const width = layout.beside ?? 0;
          change({ ...now.current, open: width > 0, width: width > 0 ? width : now.current.width });
        }}
      >
        <Panel id="pdf" minSize={300}>
          <PdfPane
            ref={pdf}
            documentId={document.id}
            revision={document.revision}
            start={document.lastView}
            explanations={explanations}
            onSelection={onSelection}
            onHighlights={setHighlights}
            onSaveState={setPdfSave}
            onMove={viewChanged}
          />
        </Panel>
        <Separator className={cx(styles.separator, !beside.open && styles.closed)} />
        <Panel id="beside" minSize={300} collapsible>
          <div className={styles.beside}>
            <section
              className={cx(styles.notes, styles.layer, beside.side !== "notes" && styles.away)}
              aria-label="Notes and highlights"
              inert={!shows("notes")}
            >
              <Tabs
                tabs={[
                  { id: "notes", label: "Notes" },
                  { id: "highlights", label: "Highlights", count: highlights.length },
                ]}
                current={tab}
                onChange={setTab}
              />
              {/* Hidden, not removed: the editor keeps its undo history and cursor. */}
              <div className={cx(styles.notesBody, tab !== "notes" && styles.hidden)} onClickCapture={followPageLink}>
                <NotesEditor markdown={notes.text} onChange={onNotes} editorRef={editor} />
              </div>
              {tab === "highlights" && (
                <div className={styles.notesBody}>
                  <HighlightList
                    highlights={highlights}
                    onGoTo={goToPage}
                    onAddToNotes={(chosen) => addToNotes(chosen.map(quoteForNotes).join("\n\n"))}
                  />
                </div>
              )}
            </section>
            <div className={cx(styles.layer, beside.side !== "chat" && styles.away)} inert={!shows("chat")}>
              <ChatDrawer
                ref={chat}
                document={document}
                setup={chatSetup}
                onClose={() => show(null)}
                onOpen={onChat}
                currentPage={currentPage}
                onGoToPage={goToPage}
                saveNotes={flushNotes}
                onAddToNotes={(markdown) => addToNotes(markdown, false)}
              />
            </div>
          </div>
        </Panel>
      </Group>
    </Workspace>
  );
}
