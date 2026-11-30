import { readFileSync, writeFileSync } from "node:fs";

const fa = { "Very low": "خیلی کم", "Very high": "خیلی زیاد", Priority: "اولویت" };
const ar = { "Very low": "منخفضة جدًا", "Very high": "عالية جدًا", Priority: "الأولوية" };

const keyRe = new RegExp('^\\s*(?:"((?:[^"\\\\]|\\\\.)*)"|([A-Za-z_][A-Za-z0-9_]*))\\s*:');

for (const [file, map] of [
  ["src/lib/i18n/fa.ts", fa],
  ["src/lib/i18n/ar.ts", ar],
]) {
  let src = readFileSync(file, "utf8");
  const have = new Set();
  for (const line of src.split("\n")) {
    const m = line.match(keyRe);
    if (!m) continue;
    try {
      have.add(m[1] !== undefined ? JSON.parse('"' + m[1] + '"') : m[2]);
    } catch {
      /* ignore */
    }
  }
  const entries = Object.entries(map)
    .filter(([k]) => !have.has(k))
    .map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)},`)
    .join("\n");
  if (!entries) {
    console.log(file, "nothing");
    continue;
  }
  const idx = src.trimEnd().lastIndexOf("};");
  writeFileSync(file, src.trimEnd().slice(0, idx) + "\n" + entries + "\n};\n");
  console.log(file, "ok");
}
