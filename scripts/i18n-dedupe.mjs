import { readFileSync, writeFileSync } from "node:fs";

const keyRe = new RegExp('^\\s*(?:"((?:[^"\\\\]|\\\\.)*)"|([A-Za-z_][A-Za-z0-9_]*))\\s*:');

for (const p of ["src/lib/i18n/fa.ts", "src/lib/i18n/ar.ts"]) {
  const lines = readFileSync(p, "utf8").split("\n");
  const seen = new Set();
  const out = [];
  const removed = [];
  for (const line of lines) {
    const m = line.match(keyRe);
    if (m) {
      let key;
      try {
        key = m[1] !== undefined ? JSON.parse('"' + m[1] + '"') : m[2];
      } catch {
        key = m[1] ?? m[2];
      }
      if (seen.has(key)) {
        removed.push(key);
        continue;
      }
      seen.add(key);
    }
    out.push(line);
  }
  writeFileSync(p, out.join("\n"));
  console.log(p, "keys", seen.size, "removed", JSON.stringify(removed));
}
