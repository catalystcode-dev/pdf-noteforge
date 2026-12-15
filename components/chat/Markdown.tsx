"use client";

import { Check, Copy } from "lucide-react";
import "katex/dist/katex.min.css";
import { memo, useRef, useState, type ComponentProps } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import rehypeKatex from "rehype-katex";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import { remarkCitations } from "./citations";
import styles from "./Markdown.module.css";

/** An answer, formatted. `#page-12` links are followed by whoever shows it. */
export const Markdown = memo(function Markdown({ children }: { children: string }) {
  return (
    <div className={styles.markdown}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm, [remarkMath, { singleDollarTextMath: true }], remarkCitations]}
        rehypePlugins={[[rehypeKatex, { throwOnError: false, errorColor: "var(--warm)" }]]}
        components={components}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
});

const components: Components = {
  a: ({ href = "", children }) =>
    href.startsWith("#page-") ? (
      <a href={href} className={styles.page}>
        {children}
      </a>
    ) : (
      <a href={href} target="_blank" rel="noreferrer" title={href}>
        {children}
      </a>
    ),
  // Pictures from other websites are never loaded; see the policy in next.config.ts.
  img: ({ alt, src }) => <span className={styles.picture}>[picture: {alt || String(src)}]</span>,
  pre: CodeBlock,
  table: ({ children }) => (
    <div className={styles.table}>
      <table>{children}</table>
    </div>
  ),
};

function CodeBlock({ children }: ComponentProps<"pre">) {
  const block = useRef<HTMLPreElement>(null);
  const [copied, setCopied] = useState(false);
  return (
    <div className={styles.code}>
      <pre ref={block}>{children}</pre>
      <button
        type="button"
        aria-label="Copy code"
        title="Copy code"
        onClick={async () => {
          await navigator.clipboard.writeText(block.current?.textContent ?? "");
          setCopied(true);
          window.setTimeout(() => setCopied(false), 1500);
        }}
      >
        {copied ? <Check size={14} aria-hidden /> : <Copy size={14} aria-hidden />}
      </button>
    </div>
  );
}
