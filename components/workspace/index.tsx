"use client";

import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";
import { ThemeButton } from "@/components/ThemeButton";
import { cx } from "@/components/ui";
import type { SaveState } from "@/components/useAutosave";
import styles from "./workspace.module.css";

/** A page that fills the window: a bar on top, and work below it. */
export function Workspace({ children }: { children: ReactNode }) {
  return <div className={styles.workspace}>{children}</div>;
}

type SaveItem = { name: string; state: SaveState; retry: () => void };

type TopBarProps = {
  /** Where the arrow leads. */
  back: { href: string; label: string };
  title: string;
  saves: SaveItem[];
  children?: ReactNode;
};

export function TopBar({ back, title, saves, children }: TopBarProps) {
  return (
    <header className={styles.top}>
      {/* Not a <Link>: leaving is a full page load, so the browser can warn about unsaved work. */}
      <a href={back.href} className={styles.back} aria-label={back.label} title={back.label}>
        <ArrowLeft size={18} aria-hidden />
      </a>
      <h1 className={styles.title} title={title}>
        {title}
      </h1>
      <SaveStatus items={saves} />
      <div className={styles.tools}>
        <ThemeButton iconOnly />
        {children}
      </div>
    </header>
  );
}

/** Buttons in the bar that take turns, joined like tabs. */
export const ToolGroup = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className={styles.toolGroup} role="group" aria-label={label}>
    {children}
  </div>
);

/** The words on a button in the bar. In a narrow window they only show up when the button is pointed at. */
export const ToolLabel = ({ children }: { children: ReactNode }) => <span className={styles.toolLabel}>{children}</span>;

/** One short label for everything that saves itself; details only when something went wrong. */
function SaveStatus({ items }: { items: SaveItem[] }) {
  const failed = items.filter((item) => item.state.status === "failed");
  if (failed.length > 0) {
    return failed.map(({ name, state, retry }) => (
      <span key={name} className={cx(styles.save, styles.saveFailed)} role="alert">
        {name} not saved. {state.status === "failed" && state.problem}
        {state.status === "failed" && !state.stale && (
          <button type="button" onClick={retry}>
            Try again
          </button>
        )}
      </span>
    ));
  }
  return (
    <span className={styles.save} role="status">
      {items.every((item) => item.state.status === "saved") ? "Saved" : "Saving…"}
    </span>
  );
}

type Tab<Id extends string> = { id: Id; label: string; count?: number };

export function Tabs<Id extends string>({ tabs, current, onChange }: { tabs: Tab<Id>[]; current: Id | null; onChange: (id: Id) => void }) {
  return (
    <div className={styles.tabs} role="tablist">
      {tabs.map(({ id, label, count }) => (
        <button key={id} type="button" role="tab" aria-selected={current === id} onClick={() => onChange(id)}>
          {label} {count ? <span>{count}</span> : null}
        </button>
      ))}
    </div>
  );
}
