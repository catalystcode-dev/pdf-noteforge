"use client";

import type { Viewer } from "@embedpdf/viewer-react";
import {
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentProps,
  type Ref,
  type RefObject,
} from "react";
import { messageOf, request } from "@/components/client";
import { Button, hintClass, inputClass, Notice } from "@/components/ui";
import {
  keyOf,
  MAX_EXPLANATION_CHARS,
  placesOn,
  wholeWords,
  type Explanation,
  type Place,
} from "@/lib/explanations.ts";
import type { OpenDocument, PageRef } from "@/lib/pdf.ts";
import styles from "./Explanations.module.css";
import { BIG_PAGE, pageIndexOf } from "./pages";
import { markWords } from "./wordMarks";

/** The viewer when the PDF is open: `inside` is where it draws, and `pdf` is the PDF as its engine has it. */
export type OpenViewer = { viewer: Viewer; inside: ShadowRoot; pdf: OpenDocument };

export type ExplanationsHandle = {
  /** Opens a box to write about the words that are selected, with what was written before. */
  write: (selected: string) => Promise<void>;
};

type Props = { documentId: string; saved: Explanation[]; open: OpenViewer; ref: Ref<ExplanationsHandle> };

/** Time to get from the words to the tooltip, in milliseconds. */
const LINGER = 250;
/** The PDF has stopped when nothing moved it for this long, in milliseconds. */
const STILL = 150;
/** How far to look for the rest of a word that's half selected, in characters. */
const WORD_LENGTH = 60;

