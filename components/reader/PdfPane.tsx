"use client";

import { PDFViewer, type Viewer, type ViewerConfig } from "@embedpdf/viewer-react";
import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, type Ref } from "react";
import { request } from "@/components/client";
import { useAutosave, type SaveState } from "@/components/useAutosave";
import type { Highlight } from "@/lib/documents.ts";
import { HIGHLIGHT_COLORS } from "@/lib/highlight-colors.ts";
import type { LastView, Place } from "@/lib/last-view.ts";
import styles from "./PdfPane.module.css";
import { DARK_PAGES, useDarkPages } from "./useDarkPages";

/** Text the reader selected, and the pages it's on (counted from 1). */
export type Selected = { text: string; pages: number[] };
export type SelectionAction = "explain" | "translate" | "ask" | "note";

type Actions = { onSelection: (action: SelectionAction, selected: Selected) => void };

const CIRCLE = "M12 4a8 8 0 1 0 0 16a8 8 0 0 0 0-16z";

const SELECTION_ACTIONS: { action: SelectionAction; label: string; icon: string[] }[] = [
  {
    action: "explain",
    label: "Explain",
    icon: ["M9 18h6", "M10 21h4", "M12 3a6 6 0 0 0-3.6 10.8c.6.5 1.1 1.2 1.1 2.2h5c0-1 .5-1.7 1.1-2.2A6 6 0 0 0 12 3z"],
  },
  { action: "translate", label: "Translate", icon: ["M5 8l6 6", "M4 14l6-6 2-3", "M2 5h12", "M7 2h1", "M22 22l-5-10-5 10", "M14 18h6"] },
  { action: "ask", label: "Ask AI", icon: ["M7.9 20A9 9 0 1 0 4 16.1L2 22z"] },
  { action: "note", label: "Add to notes", icon: ["M12 20h9", "M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4z"] },
];

/** The bar over selected text only draws icons. This shows the words for our own actions instead. */
const WORDS = SELECTION_ACTIONS.map(({ label }) => {
  const button = `[part~="toolbar-selection"] > button[aria-label="${label}"]`;
  return `${button} > svg { display: none } ${button}::after { content: "${label}"; padding: 0 2px; font-size: 13px; font-weight: 600; white-space: nowrap }`;
}).join("\n");

/** Pages fit the pane, so there's nothing to scroll sideways. After zooming in by hand, a trackpad or the hand tool does it. */
const NO_SIDEWAYS_BAR = '[data-embedpdf-scrollbar][aria-orientation="horizontal"] { display: none }';

/** The viewer keeps the app's styles out, so ours go inside. Not as an adopted sheet: with a new theme, the viewer drops those. */
function addStyles(inside: ShadowRoot) {
  const style = document.createElement("style");
  style.textContent = [WORDS, NO_SIDEWAYS_BAR, DARK_PAGES].join("\n");
  inside.append(style);
}

const selectionCommand = ({ action, label }: (typeof SELECTION_ACTIONS)[number]): NonNullable<ViewerConfig<Actions>["commands"]>[number] => ({
  id: `studio:${action}`,
  icon: `studio-${action}`,
  label,
  enabled: ({ get }) => get("selection").hasSelection(),
  run: async ({ get, viewer, appState }) => {
    const selection = get("selection");
    const pages = selection.listSelectedPages().map((page) => viewer.documents.getPageIndex(page) + 1);
    const text = await selection.readText();
    if (text.trim()) appState.onSelection(action, { text, pages });
    selection.clear();
  },
});

const CONFIG: ViewerConfig<Actions> = {
  locale: "en",
  features: {
    // Reading and marking only. Filling forms and signing belong in a PDF app.
    forms: false,
    signatures: false,
    stamps: false,
    attachments: false,
    pages: false,
    "outline.editing": false,
    "documents.open": false,
    "documents.tabs": false,
    "documents.download": false,
  },
  plugins: {
    annotation: {
      tools: [
        { id: "highlight", defaults: { color: HIGHLIGHT_COLORS[0].color } },
        ...HIGHLIGHT_COLORS.slice(1).map(({ tool, color, name, meaning }) => ({
          id: tool,
          extends: "highlight" as const,
          defaults: { color },
          meta: { label: `${name}: ${meaning}` },
        })),
      ],
    },
    // Every page is as wide as the pane, up to a margin of 8px, also when the PDF has pages of different sizes.
    stage: { scrollChaining: false, zoom: { mode: "fit-width" }, sizing: "uniform", padding: 8, responsive: [] },
  },
  icons: {
    "studio-dot": [{ d: CIRCLE, fill: "primary", stroke: "primary" }],
    ...Object.fromEntries(SELECTION_ACTIONS.map(({ action, icon }) => [`studio-${action}`, icon])),
  },
  commands: [
    ...HIGHLIGHT_COLORS.map(({ tool, color, name, meaning }) => ({
      id: `studio:${tool}`,
      label: `${name}: ${meaning}`,
      icon: "studio-dot",
      iconAccent: () => ({ primary: color }),
      enabled: ({ get }: { get: Viewer["get"] }) => get("selection").hasSelection(),
      run: ({ get }: { get: Viewer["get"] }) => get("annotation").createFromSelection(tool),
    })),
    ...SELECTION_ACTIONS.map(selectionCommand),
  ],
  layout: (layout) =>
    layout.addBar("selection", {
      place: { at: "selection" },
      start: [
        HIGHLIGHT_COLORS.map(({ tool }) => `studio:${tool}`),
        ["selection:underline", "selection:strikeout", "selection:copy"],
        SELECTION_ACTIONS.map(({ action }) => `studio:${action}`),
      ],
    }),
};

