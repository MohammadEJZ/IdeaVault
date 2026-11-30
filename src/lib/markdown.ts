import { marked } from "marked";
import DOMPurify from "dompurify";
import TurndownService from "turndown";
import { gfm } from "turndown-plugin-gfm";

marked.setOptions({ gfm: true, breaks: false });

export function mdToHtml(md: string): string {
  if (!md) return "";
  const html = marked.parse(md, { async: false }) as string;
  return DOMPurify.sanitize(html, {
    ADD_ATTR: ["target", "rel", "data-type", "data-checked"],
    ADD_TAGS: ["input"],
  });
}

const turndown = new TurndownService({
  headingStyle: "atx",
  codeBlockStyle: "fenced",
  bulletListMarker: "-",
  emDelimiter: "*",
  strongDelimiter: "**",
  hr: "---",
});
turndown.use(gfm);

// Task list items: <li data-checked="true"><p>text</p></li>
turndown.addRule("taskListItem", {
  filter: (node) =>
    node.nodeName === "LI" && (node as HTMLElement).getAttribute("data-type") === "taskItem",
  replacement: (content, node) => {
    const el = node as HTMLElement;
    const checked = el.getAttribute("data-checked") === "true";
    const indent = "  ".repeat(listDepth(el));
    const text = content.replace(/\n+/g, " ").trim();
    return `\n${indent}- [${checked ? "x" : " "}] ${text}\n`;
  },
});

function listDepth(node: HTMLElement): number {
  let depth = 0;
  let el: HTMLElement | null = node.parentElement;
  while (el) {
    if (el.nodeName === "UL" || el.nodeName === "OL") depth += 1;
    el = el.parentElement;
  }
  return Math.max(0, depth - 1);
}

export function htmlToMd(html: string): string {
  if (!html || html === "<p></p>") return "";
  const md = turndown.turndown(html);
  return md
    .replace(/^(\s*)([-*+]|\d+\.)[ \t]{2,}/gm, "$1$2 ")
    .replace(/(- \[[ xX]\])[ \t]{2,}/g, "$1 ")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]+$/gm, "")
    .trim();
}

/** Plain text preview of Markdown for cards/lists. */
export function mdExcerpt(md: string, max = 180): string {
  const text = md
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/[*_~`>#|-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return text.length > max ? `${text.slice(0, max).trimEnd()}…` : text;
}

export function countWords(md: string): number {
  const text = mdExcerpt(md, 100000);
  if (!text) return 0;
  return text.split(/\s+/).filter(Boolean).length;
}

export function countChars(md: string): number {
  return md.replace(/\s+/g, " ").trim().length;
}
