// node tools/codex.mjs characters/aisling <Kettu theme> <new output directory>
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const [source, built, output] = process.argv.slice(2);
if (!output) throw new Error("Usage: node tools/codex.mjs <character> <Kettu theme> <new output>");
const read = file => fs.readFileSync(path.join(source, file), "utf8");
const { dark, fonts, version, typography } = JSON.parse(read("codex.json"));
const { name, options, license, dark: { colors: c }, version: base } = JSON.parse(fs.readFileSync(path.join(built, "theme.json"), "utf8"));
const id = path.basename(source);
const diffColor = key => "#" + c[key].match(/\d+/g).slice(0,3).map(n => Number(n).toString(16).padStart(2,"0")).join("");
const share = "codex-theme-v1:" + JSON.stringify({
  codeThemeId: dark.codeThemeId, variant: "dark",
  theme: {
    accent: c["primary-from"], accentSource: "custom", contrast: dark.contrast,
    fonts, ink: c["text-primary"], opaqueWindows: true, surface: c["bg-app"],
    semanticColors: { diffAdded: diffColor("diff-add-word"), diffRemoved: diffColor("diff-del-word"), skill: c["attention-dot"] },
  },
});

const asset = file => path.join(built, file);
const { tokens } = options.flatMap(o => o.choices ?? []).find(c => c.value === typography).patch;
const fontDir = path.join(source, "modern-fonts");
const faceRules = fs.readdirSync(fontDir).filter(file => file.endsWith(".ttf")).map(file => {
  const family = file.startsWith("JetBrains") ? "JetBrains Mono" : "Plus Jakarta Sans";
  const style = file.includes("Italic") ? "italic" : "normal";
  const data = fs.readFileSync(path.join(fontDir,file)).toString("base64");
  return `@font-face{font-family:"${family}";font-style:${style};font-weight:200 800;font-display:swap;src:url(data:font/ttf;base64,${data}) format("truetype")}`;
}).join("\n");
const typeRules = `
html[data-theme="dark"] :is([data-app-shell-main-pane], [data-sidebar-navigation-root], [data-app-shell-focus-area="right-panel"]) {
  font-family: ${fonts.ui};
  letter-spacing: ${tokens["letter-spacing-ui"]}em;
  & :is(.markdown, [data-message-author-role="assistant"]) {
    font-family: ${fonts.content};
    line-height: ${tokens["line-height-prose"]};
  }
  & :is(h1, h2, h3, h4) { letter-spacing: ${tokens["letter-spacing-heading"]}em }
  & :is(pre, code, kbd) { font-family: ${fonts.code}; letter-spacing: normal }
}`;
const css = read("codex.css").replace(/url\("([^"]+)"\)/g, (_, file) => {
  const type = file.endsWith(".svg") ? "svg+xml" : "webp";
  return `url("data:image/${type};base64,${fs.readFileSync(asset(file)).toString("base64")}")`;
});
const script = `// ${name} · ${version} · ${license}
(() => {
  const artwork = "scene"; // 回眸 scene，夜装 portrait
  const id = ${JSON.stringify(id + "-codex-art")};
  const style = document.getElementById(id) ?? document.createElement("style");
  style.id = id;
  style.textContent = ${JSON.stringify(faceRules + typeRules + css)};
  document.documentElement.dataset.aisArt = artwork;
  document.head.append(style);
})();
`;
const html = fs.readFileSync(new URL("./codex-preview.html", import.meta.url), "utf8")
  .replaceAll("{{title}}", name).replace("{{type}}", faceRules + typeRules)
  .replace("{{art}}", css).replace("{{dark}}", share);
fs.mkdirSync(output);
const write = (file, data) => fs.writeFileSync(path.join(output,file),data);
write("dark.txt",share);
fs.cpSync(fontDir,path.join(output,"fonts"),{recursive:true});
write(id + "-art.js",script);
write("index.html",html);

