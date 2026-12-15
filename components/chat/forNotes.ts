import type { Nodes, Parents, Root } from "mdast";
import remarkGfm from "remark-gfm";
import remarkParse from "remark-parse";
import remarkStringify from "remark-stringify";
import { unified } from "unified";
import { remarkCitations } from "./citations";

/**
 * An AI answer as Markdown the notes editor can open: page numbers become links to the page,
 * and what the editor doesn't know (pictures, HTML, footnotes) becomes plain text or a link.
 */
export function answerForNotes(markdown: string): string {
  return String(
    unified()
      .use(remarkParse)
      .use(remarkGfm)
      .use(remarkCitations)
      .use(() => (tree: Root) => simplify(tree))
      .use(remarkStringify, { bullet: "-", rule: "-", resourceLink: true })
      .processSync(markdown),
  ).trim();
}

function simplify(parent: Parents) {
  parent.children = parent.children.flatMap((node): Nodes[] => {
    switch (node.type) {
      case "image":
        return [{ type: "link", url: node.url, children: [{ type: "text", value: node.alt || node.url }] }];
      case "html":
        return parent.type === "root" || parent.type === "blockquote" || parent.type === "listItem"
          ? [{ type: "paragraph", children: [{ type: "text", value: node.value }] }]
          : [{ type: "text", value: node.value }];
      case "footnoteReference":
      case "footnoteDefinition":
      case "definition":
        return [];
      case "linkReference":
        return node.children;
      case "imageReference":
        return [{ type: "text", value: node.alt ?? "" }];
      case "heading":
        // The notes editor has three heading sizes.
        node.depth = Math.min(node.depth, 3) as 1 | 2 | 3;
    }
    if ("children" in node) simplify(node);
    return [node];
  }) as never;
}
