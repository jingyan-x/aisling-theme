// Renders dist/<id> inside a Kettu-like page skeleton and screenshots it with headless Chrome.
//   node tools/preview.mjs [id]      -> .preview/<id>-<scene>.png
// The skeleton copies the class names, regions and slots the theme CSS hooks into (ks-session,
// ks-thread__column, data-kettu-region, data-theme-bg-region, data-streamdown, ...). It is an
// approximation for tuning, not the real app.
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "..");
const id = process.argv[2] ?? "aisling";
const dist = path.join(ROOT, "dist", id);
const outDir = path.join(ROOT, ".preview");
fs.mkdirSync(outDir, { recursive: true });
const theme = JSON.parse(fs.readFileSync(path.join(dist, "theme.json"), "utf8"));

const CHROME = ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"].find((p) => fs.existsSync(p));
if (!CHROME) throw new Error("No Chrome or Edge found");

// PREVIEW_SCENES='[{"name":"x","mode":"dark","w":1600,"h":1000,"css":"..."}]' renders only those;
// `css` is appended after theme.css, and /__preview/... serves files from .preview/ for trials.
const scenes = process.env.PREVIEW_SCENES ? JSON.parse(process.env.PREVIEW_SCENES) : [
  { name: "day-1600", mode: "light", w: 1600, h: 1000 },
  { name: "night-1600", mode: "dark", w: 1600, h: 1000 },
  { name: "night-1920", mode: "dark", w: 1920, h: 1080 },
  { name: "day-1920", mode: "light", w: 1920, h: 1080 },
  { name: "day-panel-1600", mode: "light", w: 1600, h: 1000, panel: true },
  { name: "night-scene-1600", mode: "dark", w: 1600, h: 1000, art: "assets/scene-night.webp" },
  { name: "night-1280", mode: "dark", w: 1280, h: 800 },
];

function vars(mode) {
  const v = theme[mode];
  const lines = Object.entries(v.colors).map(([k, c]) => `--${k}: ${c};`);
  const px = (n) => (typeof n === "number" ? `${n}px` : n);
  for (const [k, t] of Object.entries(theme.tokens ?? {})) lines.push(`--${k}: ${/^(line-height|letter-spacing|weight|motion|type|spacing-scale|link-underline$)/.test(k) ? t : px(t)};`);
  return lines.join("\n");
}

const syn = (cls, text) => `<span class="${cls}">${text}</span>`;

