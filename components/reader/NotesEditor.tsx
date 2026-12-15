"use client";

import {
  BlockTypeSelect,
  BoldItalicUnderlineToggles,
  codeBlockPlugin,
  codeMirrorPlugin,
  CodeToggle,
  CreateLink,
  headingsPlugin,
  HighlightToggle,
  InsertCodeBlock,
  InsertTable,
  linkDialogPlugin,
  linkPlugin,
  listsPlugin,
  ListsToggle,
  markdownShortcutPlugin,
  MDXEditor,
  type MDXEditorMethods,
  quotePlugin,
  Separator,
  tablePlugin,
  thematicBreakPlugin,
  toolbarPlugin,
  UndoRedo,
} from "@mdxeditor/editor";
import "@mdxeditor/editor/style.css";
import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { tags } from "@lezer/highlight";
import { useState, type Ref } from "react";
import { followTheme } from "@/components/codeTheme";
import styles from "./NotesEditor.module.css";

const LANGUAGES = {
  "": "Plain text",
  bash: "Bash",
  c: "C",
  cpp: "C++",
  css: "CSS",
  go: "Go",
  html: "HTML",
  java: "Java",
  js: "JavaScript",
  json: "JSON",
  py: "Python",
  rust: "Rust",
  sql: "SQL",
  ts: "TypeScript",
  tsx: "TSX",
  txt: "Text",
};

/** The editor's code colours are made for white paper. These are the ones that are too dark for the dark theme. */
const lighterCode = syntaxHighlighting(
  HighlightStyle.define(
    [
      { tag: [tags.keyword, tags.function(tags.variableName), tags.standard(tags.name), tags.regexp, tags.strong, tags.emphasis, tags.heading], color: "#8fb4dc" },
      { tag: [tags.comment, tags.quote], color: "#a39e97" },
      { tag: tags.squareBracket, color: "#e08d95" },
    ],
    { themeType: "dark" },
  ),
);

function Toolbar() {
  return (
    <>
      <UndoRedo />
      <Separator />
      <BlockTypeSelect />
      <BoldItalicUnderlineToggles />
      <HighlightToggle />
      <CodeToggle />
      <Separator />
      <ListsToggle options={["bullet", "number"]} />
      <CreateLink />
      <InsertTable />
      <InsertCodeBlock />
    </>
  );
}

type Props = {
  markdown: string;
  onChange: (markdown: string) => void;
  editorRef: Ref<MDXEditorMethods>;
};

/** The notes editor. It only works in the browser, so it's loaded with `ssr: false`. */
export default function NotesEditor({ markdown, onChange, editorRef }: Props) {
  const [plugins] = useState(() => [
    toolbarPlugin({ toolbarContents: Toolbar }),
    headingsPlugin({ allowedHeadingLevels: [1, 2, 3] }),
    listsPlugin(),
    quotePlugin(),
    linkPlugin(),
    linkDialogPlugin(),
    tablePlugin(),
    thematicBreakPlugin(),
    codeBlockPlugin({ defaultCodeBlockLanguage: "" }),
    codeMirrorPlugin({ codeBlockLanguages: LANGUAGES, codeMirrorExtensions: [followTheme, lighterCode] }),
    markdownShortcutPlugin(),
  ]);

  return (
    <MDXEditor
      ref={editorRef}
      className={styles.editor}
      contentEditableClassName={styles.content}
      markdown={markdown}
      placeholder="Write your notes here. Select text in the PDF and choose “Add to notes” to quote it."
      plugins={plugins}
      onChange={(value, isInitial) => {
        if (!isInitial) onChange(value);
      }}
    />
  );
}
