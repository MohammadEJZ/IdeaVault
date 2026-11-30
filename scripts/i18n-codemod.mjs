// Codemod: wrap user-facing JSX text and label attributes in t("…") so the UI can be
// translated at render time. Idempotent: re-running is a no-op once wrapped.
// Usage: node scripts/i18n-codemod.mjs [--dry]
import { readFileSync, writeFileSync } from "node:fs";
import ts from "typescript";

const FILES = [
  "src/components/layout/Sidebar.tsx",
  "src/pages/Dashboard.tsx",
  "src/pages/Browse.tsx",
  "src/components/ideas/IdeaCard.tsx",
  "src/pages/Editor.tsx",
  "src/pages/Settings.tsx",
  "src/components/dialogs.tsx",
  "src/components/QuickCapture.tsx",
  "src/components/CommandPalette.tsx",
  "src/components/editor/AttachmentsPanel.tsx",
  "src/components/editor/RichText.tsx",
  "src/components/editor/TagPicker.tsx",
  "src/components/CommandPalette.tsx",
  "src/App.tsx",
  "src/lib/i18n-messages.ts",
];

const ATTRS = new Set([
  "title",
  "description",
  "placeholder",
  "label",
  "aria-label",
  "confirmLabel",
  "cancelLabel",
  "subtitle",
  "hint",
]);
const SKIP_PARENTS = new Set(["pre", "code", "kbd"]);

const dry = process.argv.includes("--dry");
const allKeys = new Set();
const results = [];

function unescapeEntities(s) {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&rbrace;/g, "}")
    .replace(/&lbrace;/g, "{");
}

function quote(s) {
  const body = s.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\n/g, "\\n");
  return `t("${body}")`;
}

function looksTranslatable(s) {
  if (!s) return false;
  if (s.length > 160) return false;
  if (/^[\s\d.,:%+\-/]+$/.test(s)) return false; // pure numbers / punctuation
  return /[\p{L}]/u.test(s);
}

for (const file of FILES) {
  let source;
  try {
    source = readFileSync(file, "utf8");
  } catch {
    continue;
  }
  if (file === "src/lib/i18n-messages.ts") continue;
  const sf = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const edits = [];

  const visit = (node) => {
    // JSX text
    if (ts.isJsxText(node)) {
      const raw = node.getText(sf);
      const text = unescapeEntities(raw).replace(/\s+/g, " ").trim();
      const parentTag = node.parent && node.parent.openingElement?.tagName?.getText?.(sf);
      if (
        looksTranslatable(text) &&
        !SKIP_PARENTS.has(parentTag) &&
        !/\.{3}|…$/.test(text) // keep "Loading…" style alone? still translate, but avoid arrows
      ) {
        // skip strings that are just an arrow or entity
        if (!/^[←→↑↓·•—–-]+$/.test(text)) {
          edits.push({ start: node.getStart(sf), end: node.getEnd(), text: `{${quote(text)}}` });
          allKeys.add(text);
        }
      }
      return;
    }

    // string-literal attributes
    if (ts.isJsxAttribute(node) && node.initializer && ts.isStringLiteral(node.initializer)) {
      const name = node.name.getText(sf);
      const value = unescapeEntities(node.initializer.text);
      if (ATTRS.has(name) && looksTranslatable(value)) {
        edits.push({
          start: node.initializer.getStart(sf),
          end: node.initializer.getEnd(),
          text: `{${quote(value)}}`,
        });
        allKeys.add(value);
      }
      return;
    }

    ts.forEachChild(node, visit);
  };

  visit(sf);

  if (!edits.length) continue;

  let out = source;
  edits.sort((a, b) => b.start - a.start);
  for (const e of edits) out = out.slice(0, e.start) + e.text + out.slice(e.end);

  // add the import once
  if (!/from "@\/lib\/i18n"/.test(out)) {
    const lines = out.split("\n");
    let lastImport = -1;
    for (let i = 0; i < lines.length; i += 1) {
      if (/^import .* from ["'].*["'];?\s*$/.test(lines[i])) lastImport = i;
    }
    lines.splice(lastImport + 1, 0, 'import { t } from "@/lib/i18n";');
    out = lines.join("\n");
  }

  results.push({ file, edits: edits.length });
  if (!dry) writeFileSync(file, out);
}

console.log(JSON.stringify({ files: results, keys: allKeys.size }, null, 2));
if (process.argv.includes("--dump")) {
  writeFileSync("scripts/i18n-keys.json", JSON.stringify([...allKeys].sort(), null, 2));
  console.log("keys dumped");
}