// The side panel's body, by pane, in Kettu's real structure. The terminal is a canvas painted
// opaque with --terminal-background, as xterm's renderer does (Kettu leaves allowTransparency
// off), with xterm's overview ruler and its default white 1px outline.
const paneBody = (s) => {
  if (s.pane === "terminal")
    return `<div class="kp-tbox"><div class="kp-tscreen"><div class="kp-tscreen__xterm"><div class="xterm"><div class="xterm-scrollable-element"></div><div class="xterm-screen"><canvas class="xt"></canvas></div><canvas class="xterm-decoration-overview-ruler"></canvas></div></div></div></div>
<script>
addEventListener('load', () => {
  const css = getComputedStyle(document.documentElement), v = (n) => css.getPropertyValue(n).trim();
  for (const c of document.querySelectorAll('canvas.xt')) {
    const box = c.closest('.kp-tscreen__xterm'); c.width = box.clientWidth; c.height = box.clientHeight;
    const g = c.getContext('2d'); g.fillStyle = v('--terminal-background'); g.fillRect(0, 0, c.width, c.height);
    g.font = '12.5px "JetBrains Mono", Consolas, monospace'; g.textBaseline = 'top';
    const lines = [['--terminal-foreground', 'Windows PowerShell 5.1'], ['--terminal-foreground', 'Copyright (C) Microsoft Corporation.'], ['', ''],
      ['--ansi-green', 'PS E:/Project/Theme> node build.mjs aisling'], ['--terminal-foreground', 'Built dist/aisling'], ['--ansi-cyan', '  ok  light: flat colours'],
      ['--ansi-cyan', '  ok  dark: flat colours'], ['--ansi-yellow', '  ..  21 art pairs (expected)'], ['--ansi-magenta', 'Build OK'], ['--ansi-blue', 'PS E:/Project/Theme> _']];
    lines.forEach(([k, t], i) => { if (!k) return; g.fillStyle = v(k); g.fillText(t, 0, i * 20); });
  }
  // xterm's viewport paints the theme background inline on its scrollable element
  for (const e of document.querySelectorAll('.xterm-scrollable-element')) e.style.backgroundColor = v('--terminal-background');
  for (const r of document.querySelectorAll('canvas.xterm-decoration-overview-ruler')) {
    r.width = 8; r.height = r.parentElement.clientHeight; const g = r.getContext('2d'); g.fillStyle = '#ffffff'; g.fillRect(0, 0, 1, r.height);
  }
});
</script>`;
  if (s.pane === "files")
    return `<div class="kp-files"><div class="kp-files-ws__stage"><div class="kp-rail">▾ characters / aisling<br>&nbsp;&nbsp;character.json<br>&nbsp;&nbsp;theme.css<br>▸ tools</div><div class="kp-doc"><div class="cm-editor"><div class="cm-scroller"><div class="cm-gutters">1<br>2<br>3<br>4<br>5<br>6</div><div class="cm-content">{
  "id": "aisling",
  "name": "爱丝琳 · Aisling",
  "version": "0.1.8",
  "license": "private"
}</div></div></div></div></div></div>`;
  if (s.pane === "git")
    return `<div style="flex:1;min-height:0;background:var(--bg-app);padding:12px;font-size:13px;color:var(--text-primary)">main · 2 个改动<div style="margin-top:10px;background:var(--bg-surface);border-radius:8px;padding:10px;color:var(--text-secondary)">M characters/aisling/theme.css<br>M build.mjs</div><div style="margin-top:10px;background:var(--bg-code-block);border-radius:8px;padding:10px;font-family:Consolas">+ backdrop-filter: blur(10px);</div></div>`;
  if (s.pane === "chat")
    return `<div class="kc-rail"><div class="kc-empty"><div class="kc-empty__title">✳ 问 Claude Code 一句</div><ul class="kc-empty__lines"><li>看得到这个会话到现在的全部对话，连正在跑的这一轮，只缺还在写的那条回复</li><li>不打断它，问答也不进对话</li><li>不用工具；要查文件、跑命令，请在主对话里说</li><li>用这个会话的额度，和主会话共用缓存</li></ul></div><div class="kc-box">问点什么…</div></div>`;
  return `<div class="kp-body ui-as-panel__body panel-empty"><b>在侧边面板里打开</b><p>会话旁边打开的东西都排在一排标签里，智能体打开的也在这里。</p><div role="menu" data-surface-list="s1"><div>终端<small>T</small></div><div>网页<small>P</small></div><div>文件<small>F</small></div><div>Git<small>G</small></div><div>产物<small>A</small></div><div>侧聊<small>Ctrl+/</small></div></div></div>`;
};
const otherPage = (s) => {
  const rows = [["Linear", "Find and manage issues, projects, and documents"], ["性能优化", "先测出能重复的基线，用分析工具找出真正慢的地方"], ["Claude API", "Reference for the Claude API / Anthropic SDK"], ["Playwright", "Playwright Tools for MCP"], ["故障调查", "收集证据，找到并证明根因交你审阅"], ["Dispatching parallel agents", "Use when facing 2+ independent tasks"]];
  if (s.page === "launch")
    return `<div data-kettu-region="sheet" class="h-full"><div class="launch">
      <h1>新的一周，先做什么？</h1>
      <div class="kettu-composer" data-kettu-region="composer"><div class="ui-ccc"><div class="ui-ccc__body"><div class="ui-ccc__write">描述一个任务…
        <div class="ui-ccc__tools">＋ · Opus High<span data-kettu-slot="composer-send">↑</span></div></div></div></div></div>
      <div class="recent"><small>接着上次继续</small>
        <div>查找往期离散数学作业记录<span>8 小时前完成</span><span>无项目</span></div>
        <div>接手并完成 Claude Code 未完任务<span>8 小时前完成</span><span>Theme</span></div>
        <div>Oracle Cloud 脚本部署协助<span>9 小时前完成</span><span>无项目</span></div></div>
    </div></div>`;
  return `<div data-kettu-region="sheet" class="h-full"><div class="k-mkt-shell" data-rail-mode="docked">
    <nav class="mk4-rail"><b>市场</b><div class="srch">搜索</div>${["发现", "插件", "技能", "MCP 服务器", "工作流", "外观"].map((t, i) => `<div class="it"${i ? "" : " aria-current"}>${t}</div>`).join("")}<div style="height:14px"></div>${["已安装", "更新", "Kettu 内置能力"].map((t) => `<div class="it">${t}</div>`).join("")}</nav>
    <div class="k-mkt-scroll"><div class="k-mkt-page"><h1>发现</h1><small style="color:var(--text-secondary)">装到 这台电脑，它上面的所有智能体都能用。</small>
      <h3>精选</h3><div class="mx-feat">${["GitHub", "测试先行开发", "Telegram Bot 渠道"].map((t) => `<div><i></i><p>${t}</p><small>Kettu · 官方</small><small>一次登录，所有智能体共用。</small></div>`).join("")}</div>
      <h3>开发</h3><div class="mx-rows">${rows.map(([t, d]) => `<div><i></i><p>${t}<small>${d}</small></p><em>安装</em></div>`).join("")}</div>
    </div></div></div></div>`;
};

