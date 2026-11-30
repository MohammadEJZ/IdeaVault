// Minimal CDP client for driving the running IdeaVault WebView2 window.
// Usage: node scripts/cdp.mjs <command> [args...]
//   shot <file>            capture a PNG of the page
//   eval "<js>"            evaluate JS, print JSON result
//   click <x> <y>          left click at page coordinates
//   type "<text>"          type text into the focused element
//   key <KeyName>          press a key (Enter, Tab, Escape, ...)
//   match <urlPart>        select the page whose URL contains urlPart
import { writeFileSync } from "node:fs";

const PORT = process.env.CDP_PORT ?? "9222";
const url = process.argv[2];
const arg = process.argv[3];
const rest = process.argv.slice(4);

async function pages() {
  const res = await fetch(`http://localhost:${PORT}/json/list`);
  return res.json();
}

async function connect() {
  const all = await pages();
  const wanted = process.env.CDP_MATCH ?? "";
  const page =
    all.find((p) => wanted && p.url.includes(wanted)) ??
    all.find((p) => p.type === "page" && !p.url.includes("/capture")) ??
    all.find((p) => p.type === "page");
  if (!page) throw new Error("no page found");
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = (e) => reject(new Error("ws error " + e.message));
  });
  let id = 0;
  const pending = new Map();
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(JSON.stringify(msg.error)));
      else resolve(msg.result);
    }
  };
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const mid = ++id;
      pending.set(mid, { resolve, reject });
      ws.send(JSON.stringify({ id: mid, method, params }));
    });
  return { ws, send, page };
}

const { ws, send } = await connect();

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

switch (url) {
  case "shot": {
    await sleep(120);
    const { data } = await send("Page.captureScreenshot", { format: "png" });
    writeFileSync(arg, Buffer.from(data, "base64"));
    console.log("saved", arg);
    break;
  }
  case "eval": {
    const res = await send("Runtime.evaluate", {
      expression: arg,
      awaitPromise: true,
      returnByValue: true,
      userGesture: true,
    });
    console.log(JSON.stringify(res.result?.value ?? res.result ?? res.exceptionDetails, null, 0));
    break;
  }
  case "click": {
    const x = Number(arg);
    const y = Number(rest[0]);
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
    await sleep(150);
    console.log("clicked", x, y);
    break;
  }
  case "type": {
    await send("Input.insertText", { text: arg });
    await sleep(80);
    console.log("typed", JSON.stringify(arg));
    break;
  }
  case "key": {
    const map = {
      Enter: { windowsVirtualKeyCode: 13, code: "Enter", key: "Enter" },
      Tab: { windowsVirtualKeyCode: 9, code: "Tab", key: "Tab" },
      Escape: { windowsVirtualKeyCode: 27, code: "Escape", key: "Escape" },
      Backspace: { windowsVirtualKeyCode: 8, code: "Backspace", key: "Backspace" },
    };
    const info = map[arg] ?? { windowsVirtualKeyCode: 0, code: arg, key: arg };
    await send("Input.dispatchKeyEvent", { type: "keyDown", ...info });
    await send("Input.dispatchKeyEvent", { type: "keyUp", ...info });
    await sleep(120);
    console.log("key", arg);
    break;
  }
  case "reload": {
    await send("Page.reload", { ignoreCache: true });
    await sleep(2500);
    console.log("reloaded");
    break;
  }
  default:
    console.log("unknown command", url);
}

ws.close();
