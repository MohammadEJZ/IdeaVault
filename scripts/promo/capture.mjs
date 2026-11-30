// Records the running IdeaVault window through CDP screencast while driving a scripted demo.
// Output: scripts/promo/raw/frame-XXXX.jpg + timeline.json (frame timestamps, scenes, cursor path).
import { mkdirSync, writeFileSync, rmSync } from "node:fs";

const PORT = process.env.CDP_PORT ?? "9222";
const OUT = "scripts/promo/raw";
const W = 1320;
const H = 860;

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

const pages = await (await fetch(`http://localhost:${PORT}/json/list`)).json();
const page =
  pages.find((p) => p.type === "page" && !p.url.includes("/capture")) ??
  pages.find((p) => p.type === "page");
if (!page) throw new Error("no page");

const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((res, rej) => {
  ws.onopen = res;
  ws.onerror = (e) => rej(new Error("ws " + e.message));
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
  } else if (msg.method) {
    onEvent(msg);
  }
};
const send = (method, params = {}) =>
  new Promise((resolve, reject) => {
    const mid = ++id;
    pending.set(mid, { resolve, reject });
    ws.send(JSON.stringify({ id: mid, method, params }));
  });

const evalJs = async (expression) =>
  (
    await send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
      userGesture: true,
    })
  ).result?.value;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

await send("Page.enable");
await send("Emulation.setDeviceMetricsOverride", {
  width: W,
  height: H,
  deviceScaleFactor: 1,
  mobile: false,
});

const t0 = Date.now();
const frames = [];
let frameIndex = 0;

send("Page.startScreencast", { format: "jpeg", quality: 82, maxWidth: W, maxHeight: H });

onEvent = (msg) => {
  if (msg.method === "Page.screencastFrame") {
    const { data, sessionId, metadata } = msg.params;
    const idx = frameIndex++;
    frames.push({ index: idx, ts: Date.now() - t0, deviceTs: metadata.timestamp });
    writeFileSync(`${OUT}/frame-${String(idx).padStart(5, "0")}.jpg`, Buffer.from(data, "base64"));
    void send("Page.screencastFrameAck", { sessionId });
  }
};

const scenes = [];
const cursor = [];
const scene = (name) => scenes.push({ name, at: Date.now() - t0 });
const moveTo = async (x, y, ms = 500) => {
  cursor.push({ at: Date.now() - t0, x, y, kind: "move", ms });
  await send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
  await sleep(ms);
};
const clickAt = async (x, y) => {
  cursor.push({ at: Date.now() - t0, x, y, kind: "click" });
  for (const type of ["mousePressed", "mouseReleased"]) {
    await send("Input.dispatchMouseEvent", {
      type,
      x,
      y,
      button: "left",
      clickCount: 1,
      buttons: type === "mousePressed" ? 1 : 0,
    });
  }
  await sleep(320);
};

const clickText = async (pattern, tag = "button") => {
  const ok = await evalJs(`(()=>{
    const re = new RegExp(${JSON.stringify(pattern)});
    const el = [...document.querySelectorAll(${JSON.stringify(tag)})]
      .find(e => re.test((e.textContent||"").trim()) && e.offsetParent !== null);
    if (!el) return false;
    el.click();
    return true;
  })()`);
  await sleep(900);
  return ok;
};

const hash = () => evalJs("location.hash");

const step = async (label, pattern, expect) => {
  const ok = await clickText(pattern);
  await sleep(700);
  const h = await hash();
  console.log(label, ok ? "clicked" : "NOT FOUND", h, expect ? (String(h).includes(expect) ? "ok" : "MISMATCH") : "");
  return h;
};

// ---------------------------------------------------------------- timeline
await evalJs(`(async()=>{ const s=window.__ivStore.getState();
  await s.updateSettings({ defaultView: "grid" });
  await s.navigate({ view: "dashboard", scope: "all", ideaId: null });
  s.toast({ title: " ", duration: 1 });
  return 1; })()`);
await sleep(1400);

scene("dashboard");
await moveTo(980, 120, 700);
await moveTo(700, 640, 700);
await sleep(1200);

// Gallery
await step("browse", "همهٔ ایده‌ها|All Ideas", "/browse");
scene("browse");
await moveTo(1150, 96, 500);
await evalJs(`(()=>{const b=document.querySelector('button[aria-label="Gallery view"]'); if(b) b.click(); return 1})()`);
await sleep(1100);
moveTo(700, 330, 900);
await sleep(1400);

// Editor with a Persian idea
await evalJs(`(()=>{
  const cards=[...document.querySelectorAll('[draggable]')];
  const card=cards.find(e=>/دستیار/.test(e.textContent)) || cards[0];
  if(card) card.click();
  return 1;})()`);
await sleep(2200);
console.log("editor", await hash());
scene("editor");
await moveTo(760, 470, 800);
await sleep(2100);

// Tasks board
await step("tasks", "تسک‌ها|Tasks", "/tasks");
scene("tasks");
await moveTo(980, 300, 700);
await evalJs(`(()=>{
  const card=[...document.querySelectorAll('[draggable]')].find(e=>e.textContent.includes('Next step'));
  const menu=card?.querySelector('button[aria-label]');
  if(menu) menu.click();
  return 1})()`);
await sleep(700);
await evalJs(`(()=>{
  const item=[...document.querySelectorAll('[role=menuitem]')].find(e=>/در حال انجام|In progress/.test(e.textContent));
  if(item) item.click();
  return 1})()`);
await sleep(1700);

// Report dialog
await step("browse-again", "همهٔ ایده‌ها|All Ideas", "/browse");
await evalJs(`(()=>{const b=[...document.querySelectorAll('button')].find(x=>/^(خروجی|Export)$/.test(x.textContent.trim()));
  if(b) b.click(); return 1})()`);
await sleep(1500);
scene("report");
await moveTo(860, 470, 700);
await sleep(1200);
await evalJs(`(()=>{const b=[...document.querySelectorAll('button')].find(x=>/انصراف|Cancel/.test(x.textContent)); if(b) b.click(); return 1})()`);
await sleep(500);

// Language switch through the real settings UI: English dashboard, then Arabic.
await step("settings", "تنظیمات|Settings", "/settings");
scene("settings");
await clickText("English");
await sleep(600);
await step("dashboard-en", "Dashboard", "/");
scene("english");
await moveTo(520, 520, 900);
await sleep(1400);

await clickText("Settings");
await sleep(600);
await clickText("العربية");
await sleep(700);
await step("browse-ar", "كل الأفكار|All ideas", "/browse");
scene("arabic");
await moveTo(900, 300, 900);
await sleep(1500);

// Back to Persian for the end card
await clickText("الإعدادات|Settings");
await sleep(600);
await clickText("فارسی");
await sleep(900);
scene("end");
await sleep(1400);

send("Page.stopScreencast");
const total = Date.now() - t0;
writeFileSync(
  "scripts/promo/timeline.json",
  JSON.stringify({ width: W, height: H, total, frames, scenes, cursor }, null, 1)
);
console.log("frames", frames.length, "total ms", total);
ws.close();
