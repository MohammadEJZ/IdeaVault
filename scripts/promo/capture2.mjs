// Capture #2 — storytelling pass: capture an idea, write it, create a linked task, move it
// through the workflow, then tour the rest of the app.
// Runs against the dev build (has window.__ivStore for deterministic navigation), while every
// visible action is performed with real clicks and real typing.
import { mkdirSync, writeFileSync, rmSync } from "node:fs";

const PORT = process.env.CDP_PORT ?? "9222";
const OUT = "scripts/promo/raw2";
const W = 1320;
const H = 860;

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

const pages = await (await fetch(`http://localhost:${PORT}/json/list`)).json();
const page = pages.find((p) => p.type === "page" && !p.url.includes("/capture")) ?? pages.find((p) => p.type === "page");
if (!page) throw new Error("no page");

const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((res, rej) => {
  ws.onopen = res;
  ws.onerror = (e) => rej(new Error(String(e.message)));
});

let id = 0;
const pending = new Map();
let onEvent = () => {};
ws.onmessage = (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    msg.error ? reject(new Error(JSON.stringify(msg.error))) : resolve(msg.result);
  } else if (msg.method) onEvent(msg);
};
const send = (m, p = {}) =>
  new Promise((resolve, reject) => {
    const mid = ++id;
    pending.set(mid, { resolve, reject });
    ws.send(JSON.stringify({ id: mid, method: m, params: p }));
  });
const ev = async (expression) =>
  (await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true, userGesture: true })).result?.value;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

await send("Page.enable");
await send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 1, mobile: false });

const t0 = Date.now();
const frames = [];
let frameIndex = 0;
send("Page.startScreencast", { format: "jpeg", quality: 82, maxWidth: W, maxHeight: H });
onEvent = (msg) => {
  if (msg.method === "Page.screencastFrame") {
    const { data, sessionId, metadata } = msg.params;
    const i = frameIndex++;
    frames.push({ index: i, ts: Date.now() - t0, metadataTs: metadata.timestamp });
    writeFileSync(`${OUT}/frame-${String(i).padStart(5, "0")}.jpg`, Buffer.from(data, "base64"));
    void send("Page.screencastFrameAck", { sessionId });
  }
};

const scenes = [];
const cursor = [];
const scene = (name) => scenes.push({ name, at: Date.now() - t0 });
const mark = (x, y, kind = "move") => cursor.push({ at: Date.now() - t0, x, y, kind });

const center = async (selectorScript) =>
  ev(`(()=>{ const el = ${selectorScript}; if (!el) return null;
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return null;
    return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`);

const moveMouse = async (x, y, ms = 420) => {
  mark(x, y, "move");
  const steps = 6;
  for (let i = 1; i <= steps; i += 1) {
    await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: x - (steps - i) * 7, y: y - (steps - i) * 2 });
    await sleep(ms / steps);
  }
  await send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
  await sleep(120);
};

