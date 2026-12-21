// Screenshots the real Kettu with a built theme, in a separate Kettu instance that has its own
// throwaway data folder (the Kettu already running on this machine is not touched).
//   node tools/kettu-shot.mjs <dist-folder> <mode: dark|light> <out-prefix> [steps.json]
// Steps (JSON array, run in order): {"shot":"name"} | {"click":"visible text"} | {"wait":ms} |
// {"eval":"js"} | {"size":[w,h]}. Screenshots go to <out-prefix>-<name>.png.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";

const [dist, mode = "dark", prefix = ".shots/shot", stepsArg] = process.argv.slice(2);
const EXE = path.join(process.env.LOCALAPPDATA, "Programs", "Kettu", "Kettu.exe");
const theme = JSON.parse(fs.readFileSync(path.join(dist, "theme.json"), "utf8"));
const slug = theme.name.replace(/[^\x00-\x7f]/g, "").match(/[A-Za-z0-9]+/g)?.join("-").toLowerCase() ?? "theme";
const steps = stepsArg ? JSON.parse(fs.readFileSync(stepsArg, "utf8")) : [{ size: [1600, 1000] }, { wait: 4000 }, { shot: "home" }];

const ud = fs.mkdtempSync(path.join(os.tmpdir(), "kettu-shot-"));
fs.cpSync(dist, path.join(ud, "themes", slug), { recursive: true });
fs.writeFileSync(path.join(ud, "settings.json"), JSON.stringify({
  version: 1, agentRegistrationVersion: 1, initialSetup: { done: true }, onboarding: { done: true, step: "agents" },
  general: { language: "zh-CN", openAtLogin: false, background: false, trayIcon: false, restoreLastSession: false },
  appearance: { theme: mode, colorTheme: slug, reduceMotion: "never", zoom: 1 },
}));
fs.mkdirSync(path.dirname(path.resolve(prefix)), { recursive: true });

const port = 9300 + Math.floor(Math.random() * 400);
const proc = spawn(EXE, [`--user-data-dir=${ud}`, `--remote-debugging-port=${port}`], { stdio: "ignore", detached: false });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function json(p) {
  for (let i = 0; i < 60; i++) {
    try { return await (await fetch(`http://127.0.0.1:${port}${p}`)).json(); } catch { await sleep(500); }
  }
  throw new Error("Kettu did not open its debugging port");
}

function client(url) {
  const ws = new WebSocket(url);
  let id = 0;
  const waiting = new Map();
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id); } };
  const ready = new Promise((r) => (ws.onopen = r));
  return {
    ready,
    send: (method, params = {}) => new Promise((resolve, reject) => {
      const n = ++id;
      waiting.set(n, (m) => (m.error ? reject(new Error(`${method}: ${m.error.message}`)) : resolve(m.result)));
      ws.send(JSON.stringify({ id: n, method, params }));
    }),
    close: () => ws.close(),
  };
}

try {
  let page;
  for (let i = 0; i < 60 && !page; i++) {
    const list = await json("/json/list");
    page = list.find((t) => t.type === "page" && /index\.html|app:|kettu/i.test(t.url) && !/devtools/.test(t.url));
    if (!page) await sleep(500);
  }
  if (!page) throw new Error("No Kettu window found");
  const c = client(page.webSocketDebuggerUrl);
  await c.ready;
  const ev = async (expr) => (await c.send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true })).result?.value;
  for (const s of steps) {
    if (s.wait) await sleep(s.wait);
    if (s.size) {
      await c.send("Emulation.setDeviceMetricsOverride", { width: s.size[0], height: s.size[1], deviceScaleFactor: 1, mobile: false });
      await sleep(800);
    }
    if (s.click) {
      const ok = await ev(`(() => { const t = ${JSON.stringify(s.click)};
        const els = [...document.querySelectorAll('button, a, [role=button], [role=link], [data-kettu-slot=sidebar-item], li, span, div')]
          .filter((e) => e.offsetParent && e.textContent.trim() === t);
        const el = els.sort((a, b) => a.childElementCount - b.childElementCount)[0];
        if (!el) return false; (el.closest('button, a, [role=button], [role=link], [data-kettu-slot=sidebar-item]') ?? el).click(); return true; })()`);
      if (!ok) console.warn("not found:", s.click);
      await sleep(s.after ?? 1500);
    }
    if (s.eval) console.log(JSON.stringify(await ev(s.eval)));
    if (s.shot) {
      const { data } = await c.send("Page.captureScreenshot", { format: "png" });
      const f = `${prefix}-${s.shot}.png`;
      fs.writeFileSync(f, Buffer.from(data, "base64"));
      console.log("wrote", f);
    }
  }
  c.close();
} finally {
  if (process.platform === "win32") spawn("taskkill", ["/PID", String(proc.pid), "/T", "/F"], { stdio: "ignore" });
  else proc.kill();
  await sleep(1500);
  try { fs.rmSync(ud, { recursive: true, force: true }); } catch {}
}
