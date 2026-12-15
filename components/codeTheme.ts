"use client";

import { StateField, type Extension } from "@codemirror/state";
import { EditorView, ViewPlugin } from "@codemirror/view";
import { isDark, onThemeChange } from "./theme";

/** Tells a CodeMirror editor whether the app is dark. It has its own colours for both. */
export const followTheme: Extension = [
  StateField.define<boolean>({ create: isDark, update: isDark, provide: (field) => EditorView.darkTheme.from(field) }),
  ViewPlugin.define((view) => ({ destroy: onThemeChange(() => view.dispatch({})) })),
];