// Theme Inject accepts local image assets and numeric decoration positions.
const stage = fs.mkdtempSync(path.join(output, ".skin-"));
const embedFonts = fileURLToPath(new URL("./embed-fonts.py", import.meta.url));
execFileSync("python", [embedFonts, fontDir, path.join(stage, "custom.css")], {stdio:"inherit"});
const images = path.join(stage, "assets");
fs.mkdirSync(images);
const scene = dark.scene;
fs.copyFileSync(asset(scene), path.join(images, "scene.webp"));
const signature = await sharp(asset(dark.signature)).resize(332).png().toBuffer();
await sharp(asset(dark.orbit), {density:144}).composite([{input:signature,gravity:"centre"}])
  .png().toFile(path.join(images, "signature.png"));
const skin = {
  schemaVersion: 2, id: id + "-night", name: name + " · 夜", version, baseMode: "dark",
  customCss: "custom.css",
  typography: {uiFont: fonts.ui, monoFont: fonts.code, scale:1, lineHeight:tokens["line-height-prose"]},
  compatibility: {engine: ">=0.1.0"}, description: license,
  tokens: {
    appBackground:c["bg-app"], sidebarBackground:c["bg-sidebar"], contentBackground:c["bg-app"],
    elevatedBackground:c["bg-raised"], inputBackground:c["composer-bg"], hoverBackground:c["bg-hover"],
    activeBackground:c["bg-selected"], foreground:c["text-primary"], mutedForeground:c["text-secondary"],
    subtleForeground:c["text-tertiary"], border:c["border-default"], accent:c["primary-from"],
    accentForeground:c["primary-foreground"], selection:c["bg-selected"], link:c.link,
    success:c.success,warning:c.warning,danger:c.danger,codeBackground:c["bg-code-block"],codeForeground:c["text-primary"]
  },
  skin: {enabled:true, decorations:[
    {asset:"assets/signature.png",region:"sidebar",anchor:"bottom-right",width:240,offsetX:12,offsetY:52,opacity:1,layer:0},
    {asset:"assets/scene.webp",region:"content",anchor:"bottom-right",width:620,offsetX:8,offsetY:8,hiddenBelow:1050,opacity:.85,layer:0}
  ]}
};
fs.writeFileSync(path.join(stage,"theme.json"), JSON.stringify(skin,null,2));
execFileSync("python",["-m","zipfile","-c",path.resolve(output,"theme-inject.zip"),"theme.json","custom.css","assets"],{cwd:stage});
for (const file of ["theme.json","custom.css","assets/signature.png","assets/scene.webp"]) fs.unlinkSync(path.join(stage,file));
fs.rmdirSync(images);
fs.rmdirSync(stage);
write("使用说明.txt",`${name} · 暗黑模式 · 基于 Kettu ${base}

默认使用「Claude 现代」排版。界面、标题和正文为 Plus Jakarta Sans，代码为 JetBrains Mono，中文回退到系统字体。Theme Inject、预览和 Codex++ 均内嵌字体。仅用原生版时，可选中 fonts 目录的四个 TTF 文件，右键安装后重启 Codex。
打开 index.html，点击「复制主题」，在 Codex 设置 → 外观选择深色，导入主题串。也可直接复制 dark.txt 全文。
图像装饰任选一种。预览页的回眸、夜装和面板按钮仅用于模拟。

1. Codex++ 用户将 ${id}-art.js 放入 %APPDATA%\\Codex++\\user_scripts，启用后重载。已有旧版请先禁用旧脚本。
   默认回眸。将脚本开头的 artwork 从 "scene" 改为 "portrait" 可换成夜装。宽度不超过 1320px 隐藏人物，高度不超过 760px 隐藏签名。右侧面板使用梦境海报。
2. 在 Theme Inject 主题库导入 theme-inject.zip，选中爱丝琳并信任该主题的自定义 CSS，然后应用。更新后需重新授权新 CSS。内嵌常规、斜体可变字体，覆盖常用西文和代码符号。该版本提供回眸与星轨签名，切换浅色前请关闭皮肤。

${license}`);
