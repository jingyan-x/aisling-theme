// Screenshots the real Kettu with a built theme, in a separate Kettu instance that has its own
// throwaway data folder (the Kettu already running on this machine is not touched).
//   node tools/kettu-shot.mjs <dist-folder> <mode: dark|light> <out-prefix> [steps.json]
// Steps (JSON array, run in order): {"shot":"name"} | {"click":"visible text"} | {"wait":ms} |
// {"eval":"js"} | {"size":[w,h]} | {"press":"css selector"} (clicks an element by selector) |
// {"type":"text"} (into the focused element) | {"key":"Enter"} | {"cdp":["Method",{params}]} |
// {"record":"name","ms":1500,"during":[steps…]} (screencast frames while the inner steps run, to
// <out-prefix>-<name>/NNNN-<ms>.jpg) | {"trace":"name","ms":1500,"during":[steps…]} (a DevTools
// performance trace, to <out-prefix>-<name>.json) | {"session":true} (opens the conversation copied
// in with KETTU_SHOT_SESSION, see below). Screenshots go to <out-prefix>-<name>.png.
// KETTU_SHOT_DEADLINE (seconds, 90) ends a run that hangs. KETTU_SHOT_ZOOM sets the zoom, KETTU_SHOT_OPTIONS the theme options (JSON, as Kettu stores them).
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
  general: { language: "zh-CN", openAtLogin: false, background: false, trayIcon: false, restoreLastSession: false, defaultAgent: "claude-code" },
  agents: { "claude-code": { enabled: true } },
  appearance: { theme: mode, colorTheme: slug, zoom: Number(process.env.KETTU_SHOT_ZOOM ?? 1) },
}));
// KETTU_SHOT_OPTIONS='{"signature":"gold"}': the theme's options, as Kettu stores them
if (process.env.KETTU_SHOT_OPTIONS) {
  fs.mkdirSync(path.join(ud, "theme-tweaks", slug), { recursive: true });
  fs.writeFileSync(path.join(ud, "theme-tweaks", slug, "tweak.json"), JSON.stringify({ version: 1, options: JSON.parse(process.env.KETTU_SHOT_OPTIONS) }));
}
// one throwaway project, so a session can be started in it
const proj = path.join(ud, "proj");
fs.mkdirSync(proj, { recursive: true });
fs.mkdirSync(path.join(ud, "state"), { recursive: true });
fs.writeFileSync(path.join(ud, "state", "projects.json"), JSON.stringify({ version: 1, projects: [{ path: proj, name: "shot", addedAt: Date.now(), lastOpenedAt: Date.now() }] }));
fs.mkdirSync(path.dirname(path.resolve(prefix)), { recursive: true });

// KETTU_SHOT_SESSION=<session id>: copy that one conversation from this machine's Kettu (read only)
// into the throwaway instance, under the throwaway project, so a long thread can be tested without
// generating one. The step {"session":true} opens it.
let copiedTitle = null;
if (process.env.KETTU_SHOT_SESSION) {
  const { DatabaseSync } = await import("node:sqlite");
  const sid = process.env.KETTU_SHOT_SESSION;
  const real = path.join(process.env.APPDATA, "Kettu", "state");
  const sess = JSON.parse(fs.readFileSync(path.join(real, "sessions.json"), "utf8"));
  const one = sess.sessions.find((x) => x.id === sid);
  if (!one) throw new Error(`no session ${sid}`);
  copiedTitle = one.title;
  fs.writeFileSync(path.join(ud, "state", "sessions.json"), JSON.stringify({ ...sess, sessions: [{ ...one, projectPath: proj, parentId: null }] }));
  const src = new DatabaseSync(path.join(real, "threads.db"), { readOnly: true });
  const dst = new DatabaseSync(path.join(ud, "state", "threads.db"));
  for (const { sql } of src.prepare("select sql from sqlite_master where sql is not null and name not like 'sqlite_%' order by type = 'table' desc").all()) {
    try { dst.exec(sql); } catch {}
  }
  dst.exec(`pragma user_version = ${src.prepare("pragma user_version").get().user_version}`);
  for (const t of ["threads", "entries", "blobs"]) {
    const rows = src.prepare(`select * from ${t} where session_id = ?`).all(sid);
    if (!rows.length) continue;
    const cols = Object.keys(rows[0]);
    const ins = dst.prepare(`insert into ${t} (${cols.join(",")}) values (${cols.map(() => "?").join(",")})`);
    dst.exec("begin");
    for (const r of rows) ins.run(...cols.map((c) => r[c]));
    dst.exec("commit");
  }
  src.close();
  dst.close();
  console.log("copied session", sid);
}