/** The reader's own explanations of words: the box to write one, and the tooltip that shows it on those words. */
export function Explanations({ documentId, saved, open, ref }: Props) {
  const [explanations, setExplanations] = useState(saved);
  const [pointed, setPointed] = useState<{ place: Place; at: DOMRect } | null>(null);
  const [writing, setWriting] = useState<Explanation & { at: DOMRect } | null>(null);
  const area = useRef<HTMLTextAreaElement>(null);

  const leaving = useRef(0);
  const stay = () => {
    window.clearTimeout(leaving.current);
    leaving.current = 0;
  };
  const leave = () => {
    leaving.current ||= window.setTimeout(() => {
      leaving.current = 0;
      setPointed(null);
    }, LINGER);
  };

  // Kept while it rests: the words under it can change, with a scroll or a new explanation.
  const pointer = useRef<PointerEvent>(null);

  useEffect(() => {
    const { viewer, inside, pdf } = open;
    const stage = viewer.get("stage");
    const selection = viewer.get("selection");
    const host = inside.host as HTMLElement;
    const stop = new AbortController();
    const pages = new Map<number, Promise<Place[]>>();
    let turn = 0;
    let stopping = 0;

    const spotUnder = ({ clientX, clientY, buttons }: PointerEvent) => {
      if (buttons !== 0 || selection.hasSelection() || !inside.elementFromPoint(clientX, clientY)?.closest(BIG_PAGE)) return null;
      const { left, top } = stageBox(inside);
      return stage.getPageAt({ x: clientX - left, y: clientY - top });
    };
    /** Looked up once for each page. If that fails, the next move tries again. */
    const placesFor = (page: PageRef) => {
      const key = page.objectNumber;
      const places = pages.get(key) ?? placesOn(pdf, page, explanations).catch(() => (pages.delete(key), []));
      pages.set(key, places);
      return places;
    };

    let marking = Promise.resolve();
    /** One page after the other, because the viewer draws its pages with the same engine. */
    const mark = (page: HTMLElement) => {
      marking = marking.then(async () => {
        if (stop.signal.aborted || !page.isConnected) return; // Scrolled past by now.
        const info = viewer.documents.getPage(pageIndexOf(viewer, page));
        const places = info && (await placesFor(info.ref));
        if (places && !stop.signal.aborted) markWords(page, info.size, places);
      });
    };
    // The viewer only keeps the pages that show. One that comes back gets its picture again, and this event.
    const drawn = ({ target }: Event) => {
      const page = (target as HTMLElement).parentElement;
      if (page?.matches(BIG_PAGE)) mark(page);
    };

    const look = async () => {
      const mine = ++turn;
      const spot = pointer.current && spotUnder(pointer.current);
      if (!spot) return leave();
      const { ref: page, point } = spot;
      const places = await placesFor(page);
      if (turn !== mine) return;
      const place = places.find(
        ({ rect: { x, y, width, height } }) => point.x >= x && point.x <= x + width && point.y >= y && point.y <= y + height,
      );
      if (!place) return leave();
      stay();
      setPointed((now) => (now?.place === place ? now : { place, at: inWindow(open, page, place.rect) }));
    };
    const hide = () => {
      turn++;
      stay();
      setPointed(null);
    };

    const move = (event: PointerEvent) => {
      pointer.current = event;
      void look();
    };
    const out = () => {
      pointer.current = null;
      void look();
    };
    const press = () => {
      pointer.current = null;
      hide();
      if (!isUnsaved(area.current)) setWriting(null); // It could cover the bar over the next words.
    };
    const pagesMoved = () => {
      hide();
      window.clearTimeout(stopping);
      stopping = window.setTimeout(look, STILL);
    };

    host.addEventListener("pointermove", move, { signal: stop.signal, capture: true });
    host.addEventListener("pointerdown", press, { signal: stop.signal, capture: true });
    host.addEventListener("pointerleave", out, { signal: stop.signal });
    inside.addEventListener("load", drawn, { signal: stop.signal, capture: true });
    const stopWatching = stage.onCameraChanged(pagesMoved);
    inside.querySelectorAll<HTMLElement>(BIG_PAGE).forEach(mark);
    void look();
    return () => {
      hide();
      window.clearTimeout(stopping);
      stop.abort();
      stopWatching();
    };
  }, [open, explanations]);

  // The viewer's shortcuts only work with the focus inside it, so it goes back there from the box.
  useEffect(() => {
    if (!writing) return;
    return () => {
      const isLost = document.activeElement === document.body;
      if (isLost) open.inside.querySelector(BIG_PAGE)?.closest<HTMLElement>("[tabindex]")?.focus({ preventScroll: true });
    };
  }, [open, writing]);

  useImperativeHandle(
    ref,
    () => ({
      write: async (selected) => {
        if (isUnsaved(area.current)) return area.current?.focus();

        const selection = open.viewer.get("selection");
        const { start, end } = selection.getRange()!;
        const { page, bounds } = selection.getAnchor()!;
        const at = inWindow(open, page, bounds);
        const [before, after] = await Promise.all([
          selection.readTextInRange({ start: { ...start, index: Math.max(0, start.index - WORD_LENGTH) }, end: start }),
          selection.readTextInRange({ start: end, end: { ...end, index: end.index + WORD_LENGTH } }),
        ]);
        const words = wholeWords(before, selected, after);
        const written = explanations.find((one) => keyOf(one.words) === keyOf(words))?.text ?? "";
        setWriting({ words, text: written, at });
      },
    }),
    [open, explanations],
  );

  return (
    <>
      {pointed && !writing && (
        // Not `onPointerEnter`: React calls that before the PDF hears that the pointer has left.
        <Tooltip at={pointed.at} onPointerOver={stay} onPointerLeave={leave}>
          <strong className={styles.words}>{pointed.place.explanation.words}</strong>
          <p>{pointed.place.explanation.text}</p>
        </Tooltip>
      )}
      {writing && (
        <WriteBox
          key={writing.words}
          ref={area}
          {...writing}
          onSave={async (text) => {
            const json = { words: writing.words, text };
            setExplanations(await request(`/api/documents/${documentId}/explanations`, { method: "PUT", json }));
            setWriting(null);
          }}
          onClose={() => setWriting(null)}
        />
      )}
    </>
  );
}

function Tooltip({ at, ...rest }: ComponentProps<"div"> & { at: DOMRect }) {
  const box = useRef<HTMLDivElement>(null);
  useBeside(box, at);
  return <div ref={box} popover="manual" role="tooltip" className={styles.tooltip} {...rest} />;
}

