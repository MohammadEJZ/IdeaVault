// Audits translations: finds every t("…") key in the UI and reports keys missing from fa/ar.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const keyRe = new RegExp('^\\s*(?:"((?:[^"\\\\]|\\\\.)*)"|([A-Za-z_][A-Za-z0-9_]*))\\s*:');

function parseDict(file) {
  const set = new Set();
  for (const line of readFileSync(file, "utf8").split("\n")) {
    const m = line.match(keyRe);
    if (!m) continue;
    try {
      set.add(m[1] !== undefined ? JSON.parse('"' + m[1] + '"') : m[2]);
    } catch {
      /* skip malformed */
    }
  }
  return set;
}

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walk(p, out);
    else if (/\.tsx?$/.test(name)) out.push(p);
  }
  return out;
}

const used = new Set();
const callRe = /\bt\(\s*("(?:[^"\\]|\\.)*")\s*[,)]/g;
const tnRe = /\btn\(\s*("(?:[^"\\]|\\.)*")\s*,\s*("(?:[^"\\]|\\.)*")/g;
for (const file of walk("src")) {
  if (file.includes("i18n")) continue;
  const src = readFileSync(file, "utf8");
  for (const re of [callRe, tnRe]) {
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(src))) {
      used.add(JSON.parse(m[1]));
      if (m[2]) used.add(JSON.parse(m[2]));
    }
  }
}

const fa = parseDict("src/lib/i18n/fa.ts");
const ar = parseDict("src/lib/i18n/ar.ts");
const missingFa = [...used].filter((k) => !fa.has(k));
const missingAr = [...used].filter((k) => !ar.has(k));
console.log(`keys used in UI: ${used.size}`);
console.log(`fa entries ${fa.size} · missing ${missingFa.length}`);
console.log(`ar entries ${ar.size} · missing ${missingAr.length}`);
if (missingFa.length) console.log(JSON.stringify(missingFa, null, 2));
if (missingAr.length) console.log(JSON.stringify(missingAr, null, 2));
