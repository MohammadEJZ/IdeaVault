// Removes the old inline AboutTab from Settings.tsx and imports the extracted component.
import { readFileSync, writeFileSync } from "node:fs";

const p = "src/pages/Settings.tsx";
let s = readFileSync(p, "utf8");

const start = s.indexOf("function AboutTab() {");
const end = s.indexOf("/* ------------------------------------------------------------------ helpers */");
if (start === -1 || end === -1) {
  console.log("markers not found");
  process.exit(1);
}
s = s.slice(0, start) + s.slice(end);

if (!s.includes('from "@/components/settings/AboutTab"')) {
  const lines = s.split("\n");
  let lastImport = -1;
  for (let i = 0; i < lines.length; i += 1) {
    if (/^import .* from ["'].*["'];?\s*$/.test(lines[i])) lastImport = i;
  }
  lines.splice(lastImport + 1, 0, 'import { AboutTab } from "@/components/settings/AboutTab";');
  s = lines.join("\n");
}

writeFileSync(p, s);
console.log("about extracted");
