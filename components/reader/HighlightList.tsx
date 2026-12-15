"use client";

import { NotebookPen } from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui";
import type { Highlight } from "@/lib/documents.ts";
import { HIGHLIGHT_COLORS, meaningOf } from "@/lib/highlight-colors.ts";
import styles from "./HighlightList.module.css";

const KINDS: Record<Highlight["kind"], string> = {
  highlight: "Highlight",
  underline: "Underlined",
  strikeout: "Struck out",
  note: "Sticky note",
  text: "Text box",
};

type Props = {
  highlights: Highlight[];
  onGoTo: (page: number) => void;
  onAddToNotes: (highlights: Highlight[]) => void;
};

export function HighlightList({ highlights, onGoTo, onAddToNotes }: Props) {
  const [color, setColor] = useState<string | null>(null);
  const used = useMemo(() => HIGHLIGHT_COLORS.filter((each) => highlights.some((one) => one.color === each.color)), [highlights]);
  const shown = color ? highlights.filter((one) => one.color === color) : highlights;

  if (highlights.length === 0) {
    return (
      <div className={styles.empty}>
        <p>Nothing marked yet.</p>
        <p>Select text in the PDF and pick a colour. Everything you mark is listed here.</p>
      </div>
    );
  }

  return (
    <div className={styles.pane}>
      <div className={styles.bar}>
        <div className={styles.filters} role="group" aria-label="Show one colour">
          <button type="button" aria-pressed={color === null} onClick={() => setColor(null)}>
            All {highlights.length}
          </button>
          {used.map((each) => (
            <button key={each.color} type="button" aria-pressed={color === each.color} onClick={() => setColor(each.color)}>
              <span className={styles.dot} style={{ background: each.color }} />
              {each.meaning}
            </button>
          ))}
        </div>
        <Button small onClick={() => onAddToNotes(shown)}>
          <NotebookPen size={14} aria-hidden />
          Add {shown.length === 1 ? "it" : `all ${shown.length}`} to notes
        </Button>
      </div>
      <ol className={styles.list}>
        {shown.map((one) => (
          <li key={one.position} style={{ borderLeftColor: one.color }}>
            {one.text && <p className={styles.quote}>{one.text}</p>}
            {one.comment && <p className={styles.comment}>{one.comment}</p>}
            <div className={styles.foot}>
              <button type="button" onClick={() => onGoTo(one.page)}>
                Page {one.page}
              </button>
              <span>{(one.kind === "highlight" && meaningOf(one.color)) || KINDS[one.kind]}</span>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