const port = 9300 + Math.floor(Math.random() * 400);
// (Windows stops drawing a window that another one covers, and a screenshot of it then never comes)
const proc = spawn(EXE, [
  `--user-data-dir=${ud}`, `--remote-debugging-port=${port}`,
  "--disable-features=CalculateNativeWinOcclusion", "--disable-backgrounding-occluded-windows", "--disable-renderer-backgrounding",
], { stdio: "ignore", detached: false });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// never leave an instance behind when a call to it does not come back
setTimeout(() => {
  console.error("kettu-shot: gave up after its deadline");
  spawn("taskkill", ["/PID", String(proc.pid), "/T", "/F"], { stdio: "ignore" }).on("exit", () => setTimeout(() => {
    try { fs.rmSync(ud, { recursive: true, force: true }); } catch {}
    process.exit(2);
  }, 1500));
}, Number(process.env.KETTU_SHOT_DEADLINE ?? 90) * 1000).unref();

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
  const handlers = new Map();
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id && waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id); }
    else if (m.method && handlers.has(m.method)) handlers.get(m.method)(m.params);
  };
  const ready = new Promise((r) => (ws.onopen = r));
  return {
    ready,
    send: (method, params = {}) => new Promise((resolve, reject) => {
      const n = ++id;
      waiting.set(n, (m) => (m.error ? reject(new Error(`${method}: ${m.error.message}`)) : resolve(m.result)));
      ws.send(JSON.stringify({ id: n, method, params }));
    }),
    on: (method, fn) => (fn ? handlers.set(method, fn) : handlers.delete(method)),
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
  // Kettu may load its page a second time soon after it starts, and a connection made before that
  // never answers again: take one only once it has answered, with the app drawn, three times running
  let c;
  for (let good = 0, tries = 0; good < 3 && tries < 40; tries++) {
    if (!c) { c = client(page.webSocketDebuggerUrl); await Promise.race([c.ready, sleep(3000)]); }
    const drawn = await Promise.race([
      c.send("Runtime.evaluate", { expression: "!!document.querySelector('[data-kettu-region=sheet]')", returnByValue: true }).then((r) => r.result?.value, () => null),
      sleep(2500).then(() => null),
    ]);
    if (drawn === null) { c.close(); c = null; good = 0; }
    else good = drawn ? good + 1 : 0;
    await sleep(900);
  }
  if (!c) throw new Error("Kettu's page does not answer");
  // Kettu drops a theme it finds a mistake in (one rule its stylesheet check does not know is
  // enough) and shows its own look instead: say so rather than photograph that
  const want = theme[mode]?.colors?.["bg-app"]?.toLowerCase();
  const got = (await c.send("Runtime.evaluate", { expression: "getComputedStyle(document.documentElement).getPropertyValue('--bg-app').trim().toLowerCase()", returnByValue: true })).result?.value;
  if (want && got !== want) throw new Error(`Kettu refused the theme (--bg-app is ${got}, not ${want}): check theme.css`);
  const ev = async (expr) => (await c.send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true })).result?.value;
  // a part with a mistake in it is dropped without a word, and Kettu draws its own
  const parts = fs.existsSync(path.join(dist, "components")) ? fs.readdirSync(path.join(dist, "components")).filter((f) => f.endsWith(".html")).map((f) => f.slice(0, -5)) : [];
  if (parts.length) {
    const read = await ev(`window.kettu.themes.readComponents(${JSON.stringify(slug)}).then((l) => l.map((c) => c.id), () => null)`);
    const missing = read ? parts.filter((id) => !read.includes(id)) : [];
    if (missing.length) throw new Error(`Kettu refused ${missing.join(", ")}: check components/`);
  }
  const run = async (s) => {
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
    if (s.session && copiedTitle) {
      const ok = await ev(`(() => { const t = ${JSON.stringify(copiedTitle)};
        const el = [...document.querySelectorAll('[data-kettu-slot=sidebar-item], a, button, [role=button]')]
          .filter((e) => e.offsetParent && e.textContent.includes(t)).sort((a, b) => a.textContent.length - b.textContent.length)[0];
        if (!el) return false; el.click(); return true; })()`);
      if (!ok) console.warn("session not in the sidebar:", copiedTitle);
      await sleep(s.after ?? 4000);
    }
    if (s.eval) console.log(JSON.stringify(await ev(s.eval)));
    if (s.cdp) await c.send(s.cdp[0], s.cdp[1] ?? {});
    if (s.shot) {
      const { data } = await c.send("Page.captureScreenshot", { format: "png" });
      const f = `${prefix}-${s.shot}.png`;
      fs.writeFileSync(f, Buffer.from(data, "base64"));
      console.log("wrote", f);
    }
    if (s.press) {
      const ok = await ev(`(() => { const el = document.querySelector(${JSON.stringify(s.press)}); if (!el) return false; el.click(); return true; })()`);
      if (!ok) console.warn("not found:", s.press);
      await sleep(s.after ?? 1500);
    }
    if (s.type) await c.send("Input.insertText", { text: s.type });
    if (s.key) {
      const k = { key: s.key, code: s.key, windowsVirtualKeyCode: s.key === "Enter" ? 13 : 0, text: s.key === "Enter" ? String.fromCharCode(13) : undefined };
      await c.send("Input.dispatchKeyEvent", { type: "keyDown", ...k });
      await c.send("Input.dispatchKeyEvent", { type: "keyUp", ...k });
    }
    if (s.trace) {
      // a DevTools performance trace while the inner steps run, to <out-prefix>-<name>.json
      const events = [];
      c.on("Tracing.dataCollected", (p) => events.push(...p.value));
      const done = new Promise((r) => c.on("Tracing.tracingComplete", r));
      await c.send("Tracing.start", { transferMode: "ReportEvents", traceConfig: { includedCategories: s.categories ?? ["devtools.timeline", "disabled-by-default-devtools.timeline", "blink", "v8.execute"] } });
      for (const inner of s.during ?? []) await run(inner);
      await sleep(s.ms ?? 1500);
      await c.send("Tracing.end");
      await done;
      c.on("Tracing.dataCollected");
      c.on("Tracing.tracingComplete");
      fs.writeFileSync(`${prefix}-${s.trace}.json`, JSON.stringify(events));
      console.log("traced", events.length, "events to", `${prefix}-${s.trace}.json`);
    }
    if (s.record) {
      const dir = `${prefix}-${s.record}`;
      fs.rmSync(dir, { recursive: true, force: true });
      fs.mkdirSync(dir, { recursive: true });
      let n = 0;
      const t0 = Date.now();
      c.on("Page.screencastFrame", (p) => {
        fs.writeFileSync(path.join(dir, `${String(n++).padStart(4, "0")}-${Date.now() - t0}.jpg`), Buffer.from(p.data, "base64"));
        c.send("Page.screencastFrameAck", { sessionId: p.sessionId }).catch(() => {});
      });
      await c.send("Page.startScreencast", { format: "jpeg", quality: 70, everyNthFrame: 1 });
      for (const inner of s.during ?? []) await run(inner);
      await sleep(s.ms ?? 1500);
      await c.send("Page.stopScreencast");
      c.on("Page.screencastFrame");
      console.log("recorded", n, "frames to", dir);
    }
  };
  for (const s of steps) await run(s);
  c.close();
} finally {
  if (process.platform === "win32") spawn("taskkill", ["/PID", String(proc.pid), "/T", "/F"], { stdio: "ignore" });
  else proc.kill();
  await sleep(1500);
  try { fs.rmSync(ud, { recursive: true, force: true }); } catch {}
}