const page = (s) => {
  const v = theme[s.mode];
  const bg = s.art ?? v.backgrounds.thread.src;
  const wbg = s.art ?? v.backgrounds.window?.src ?? bg;
  return `<!doctype html>
<html lang="zh-CN" data-theme="${s.mode === "dark" ? "dark" : "light"}" data-installed-theme>
<head><meta charset="utf-8">
<style>
:root { ${vars(s.mode)} --prose-size: 15px; --frame-gap: 8px; }
* { box-sizing: border-box; }
html, body { margin: 0; height: 100%; }
body { background: var(--bg-sidebar); color: var(--text-primary); font: 14px/1.5 "Segoe UI", "Microsoft YaHei UI", sans-serif; overflow: hidden; }
.ui-as-app { display: grid; grid-template-columns: ${s.side ?? 272}px minmax(0, 1fr); height: 100vh; }
.kettu-pane-area { position: relative; display: flex; height: 100%; }
#content { flex: 1; min-width: 0; height: 100%; }
.kp-main-col, .kp-main-col__body { height: 100%; }
.kettu-pane-area > [data-panel] { display: flex; }
#content { position: relative; }
.kp-glide-wing-clip { position: absolute; top: 0; bottom: 0; left: calc(100% - 12px); z-index: 0; width: calc(var(--glide-w, 0px) + 8px + 12px); overflow: clip; pointer-events: none; }
.kp-glide-wing { display: block; width: 100%; height: 100%; background: var(--bg-app); border: 1px solid var(--border-subtle); border-left: 0; border-radius: 0 var(--radius-card) var(--radius-card) 0; }
.rp-inner { flex-grow: 1; max-width: 100%; max-height: 100%; height: 100%; overflow: auto; }
.kp-resizer { flex: none; width: 8px; }
.kp-pane[data-kettu-region='side-panel'] { position: relative; display: flex; flex-direction: column; height: 100%; border-radius: var(--radius-card); overflow: hidden; border: 1px solid var(--border-subtle); background-color: var(--bg-app); color: var(--text-secondary); }
.ui-as-side { position: relative; isolation: isolate; display: flex; flex-direction: column; padding: 10px 8px 8px 10px; background: var(--bg-sidebar); }
.side-head { display: flex; align-items: center; gap: 10px; height: 44px; padding: 0 6px; font-weight: 650; font-size: 18px; }
.side-head img { width: 34px; height: 34px; border-radius: 9px; }
.side-new { margin: 6px 4px 12px; height: 34px; border-radius: var(--button-radius); background: var(--bg-surface); border: 1px solid var(--border-default); display: flex; align-items: center; padding: 0 12px; font-weight: 600; }
[data-kettu-slot='sidebar-group'] { color: var(--sidebar-group-fg); font-size: 12px; padding: 10px 10px 4px; }
[data-kettu-slot='sidebar-item'] { display: flex; justify-content: space-between; color: var(--sidebar-item-fg); height: 32px; align-items: center; padding: 0 10px; border-radius: var(--sidebar-item-radius); margin: 1px 2px; }
[data-kettu-slot='sidebar-item'] small { color: var(--text-tertiary); }
[data-kettu-slot='sidebar-item'][aria-current='page'] { background: var(--sidebar-item-active-bg); color: var(--sidebar-item-active-fg); }
[data-kettu-slot='sidebar-item'].hover { background: var(--sidebar-item-hover-bg); color: var(--sidebar-item-hover-fg); }
.side-foot { margin-top: auto; height: 44px; display: flex; align-items: center; padding: 0 10px; color: var(--text-secondary); border-top: 1px solid var(--border-subtle); }
.ui-as-main { container: ui-as-main / inline-size; position: relative; min-width: 0; padding: var(--frame-gap) var(--frame-gap) var(--frame-gap) 0; }
[data-kettu-region='sheet'] { position: relative; height: 100%; border-radius: var(--radius-card); overflow: hidden; background: var(--bg-app); box-shadow: 0 0 0 .5px var(--border-subtle), 0 1px 3px rgb(0 0 0 / 6%); }
.ks-session { display: flex; flex-direction: column; height: 100%; }
.bar { height: 46px; flex: none; display: flex; align-items: center; padding: 0 18px; gap: 10px; color: var(--text-secondary); font-size: 13px; }
.bar b { color: var(--text-primary); font-weight: 600; }
.ks-session-stage { position: relative; display: flex; flex: 1; min-height: 0; }
.ks-session-stage__main { display: flex; flex: 1; flex-direction: column; min-width: 0; min-height: 0; }
.ks-session-stage__body { position: relative; display: flex; flex: 1; flex-direction: column; min-height: 0; }
[data-kettu-region='thread'] { position: relative; isolation: isolate; flex: 1; min-height: 0; }
[data-kettu-region='sheet']::before { content: ''; position: absolute; inset: 0; pointer-events: none; }
.launch { height: 100%; display: flex; flex-direction: column; align-items: center; justify-content: center; padding-bottom: 12vh; }
.launch h1 { font-size: 24px; font-weight: 600; margin: 0 0 24px; }
.launch .kettu-composer { width: min(580px, 100% - 48px); }
.recent { width: min(540px, 100% - 64px); margin-top: 48px; font-size: 13px; color: var(--text-primary); }
.recent small { color: var(--text-tertiary); display: block; margin-bottom: 10px; }
.recent div { display: grid; grid-template-columns: 1fr 120px 60px; height: 32px; align-items: center; }
.recent span { color: var(--text-tertiary); font-size: 11.5px; text-align: right; }
.mk4-rail b { font-size: 14px; margin: 4px 6px 14px; }
.mk4-rail .srch { height: 30px; border-radius: 8px; background: var(--bg-surface); color: var(--text-tertiary); padding: 0 10px; display: flex; align-items: center; margin-bottom: 10px; }
.mk4-rail .it { height: 30px; display: flex; align-items: center; padding: 0 8px; border-radius: var(--sidebar-item-radius); color: var(--sidebar-item-fg); }
.mk4-rail .it[aria-current] { background: var(--bg-selected); color: var(--text-primary); font-weight: 500; }
.k-mkt-scroll { flex: 1; min-width: 0; height: 100%; overflow-y: auto; scrollbar-gutter: stable; }
.k-mkt-page { width: min(888px, 100% - 88px); margin: 0 auto; padding: 30px 0 72px; }
.k-mkt-page h1 { font-size: 22px; margin: 0 0 4px; }
.k-mkt-page h3 { font-size: 15px; margin: 28px 0 12px; }
.mx-feat { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px; }
.mx-feat > div { border: 1px solid var(--border-subtle); background: var(--bg-raised); border-radius: 14px; height: 230px; overflow: hidden; }
.mx-feat > div > i { display: block; height: 72px; background: var(--bg-subtle); }
.mx-feat > div > p { margin: 40px 14px 0; font-weight: 600; } .mx-feat small { display: block; margin: 6px 14px; color: var(--text-secondary); font-size: 12.5px; }
.mx-rows { display: grid; grid-template-columns: 1fr 1fr; gap: 4px 40px; }
.mx-rows > div { display: grid; grid-template-columns: 40px 1fr auto; gap: 14px; align-items: center; height: 68px; border-bottom: 1px solid var(--border-subtle); }
.mx-rows i { width: 40px; height: 40px; border-radius: 10px; background: #2bb5a0; } .mx-rows p { margin: 0; font-weight: 550; } .mx-rows small { color: var(--text-secondary); display: block; font-weight: 400; font-size: 12.5px; }
.mx-rows em { font-style: normal; font-size: 12px; font-weight: 600; padding: 4px 12px; border-radius: 8px; background: var(--bg-surface); }
.kettu-theme-bg { z-index: -1; pointer-events: none; border-radius: inherit; position: absolute; inset: 0; overflow: hidden; }
.kettu-theme-bg__media { pointer-events: none; width: 100%; height: 100%; position: absolute; inset: 0; display: block; }
.scroller { position: absolute; inset: 0; overflow: hidden; }
.ks-thread__column { max-width: var(--thread-column); margin: 0 auto; padding: 18px 32px 32px; }
.ks-composer-gutter { flex: none; padding: 0 32px 22px; }
.ks-composer-column { max-width: var(--thread-column); margin: 0 auto; }
.ui-ccc__write { position: relative; background: var(--composer-bg); border: 1px solid var(--composer-border); border-radius: var(--composer-radius); padding: 14px 16px 10px; color: var(--text-placeholder); min-height: 96px; }
.ui-ccc__tools { display: flex; align-items: center; gap: 12px; margin-top: 22px; color: var(--text-secondary); font-size: 13px; }
[data-kettu-slot='composer-send'] { margin-left: auto; width: 32px; height: 32px; border-radius: 50%; background: var(--composer-send-bg); color: var(--composer-send-fg); display: grid; place-items: center; font-weight: 700; }
.ks-session { --thread-column: calc(48 * var(--prose-size) + 8px); }
.msg-user { display: flex; justify-content: flex-end; margin: 6px 0 18px; }
[data-kettu-slot='message-user-bubble'] { background: var(--message-user-bg); color: var(--message-user-fg); border-radius: var(--message-user-radius); padding: 10px 16px; max-width: 80%; }
.sender { display: flex; gap: 8px; align-items: center; font-weight: 650; margin-bottom: 6px; }
.sender small { color: var(--text-tertiary); font-weight: 400; }
.markdown { font-size: var(--prose-size); line-height: var(--line-height-prose); color: var(--text-primary); }
.markdown code.inline { background: var(--bg-code-inline); color: var(--code-inline); padding: 1px 6px; border-radius: var(--radius-xs); font-family: "JetBrains Mono", "Cascadia Code", Consolas, monospace; font-size: .9em; }
[data-streamdown='heading-2'] { font-size: 1.25em; font-weight: var(--weight-bold); margin: 6px 0 8px; }
[data-streamdown='heading-3'] { font-size: 1.05em; font-weight: 650; margin: 14px 0 6px; }
[data-streamdown='unordered-list'] { list-style: none; padding-left: 0; margin: 6px 0; }
[data-streamdown='list-item'] { position: relative; padding-left: 1.6em; }
[data-streamdown='unordered-list'] > [data-streamdown='list-item']::before { content: ''; position: absolute; top: .72em; width: 5px; height: 5px; border-radius: 50%; background: var(--text-secondary); left: calc(.5333em - 2.5px); }
[data-streamdown='blockquote'] { margin: 12px 0; color: var(--text-secondary); }
[data-streamdown='horizontal-rule'] { margin: 14px 0; }
table { border-collapse: collapse; width: 100%; margin: 12px 0; font-size: 14px; }
th, td { text-align: left; padding: 6px 10px; border-bottom: 1px solid var(--border-subtle); }
[data-streamdown='table-header-cell'] { color: var(--text-secondary); font-weight: 600; }
/* code blocks as Kettu draws them (.block-frame): no border, an inset ring from tokens, a
   scrolling body with the native thin scrollbar */
html { scrollbar-color: var(--scrollbar-thumb) var(--scrollbar-track); scrollbar-width: thin; }
[data-kettu-slot='code-block'] { margin: 12px 0; border-radius: var(--code-block-radius); overflow: hidden; position: relative; background: var(--bg-code-block); box-shadow: inset 0 0 0 var(--code-block-border-width) var(--code-block-border); font-size: 12.5px; }
[data-kettu-slot='code-block-header'] { height: var(--code-block-header-height); display: flex; align-items: center; padding: 0 8px 0 14px; color: var(--code-block-header-fg); background: var(--code-block-header-bg); font-size: 12.5px; }
[data-streamdown='code-block-body'] { font: 12.5px/1.7 "JetBrains Mono", "Cascadia Code", Consolas, monospace; scrollbar-width: thin; padding: 2px 0 11px; overflow-x: auto; }
.block-frame[data-compact] [data-streamdown='code-block-body'] { padding: 10px 0; }
[data-streamdown='code-block-body'] pre { margin: 0; padding: 0; white-space: pre; font: inherit; color: var(--text-primary); }
[data-streamdown='code-block-body'] code > .ln { display: block; padding: 0 14px; }
pre { margin: 0; padding: 12px 16px; font: 13px/1.65 "JetBrains Mono", "Cascadia Code", Consolas, monospace; color: var(--text-primary); }
.k { color: var(--syntax-keyword) } .f { color: var(--syntax-function) } .s { color: var(--syntax-string) } .n { color: var(--syntax-number) } .c { color: var(--syntax-comment); font-style: italic } .t { color: var(--syntax-type) }
.diff { font: 13px/1.7 "JetBrains Mono", Consolas, monospace; }
.diff div { padding: 0 16px; }
.add { background: var(--diff-add); color: var(--success); } .del { background: var(--diff-del); color: var(--danger); }
.tool { margin: 12px 0; border: 1px solid var(--border-default); border-radius: var(--subagent-radius); padding: 9px 14px; color: var(--text-secondary); background: var(--bg-surface); font-size: 13px; }
.ui-as-panel { position: relative; isolation: isolate; display: flex; flex-direction: column; margin: var(--frame-gap) var(--frame-gap) var(--frame-gap) 0; border-radius: 12px; overflow: hidden; background: var(--bg-sidebar); color: var(--text-secondary); }
.ui-as-panel__head { height: 44px; flex: none; display: flex; align-items: center; justify-content: flex-end; padding: 0 14px; gap: 16px; color: var(--text-secondary); }
.ui-as-panel__body { flex: 1; min-height: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px; padding: 0 28px; text-align: center; }
.panel-empty b { color: var(--text-primary); font-weight: 600; }
.panel-empty p { margin: 0; font-size: 12.5px; color: var(--text-secondary); max-width: 230px; }
/* the launcher as Kettu draws it: [data-surface-list] role=menu, rounded-xl bg-popover shadow-menu */
[data-surface-list] { position: relative; isolation: isolate; width: 300px; margin-top: 16px; padding: 5px; border-radius: var(--radius-xl); background-color: var(--bg-raised); box-shadow: 0 0 0 .5px var(--border-default), 0 8px 24px -8px rgb(0 0 0 / 30%); text-align: left; font-size: 13px; }
.kp-head { position: relative; height: 44px; flex: none; display: flex; align-items: center; justify-content: flex-end; padding: 0 14px; gap: 16px; color: var(--text-secondary); }
.kp-head::after { content: ''; position: absolute; inset: auto 0 0; height: 1px; background: var(--border-subtle); }
.kp-tbox { flex: 1; min-height: 0; display: flex; flex-direction: column; position: relative; overflow: hidden; background: var(--terminal-background); }
.kp-tscreen { flex: 1; min-height: 0; padding: 10px 8px 10px 14px; position: relative; }
.kp-tscreen__xterm, .kp-tscreen .xterm { width: 100%; height: 100%; position: relative; }
.xterm-screen { position: relative; }
.xterm-scrollable-element { position: absolute; inset: 0; overflow: hidden; }
.xterm-screen canvas { position: absolute; top: 0; left: 0; }
.xterm-decoration-overview-ruler { position: absolute; top: 0; right: 0; z-index: 8; pointer-events: none; }
.kp-files { flex: 1; min-height: 0; display: flex; flex-direction: column; }
.kp-files-ws__stage { background: var(--bg-surface); flex: 1; min-height: 0; display: flex; flex-direction: column; }
.kp-rail { background: var(--bg-app); flex: none; padding: 8px 10px; font-size: 12.5px; color: var(--text-secondary); line-height: 1.9; }
.kp-doc { background: var(--bg-surface); flex: 1; min-height: 0; position: relative; overflow: hidden; display: flex; }
.cm-editor { display: flex; flex: 1; font: 12.5px/1.7 "JetBrains Mono", Consolas, monospace; }
.cm-scroller { display: flex; flex: 1; }
.cm-gutters { background: #f5f5f5; color: #999; padding: 0 8px; text-align: right; }
html[data-theme="dark"] .cm-gutters { background: #333338; color: #ccc; }
.cm-content { padding: 0 12px; color: var(--text-primary); white-space: pre; }
.kc-rail { flex: 1; min-height: 0; display: flex; flex-direction: column; padding: 12px 14px; }
.kc-empty { gap: 12px; flex-direction: column; margin: auto 0; padding: 0 4px 24px; display: flex; }
.kc-empty__title { font-size: 14px; font-weight: 500; color: var(--text-primary); }
.kc-empty__lines { gap: 7px; font-size: 12.5px; color: var(--text-secondary); flex-direction: column; padding-left: 16px; line-height: 1.45; display: flex; margin: 0; }
.kc-box { border-radius: 14px; background: var(--bg-surface); padding: 12px; color: var(--text-placeholder); font-size: 13px; }
[data-surface-list] div { display: flex; justify-content: space-between; padding: 7px 10px; color: var(--text-primary); }
[data-surface-list] small { color: var(--text-tertiary); }
.panel b { color: var(--text-primary); }
</style>
<link rel="stylesheet" href="/theme.css">
<style>/* the market's own sheet, loaded after the theme as in Kettu */
.k-mkt-shell { --frame: var(--bg-hover); --line: var(--border-subtle); background: var(--bg-app); min-width: 0; height: 100%; display: flex; position: relative; overflow: hidden; }
.mk4-rail { z-index: 1; background: var(--frame); width: 224px; height: 100%; box-shadow: inset -.5px 0 0 var(--line); flex-direction: column; flex: none; padding: 16px 10px 12px 12px; display: flex; position: relative; overflow: hidden; font-size: 13px; }
</style>${s.css ? `<style>${s.css}</style>` : ""}
</head>
<body>
<div data-kettu-region="app">
<div class="kettu-theme-bg" data-theme-bg-region="window" aria-hidden="true"><img class="kettu-theme-bg__media" src="/${wbg}" alt="" style="opacity: ${s.opacity ?? 1}; object-fit: ${s.fit ?? (/scene/.test(wbg) ? "cover" : "contain")}; object-position: right bottom;"></div>
<div class="ui-as ui-as-app" data-panel="${s.panel ? "open" : "closed"}" style="--panel-w: ${s.panelW ?? 360}px">
  <aside class="ui-as-side" data-kettu-region="sidebar">
    <div class="side-head"><img src="/${v.icons.app}" alt="">Kettu</div>
    <div class="side-new">＋ 新建会话</div>
    <div data-kettu-slot="sidebar-group">今天</div>
    <div data-kettu-slot="sidebar-item" aria-current="page">构建时检查对比度 <small>10:42</small></div>
    <div data-kettu-slot="sidebar-item" class="hover">提取立绘主色 <small>10:05</small></div>
    <div data-kettu-slot="sidebar-item">调整代码块高亮 <small>09:16</small></div>
    <div data-kettu-slot="sidebar-group">昨天</div>
    <div data-kettu-slot="sidebar-item">导出浅色主题 <small>18:32</small></div>
    <div data-kettu-slot="sidebar-item">整理角色素材 <small>16:05</small></div>
    <div data-kettu-slot="sidebar-group">过去 7 天</div>
    <div data-kettu-slot="sidebar-item">修正 SVG 图标尺寸 <small>周三</small></div>
    <div data-kettu-slot="sidebar-item">初始化主题项目 <small>周一</small></div>
    <div class="side-foot">⚙ 设置</div>
  </aside>
  <main class="ui-as-main">${s.page ? otherPage(s) : `
  <div class="kettu-pane-area relative"><div id="content" data-panel><div class="min-w-0 rp-inner"><div class="kp-main-col"><div class="kp-main-col__body">
    <div data-kettu-region="sheet">
      <div class="ks-session">
        <div class="bar">Theme › <b>构建时检查对比度</b></div>
        <div class="ks-session-stage">
          <div class="ks-session-stage__main">
            <div class="ks-session-stage__body" data-thread-body="s1">
              <div class="ks-thread" data-kettu-region="thread">
                <div class="kettu-theme-bg" data-theme-bg-region="thread" aria-hidden="true">
                  <img class="kettu-theme-bg__media" src="/${bg}" alt="" style="opacity: 1; object-fit: ${s.fit ?? (/scene/.test(bg) ? "cover" : "contain")}; object-position: right bottom;">
                </div>
                <div class="scroller"><div class="ks-thread__column">
                  <div class="msg-user"><div data-kettu-slot="message-user-bubble">帮我给 build.mjs 加一个对比度检查，低于 4.5:1 时让构建失败。</div></div>
                  <div class="sender">Kettu <small>10:42</small></div>
                  <div class="markdown">
                    <h2 data-streamdown="heading-2">已加入对比度检查</h2>
                    <ul data-streamdown="unordered-list">
                      <li data-streamdown="list-item">在 <code class="inline">build.mjs</code> 中按 WCAG 2 计算每组文字与背景的对比度。</li>
                      <li data-streamdown="list-item">低于 <code class="inline">4.5:1</code> 时输出配色名称和实测值，并中止构建。</li>
                    </ul>
                    <div data-kettu-slot="code-block" class="block-frame"><div data-kettu-slot="code-block-header">JavaScript</div><div data-streamdown="code-block-body"><pre><code><span class="ln">${syn("k", "function")} ${syn("f", "checkContrast")}(name, fg, bg) {</span><span class="ln">  ${syn("k", "const")} ratio = ${syn("f", "contrastRatio")}(fg, bg); ${syn("c", "// WCAG 2")}</span><span class="ln">  ${syn("k", "if")} (ratio &lt; ${syn("n", "4.5")}) ${syn("k", "throw new")} ${syn("t", "Error")}(${syn("s", "`${name} 对比度不足`")});</span><span class="ln">}</span></code></pre></div></div>
                    <div data-kettu-slot="code-block" class="block-frame" data-compact><div data-streamdown="code-block-body"><pre><code><span class="ln">codex-theme-v1:{"codeThemeId":"tokyo-night","theme":{"accent":"#B9A6EE","accentSource":"custom","contrast":62,"fonts":{"ui":null,"code":"JetBrains Mono"},"semanticColors":{"diffAdded":"#86DDB6"}}}</span></code></pre></div></div>
                    <table><thead><tr><th data-streamdown="table-header-cell">检查项</th><th data-streamdown="table-header-cell">对比度</th><th data-streamdown="table-header-cell">结果</th></tr></thead>
                    <tbody><tr><td>正文</td><td>11.74:1</td><td style="color:var(--success)">通过</td></tr><tr><td>次要文字</td><td>6.68:1</td><td style="color:var(--success)">通过</td></tr></tbody></table>
                    <blockquote data-streamdown="blockquote">立绘只在正文列之外显现，靠近文字的一侧渐隐。</blockquote>
                    <div data-kettu-slot="code-block" class="diff"><div class="del">- for (const pair of pairs) logContrast(pair);</div><div class="add">+ for (const p of pairs) checkContrast(p.name, p.fg, p.bg);</div></div>
                    <div class="tool">▸ 已运行 3 个命令 · 2.4 秒</div>
                    <hr data-streamdown="horizontal-rule">
                    <h3 data-streamdown="heading-3">下一步</h3>
                    <p style="color:var(--text-secondary)">在 Kettu 里导入 <span style="color:var(--link)">dist/aisling</span>，分别看白昼和夜。</p>
                  </div>
                </div></div>
              </div>
            </div>
            <div class="ks-composer-gutter"><div class="ks-composer-column">
              <div class="kettu-composer" data-kettu-region="composer"><div class="ui-ccc"><div class="ui-ccc__body"><div class="ui-ccc__write">继续对话，输入 @ 引用文件…
                <div class="ui-ccc__tools">＋ · GPT · 高<span data-kettu-slot="composer-send">↑</span></div></div></div></div></div>
            </div></div>
          </div>
        </div>
      </div>
    </div>
  </div></div></div>${s.glide ? `<span class="kp-glide-wing-clip" style="--glide-w: ${s.glide}px"><span class="kp-glide-wing"></span></span>` : ""}</div>
  ${s.panel ? `<div class="kp-resizer"></div><div data-panel style="flex: none; width: ${s.panelW ?? 360}px"><div class="min-w-0 rp-inner"><div class="kp-pane" data-kettu-region="side-panel" data-side-panel="s1" data-pane="${s.pane ?? "surfaces"}"><header class="kp-head">⤢ ◫</header>${paneBody(s)}</div></div></div>` : ""}
  </div>
`}
  </main>
</div>
</div>
</body></html>`;
};

