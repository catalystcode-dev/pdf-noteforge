import type { Link, PhrasingContent, Root, RootContent, Text } from "mdast";
import { pageHref } from "@/lib/markdown.ts";

/** `[p. 12]`, `[pp. 12–14]` or `[p. 12, p. 15]`, the way the AI names pages. */
const CITATION = /\[(pp?\.\s?\d+(?:\s?[-–,]\s?(?:pp?\.\s?)?\d+)*)\]/g;

const link = (page: string, label: string): Link => ({
  type: "link",
  url: pageHref(page),
  children: [{ type: "text", value: label }],
});

/** A remark plugin: turns the page numbers in an answer into links that jump to the page. */
export function remarkCitations() {
  return (tree: Root) => visit(tree);
}

type Parent = { children: RootContent[] };

function visit(node: Parent) {
  node.children = node.children.flatMap((child): RootContent[] => {
    if (child.type === "text") return splitCitations(child);
    if ("children" in child && child.type !== "link") visit(child as Parent);
    return [child];
  });
}

function splitCitations(node: Text): PhrasingContent[] {
  const parts: PhrasingContent[] = [];
  let end = 0;
  for (const match of node.value.matchAll(CITATION)) {
    if (match.index > end) parts.push({ type: "text", value: node.value.slice(end, match.index) });
    const inside = match[1]!;
    if (/[-–]/.test(inside)) {
      parts.push(link(inside.match(/\d+/)![0], `pages ${inside.replace(/pp?\.\s?/g, "").replace(/\s/g, "")}`));
    } else {
      for (const [index, page] of (inside.match(/\d+/g) ?? []).entries()) {
        if (index > 0) parts.push({ type: "text", value: " " });
        parts.push(link(page, `p. ${page}`));
      }
    }
    end = match.index + match[0].length;
  }
  if (end === 0) return [node];
  if (end < node.value.length) parts.push({ type: "text", value: node.value.slice(end) });
  return parts;
}