/** The settings to start with, so the PDF opens the way it was left. */
const configFor = ({ place, display }: LastView): ViewerConfig<Actions> => ({
  ...CONFIG,
  plugins: {
    ...CONFIG.plugins,
    // Many PDFs say themselves at which page to open. That's only for the first time, and it goes there at once.
    stage: { ...CONFIG.plugins?.stage, ...display, scrollBehavior: place ? "smooth" : "instant" },
    actions: { openSequence: place ? "off" : "auto" },
  },
});

/** Makes the pages as wide as the pane. The spot stays the same. */
function fitWidth(viewer: Viewer) {
  const stage = viewer.get("stage");
  const viewpoint = { ...stage.getViewpoint(), zoom: { mode: "fit-width" as const } };
  stage.goToPage(stage.getCurrentPageIndex(), { viewpoint, behavior: "instant" });
}

/** A zoom chosen by hand ends when the page doesn't fit the pane with it. */
function fitIfTooWide(viewer: Viewer) {
  const stage = viewer.get("stage");
  if (stage.getZoomMode() !== "custom") return;
  // More than one when two pages show side by side.
  const pages = stage.listCurrentItemPages().flatMap(({ index }) => stage.getPageBox(index) ?? []);
  const width = Math.max(...pages.map(({ x, width }) => x + width)) - Math.min(...pages.map(({ x }) => x));
  if (width * stage.getZoomLevel() > stage.getViewportSize().width) fitWidth(viewer);
}

function goTo(viewer: Viewer, { page, viewpoint }: Place) {
  viewer.get("stage").goToPage(page - 1, { viewpoint, behavior: "instant" });
  fitIfTooWide(viewer);
}

export type PdfHandle = {
  goToPage: (page: number) => void;
  goToPlace: (place: Place) => void;
  currentPage: () => number;
  /** How the PDF shows now. Empty until it's open. */
  view: () => LastView;
  flush: () => Promise<void>;
};

type Props = {
  documentId: string;
  revision: number;
  /** How the PDF was left last time. */
  start: LastView;
  onSelection: Actions["onSelection"];
  onHighlights: (highlights: Highlight[]) => void;
  onSaveState: (state: SaveState) => void;
  /** Called at every scroll, zoom or other change of what shows. */
  onMove: () => void;
  ref: Ref<PdfHandle>;
};

export function PdfPane({ documentId, revision, start, onSelection, onHighlights, onSaveState, onMove, ref }: Props) {
  const container = useRef<HTMLDivElement>(null);
  const viewer = useRef<Viewer | null>(null);
  const shows = useRef(false);
  // Stays the same, so the viewer never restarts. What changes goes in through `appState`.
  const [config] = useState(() => configFor(start));
  const savedRevision = useRef(revision);
  const file = `/api/documents/${documentId}/file`;

  const save = useCallback(async () => {
    if (!viewer.current) return;
    const bytes = await viewer.current.documents.download();
    const saved = await request<{ revision: number; highlights: Highlight[] }>(file, {
      method: "PUT",
      body: new Blob([bytes as Uint8Array<ArrayBuffer>], { type: "application/pdf" }),
      headers: { "x-revision": String(savedRevision.current) },
    });
    savedRevision.current = saved.revision;
    onHighlights(saved.highlights);
  }, [file, onHighlights]);

  const { state, changed, flush } = useAutosave(save);
  useEffect(() => onSaveState(state), [state, onSaveState]);

  useImperativeHandle(
    ref,
    () => ({
      goToPage: (page) => void viewer.current?.tryGet("stage")?.goToPage(page - 1),
      goToPlace: (place) => {
        if (viewer.current?.tryGet("stage")) goTo(viewer.current, place);
      },
      currentPage: () => (viewer.current?.tryGet("stage")?.getCurrentPageIndex() ?? 0) + 1,
      view: () => {
        const stage = viewer.current?.tryGet("stage");
        if (!stage || !shows.current) return {};
        const { flow, layout, spread, viewRotation } = stage.getSettings();
        return {
          place: { page: stage.getCurrentPageIndex() + 1, viewpoint: stage.getViewpoint() },
          display: { flow, layout, spread, viewRotation },
        };
      },
      flush,
    }),
    [flush],
  );

  const { dark, start: startDarkPages } = useDarkPages(documentId);
  const onReady = useCallback(
    (ready: Viewer) => {
      viewer.current = ready;
      const inside = container.current?.querySelector("embedpdf-viewer")?.shadowRoot;
      if (inside) {
        addStyles(inside);
        startDarkPages(ready, inside);
      }
      ready.documents.onOpened(() => {
        const stage = ready.get("stage");
        if (start.place) goTo(ready, start.place);
        else {
          ready.get("actions").onOpenSequenceCompleted(() => {
            fitWidth(ready); // The PDF can ask for a zoom too, such as the whole page at once.
            stage.updateSettings({ scrollBehavior: "smooth" });
          });
        }
        // Not at once: the first time, the viewer goes to the saved place only after this event.
        stage.onViewportChanged(() => queueMicrotask(() => fitIfTooWide(ready)));
        const moved = () => {
          shows.current = true;
          onMove();
        };
        stage.onCameraChanged(moved);
        stage.onSettingsChanged(moved);
      });
      ready.documents.onUnsavedChangesChanged(({ hasUnsavedChanges }) => {
        if (hasUnsavedChanges) changed();
      });
    },
    // The viewer asks for this once, when it starts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const appState = useMemo(() => ({ onSelection }), [onSelection]);

  return (
    <div ref={container} className={styles.viewer}>
      <PDFViewer {...config} src={file} appState={appState} theme={dark ? "dark" : "light"} onReady={onReady} style={{ height: "100%" }} />
    </div>
  );
}