const MIME = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".webp": "image/webp", ".png": "image/png", ".svg": "image/svg+xml", ".json": "application/json" };
const pages = new Map(scenes.map((s) => [`/__${s.name}.html`, page(s)]));
if (process.env.PREVIEW_DUMP) for (const [k, v] of pages) fs.writeFileSync(path.join(outDir, k.slice(3)), v);
const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split("?")[0]);
  if (pages.has(url)) return res.writeHead(200, { "content-type": MIME[".html"] }).end(pages.get(url));
  if (url.startsWith("/__preview/")) {
    const f = path.join(outDir, url.slice("/__preview/".length));
    if (f.startsWith(outDir) && fs.existsSync(f)) return res.writeHead(200, { "content-type": MIME[path.extname(f)] ?? "application/octet-stream" }).end(fs.readFileSync(f));
    return res.writeHead(404).end();
  }
  const file = path.join(dist, url);
  if (!file.startsWith(dist) || !fs.existsSync(file)) return res.writeHead(404).end();
  res.writeHead(200, { "content-type": MIME[path.extname(file)] ?? "application/octet-stream" }).end(fs.readFileSync(file));
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const port = server.address().port;
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "kettu-preview-"));
try {
  for (const s of scenes) {
    const png = path.join(outDir, `${id}-${s.name}.png`);
    await new Promise((resolve, reject) => {
      // run chrome asynchronously so the server keeps answering
      import("node:child_process").then(({ execFile }) =>
        execFile(CHROME, ["--headless=new", "--disable-gpu", "--disable-lcd-text", `--window-size=${s.w},${s.h}`, "--force-device-scale-factor=1", "--force-color-profile=srgb", "--no-first-run", "--no-default-browser-check", "--disable-extensions", "--disable-background-networking", "--virtual-time-budget=2500", `--user-data-dir=${profile}`, `--screenshot=${png}`, `http://127.0.0.1:${port}/__${s.name}.html`], (err) => (err ? reject(err) : resolve())),
      );
    });
    console.log("wrote", path.relative(ROOT, png));
  }
} finally {
  server.close();
  fs.rmSync(profile, { recursive: true, force: true });
}