/** Whether there's something in the box that would be lost. */
const isUnsaved = (area: HTMLTextAreaElement | null) => area !== null && area.value !== area.defaultValue;

type WriteBoxProps = Explanation & {
  at: DOMRect;
  onSave: (text: string) => Promise<void>;
  onClose: () => void;
  ref: RefObject<HTMLTextAreaElement | null>;
};

function WriteBox({ words, text, at, onSave, onClose, ref }: WriteBoxProps) {
  const box = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  useBeside(box, at, true);

  // `autoFocus` would come too early: the box is only just on the screen.
  useEffect(() => {
    ref.current!.focus();
    ref.current!.setSelectionRange(text.length, text.length);
  }, [ref, text, at]);

  async function save(text: string) {
    setBusy(true);
    setProblem(null);
    try {
      await onSave(text);
    } catch (error) {
      setProblem(messageOf(error));
      setBusy(false);
    }
  }

  return (
    <dialog ref={box} popover="manual" className={styles.box} aria-label="Your explanation">
      <form
        className={styles.form}
        onSubmit={(event) => {
          event.preventDefault();
          void save(ref.current!.value);
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape" && !event.nativeEvent.isComposing) onClose();
          if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) event.currentTarget.requestSubmit();
        }}
      >
        <label className={styles.words} htmlFor="explanation">
          {words}
        </label>
        <textarea
          ref={ref}
          id="explanation"
          className={inputClass}
          defaultValue={text}
          placeholder="What does it mean? Write it in your own words."
          rows={4}
          maxLength={MAX_EXPLANATION_CHARS}
          required
        />
        {problem ? (
          <Notice tone="problem">{problem}</Notice>
        ) : (
          <p className={hintClass}>Shows when you point at it, anywhere in this PDF.</p>
        )}
        <div className={styles.buttons}>
          {text && (
            <Button small look="danger" disabled={busy} onClick={() => void save("")}>
              Delete
            </Button>
          )}
          <Button small look="quiet" onClick={onClose}>
            Cancel
          </Button>
          <Button small look="primary" type="submit" busy={busy}>
            Save
          </Button>
        </div>
      </form>
    </dialog>
  );
}

/** The space around it, in pixels. */
const GAP = 8;

/**
 * Shows a popover over the words at `at`, or under them, and always inside the window. Nothing
 * covers it, not even the viewer when it fills the screen.
 */
function useBeside(ref: RefObject<HTMLElement | null>, at: DOMRect, under = false) {
  useLayoutEffect(() => {
    const box = ref.current!;
    if (!box.matches(":popover-open, :modal")) {
      // In full screen, the only thing around it that can still be used is a modal dialog.
      if (box instanceof HTMLDialogElement && document.fullscreenElement) box.showModal();
      else box.showPopover();
    }
    const place = () => {
      const { offsetWidth: width, offsetHeight: height } = box;
      const [above, below] = [at.top - GAP - height, at.bottom + GAP];
      const [fitsAbove, fitsBelow] = [above >= GAP, below + height <= window.innerHeight - GAP];
      const top = (under ? fitsBelow || !fitsAbove : !fitsAbove) ? below : above;
      const left = at.left + (at.width - width) / 2;
      box.style.top = `${Math.max(GAP, Math.min(top, window.innerHeight - height - GAP))}px`;
      box.style.left = `${Math.max(GAP, Math.min(left, window.innerWidth - width - GAP))}px`;
    };
    place();
    const sizes = new ResizeObserver(place);
    sizes.observe(box);
    sizes.observe(document.documentElement);
    return () => sizes.disconnect();
  }, [ref, at, under]);
}

/** Where the viewer shows the pages. */
const stageBox = (inside: ShadowRoot) => inside.querySelector(BIG_PAGE)!.parentElement!.parentElement!.getBoundingClientRect();

/** Where a part of a page is in the window. */
function inWindow({ viewer, inside }: OpenViewer, page: PageRef, part: Place["rect"]): DOMRect {
  const { x, y, width, height } = viewer.get("stage").pageRectToViewport(page, part)!;
  const { left, top } = stageBox(inside);
  return new DOMRect(left + x, top + y, width, height);
}
