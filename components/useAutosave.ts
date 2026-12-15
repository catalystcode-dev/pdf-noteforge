"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { messageOf } from "./client";

export type SaveState =
  | { status: "saved" | "waiting" | "saving" }
  /** `stale`: another tab saved first, so trying again can't help. */
  | { status: "failed"; problem: string; stale: boolean };

/**
 * Saves a short moment after the last change, one save at a time. A change made while a save is
 * running is saved right after it. Leaving the page with something unsaved asks first.
 */
export function useAutosave(save: () => Promise<void>, delay = 800) {
  const [state, setState] = useState<SaveState>({ status: "saved" });
  const latestSave = useRef(save);
  const work = useRef({ dirty: false, stale: false, timer: 0, running: null as Promise<void> | null });

  useEffect(() => {
    latestSave.current = save;
  });

  /** Saves everything now. Resolves once nothing is left to save, or a save has failed. */
  const flush = useCallback((): Promise<void> => {
    const now = work.current;
    window.clearTimeout(now.timer);
    if (now.running) return now.running;
    if (!now.dirty || now.stale) return Promise.resolve();

    now.running = (async () => {
      try {
        while (now.dirty) {
          now.dirty = false;
          setState({ status: "saving" });
          await latestSave.current();
        }
        setState({ status: "saved" });
      } catch (error) {
        now.dirty = true;
        now.stale = (error as { status?: number }).status === 409;
        setState({ status: "failed", problem: messageOf(error), stale: now.stale });
      } finally {
        now.running = null;
      }
    })();
    return now.running;
  }, []);

  const changed = useCallback(() => {
    const now = work.current;
    now.dirty = true;
    if (now.stale) return;
    if (!now.running) setState({ status: "waiting" });
    window.clearTimeout(now.timer);
    now.timer = window.setTimeout(() => void flush(), delay);
  }, [delay, flush]);

  useEffect(() => {
    const now = work.current;
    const beforeLeaving = (event: BeforeUnloadEvent) => {
      if (!now.dirty && !now.running) return;
      void flush();
      event.preventDefault();
    };
    const whenHidden = () => {
      if (document.visibilityState === "hidden") void flush();
    };
    window.addEventListener("beforeunload", beforeLeaving);
    document.addEventListener("visibilitychange", whenHidden);
    return () => {
      window.removeEventListener("beforeunload", beforeLeaving);
      document.removeEventListener("visibilitychange", whenHidden);
      window.clearTimeout(now.timer);
    };
  }, [flush]);

  return { state, changed, flush };
}
