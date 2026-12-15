"use client";

import { useCallback, useLayoutEffect, useRef } from "react";
import { request } from "@/components/client";
import type { LastView } from "@/lib/last-view.ts";

/**
 * Remembers how the reader is left: a moment after the last change, and when the page is left.
 * A save that fails needs no message, because all it does is open the PDF at an older place.
 */
export function useLastView(documentId: string, start: LastView, inPdf: () => LastView) {
  const view = useRef(start);
  const timer = useRef(0);

  /** Saves now, if there is something to save. */
  const save = useCallback(() => {
    if (!timer.current) return;
    window.clearTimeout(timer.current);
    timer.current = 0;
    view.current = { ...view.current, ...inPdf() };
    // `keepalive`: it arrives even when the page is gone by then.
    void request(`/api/documents/${documentId}`, { method: "PATCH", json: { lastView: view.current }, keepalive: true }).catch(() => {});
  }, [documentId, inPdf]);

  const changed = useCallback(
    (change: LastView = {}) => {
      view.current = { ...view.current, ...change };
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(save, 400);
    },
    [save],
  );

  // A layout effect, because it ends while the PDF is still there to ask.
  useLayoutEffect(() => {
    window.addEventListener("beforeunload", save);
    return () => {
      window.removeEventListener("beforeunload", save);
      save();
    };
  }, [save]);

  return { changed, save };
}