const clickAt = async (x, y) => {
  mark(x, y, "click");
  for (const type of ["mousePressed", "mouseReleased"]) {
    await send("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1, buttons: type === "mousePressed" ? 1 : 0 });
  }
  await sleep(430);
};

const clickEl = async (selectorScript, label) => {
  const rect = await center(selectorScript);
  if (!rect) {
    console.log("miss:", label ?? selectorScript);
    return false;
  }
  await moveMouse(rect.x, rect.y, 360);
  await clickAt(rect.x, rect.y);
  return true;
};

const clickText = async (pattern, tag = "button") =>
  clickEl(
    `[...document.querySelectorAll(${JSON.stringify(tag)})].find(e =>
       new RegExp(${JSON.stringify(pattern)}).test((e.textContent||"").trim()) && e.offsetParent !== null)`,
    pattern
  );

const clickAria = async (label) =>
  clickEl(`document.querySelector('button[aria-label=' + JSON.stringify(${JSON.stringify(label)}) + ']')`, `aria:${label}`);

const typeText = async (text, perChunk = 2, delay = 55) => {
  for (let i = 0; i < text.length; i += perChunk) {
    await send("Input.insertText", { text: text.slice(i, i + perChunk) });
    await sleep(delay);
  }
};

const key = async (name, code, vk, modifiers = 0) => {
  await send("Input.dispatchKeyEvent", { type: "keyDown", key: name, code, windowsVirtualKeyCode: vk, modifiers });
  await send("Input.dispatchKeyEvent", { type: "keyUp", key: name, code, windowsVirtualKeyCode: vk, modifiers });
  await sleep(280);
};

const go = async (patch, wait = 1100) => {
  await ev(`(async()=>{ await window.__ivStore.getState().navigate(${JSON.stringify(patch)}); return 1; })()`);
  await sleep(wait);
};

const openFirstIdea = async () => {
  const rect = await center(`document.querySelector('main [role=button][draggable]')`);
  if (!rect) {
    console.log("miss: first idea card");
    return false;
  }
  await moveMouse(rect.x, rect.y, 380);
  await clickAt(rect.x, rect.y);
  await sleep(1900);
  return true;
};

// ---------------------------------------------------------------- setup
await ev(`(async()=>{ const s=window.__ivStore.getState(); await s.updateSettings({ language:"fa", defaultView:"grid" });
  await s.navigate({ view:"dashboard", scope:"all", ideaId:null }); return 1; })()`);
await sleep(1900);

// 1. dashboard
scene("dashboard");
await moveMouse(980, 150, 600);
await sleep(1300);

// 2. quick capture — type a brand new idea
scene("capture");
await clickText("ثبت سریع");
await sleep(900);
await clickEl(`document.querySelector('[role=dialog] input')`, "capture title");
await sleep(250);
await typeText("دستیار هوشمند برنامه‌ریزی هفته", 2, 62);
await sleep(350);
await clickEl(`document.querySelector('[role=dialog] textarea')`, "capture description");
await typeText("کارهای هفته را از روی ایده‌ها می‌چیند و هر روز سه پیشنهاد می‌دهد.", 3, 24);
await sleep(450);
await clickText("ذخیرهٔ ایده|Save idea");
await sleep(1700);

// 3. open it in the editor and write
scene("editor");
await go({ view: "browse", scope: "all", folderId: null, tagId: null, ideaId: null }, 1400);
await openFirstIdea();
await clickEl(`document.querySelector('.prose-vault')`, "editor body");
await sleep(250);
await typeText("## چرا؟", 3, 45);
await key("Enter", "Enter", 13);
await typeText("هر هفته چند پروژه شروع می‌کنم و هیچ‌کدام تمام نمی‌شوند. ", 2, 38);
await typeText("این ابزار فقط سه کار در روز پیشنهاد می‌دهد تا تمرکز حفظ شود.", 2, 32);
await sleep(1900);

// 4. create a task linked to this idea (details panel → +)
await clickAria("افزودن تسک");
await sleep(900);
await clickEl(`document.querySelector('[role=dialog] input')`, "task title");
await typeText("نوشتن نسخهٔ اول پیشنهاد روزانه", 2, 52);
await sleep(350);
await clickText("ساخت تسک|Create task");
await sleep(1800);
scene("linked-task");
await moveMouse(1140, 425, 700);
await sleep(1200);

// 5. the board: move the new task through the workflow
scene("tasks");
await go({ view: "tasks" }, 1600);
const openTaskMenu = async () =>
  ev(`(()=>{ const cards=[...document.querySelectorAll('main [role=button][draggable]')];
    const c=cards.find(e=>/پیشنهاد روزانه/.test(e.textContent)) || cards[0];
    const b=c?.querySelector('button[aria-label]'); if(!b) return false; b.click(); return true; })()`);
await ev(`(()=>{ const c=[...document.querySelectorAll('main [role=button][draggable]')].find(e=>/پیشنهاد روزانه/.test(e.textContent));
  if(c){ const r=c.getBoundingClientRect(); window.__ivCursor={x:r.x+r.width/2,y:r.y+r.height/2}; } return 1; })()`);
const cardPos = await ev(`window.__ivCursor || null`);
if (cardPos) await moveMouse(cardPos.x, cardPos.y, 450);
await openTaskMenu();
await sleep(700);
await ev(`(()=>{ const i=[...document.querySelectorAll('[role=menuitem]')].find(e=>/برای انجام/.test(e.textContent)); if(i) i.click(); return 1; })()`);
await sleep(1600);
await openTaskMenu();
await sleep(650);
await ev(`(()=>{ const i=[...document.querySelectorAll('[role=menuitem]')].find(e=>/در حال انجام/.test(e.textContent)); if(i) i.click(); return 1; })()`);
await sleep(1700);
await moveMouse(1000, 300, 700);
await sleep(1100);

// 6. back to the idea: the task shows as in progress
scene("back");
await go({ view: "browse", scope: "all", folderId: null, tagId: null, ideaId: null }, 1300);
await openFirstIdea();
await moveMouse(1120, 420, 800);
await sleep(1400);

// 7. gallery
scene("gallery");
await go({ view: "browse", scope: "all", folderId: null, tagId: null, ideaId: null }, 1200);
await clickAria("Gallery view");
await sleep(1600);
await moveMouse(760, 380, 700);
await sleep(1300);

// 8. command palette search
scene("search");
await key("k", "KeyK", 75, 2);
await sleep(800);
await typeText("دستیار", 2, 85);
await sleep(1500);
await key("Escape", "Escape", 27);
await sleep(600);

// 9. export dialog
scene("report");
await go({ view: "browse", scope: "all", folderId: null, tagId: null, ideaId: null }, 1000);
await clickText("خروجی|Export");
await sleep(1600);
await moveMouse(900, 500, 650);
await sleep(1100);
await clickText("انصراف|Cancel");
await sleep(500);

// 10. languages
scene("english");
await clickText("تنظیمات|Settings");
await sleep(900);
await clickText("English");
await sleep(900);
await clickText("Dashboard");
await sleep(1500);
await moveMouse(620, 520, 750);
await sleep(1100);

scene("arabic");
await clickText("Settings");
await sleep(800);
await clickText("العربية");
await sleep(900);
await clickText("كل الأفكار|All ideas");
await sleep(1500);
await moveMouse(900, 320, 700);
await sleep(1200);

await clickText("الإعدادات|Settings");
await sleep(800);
await clickText("فارسی");
await sleep(900);
scene("end");
await sleep(1700);

send("Page.stopScreencast");
const total = Date.now() - t0;
writeFileSync("scripts/promo/timeline2.json", JSON.stringify({ width: W, height: H, total, frames, scenes, cursor }, null, 1));
console.log("frames", frames.length, "total", total);
ws.close();
