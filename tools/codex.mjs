// node tools/codex.mjs characters/<id> dist/<built-theme> <new-output-dir>
import fs from "node:fs";
import path from "node:path";

const [source, built, output] = process.argv.slice(2);
if (!output) throw new Error("Usage: node tools/codex.mjs <character-dir> <built-theme-dir> <new-output-dir>");
const read = file => fs.readFileSync(path.join(source, file), "utf8");
const character = JSON.parse(read("character.json"));
const settings = JSON.parse(read("codex.json"));
const theme = JSON.parse(fs.readFileSync(path.join(built, "theme.json"), "utf8"));
if (theme.version !== character.version) throw new Error("Build the matching Kettu theme first.");

function shareString(variant) {
  const { codeThemeId, contrast } = settings[variant];
  const p = character.palette[variant];
  const data = {
    codeThemeId,
    theme: {
      accent: p.primary,
      accentSource: "custom",
      contrast,
      fonts: settings.fonts,
      ink: p.text,
      opaqueWindows: true,
      semanticColors: { diffAdded: p.diff.addFg, diffRemoved: p.diff.delFg, skill: p.gold },
      surface: p.bgApp,
    },
    variant,
  };
  return "codex-theme-v1:" + JSON.stringify(data);
}

const mime = { ".webp": "image/webp", ".svg": "image/svg+xml", ".png": "image/png" };
const css = read("codex.css").replace(/url\("([^"]+)"\)/g, (_, file) => {
  const type = mime[path.extname(file)];
  if (!type) throw new Error("Unsupported image type: " + file);
  const bytes = fs.readFileSync(path.join(built, file));
  return `url("data:${type};base64,${bytes.toString("base64")}")`;
});
const script = `// ${character.name} · ${theme.version} · ${theme.license}
(() => {
  const id = ${JSON.stringify(character.id + "-codex-art")};
  const style = document.getElementById(id) ?? document.createElement("style");
  style.id = id;
  style.textContent = ${JSON.stringify(css)};
  document.head.append(style);
})();
`;

const light = shareString("light");
const dark = shareString("dark");
const preview = fs.readFileSync(new URL("./codex-preview.html", import.meta.url), "utf8")
  .replaceAll("{{title}}", character.name)
  .replace("{{art}}", css)
  .replace("{{light}}", light)
  .replace("{{dark}}", dark);

fs.mkdirSync(output);
const write = (name, data) => fs.writeFileSync(path.join(output, name), data);
write("light.txt", light);
write("dark.txt", dark);
write(character.id + "-art.js", script);
write("index.html", preview);
write("使用说明.txt", `${character.name} · Codex 桌面版 · ${theme.version}

原生主题
1. 在 Codex 按 Ctrl+, 进入「设置 → 外观」。如需保留原配色，用「复制主题」将原主题串另存到文本文件。
2. 解压后打开 index.html，选择白昼或夜间，点击「复制主题」。也可以直接复制 light.txt 或 dark.txt 的全部内容。回到 Codex 在对应的浅色或深色主题旁点「导入」，粘贴主题串并提交。
3. 浅色、深色分别导入。选「跟随系统」可自动切换。代码高亮使用内置的 ${settings.light.codeThemeId} 和 ${settings.dark.codeThemeId}。

可选装饰（Windows 版 Codex++）
将 ${character.id}-art.js 放到 %APPDATA%\\Codex++\\user_scripts\\ 下，在 Codex++ 的用户脚本管理中刷新并启用，再重载窗口。只装原生主题时无需此文件。
脚本只向页面添加本地样式和内嵌图片。窗口较矮时隐藏签名，聊天区变窄时立绘随之缩小并隐藏。关闭脚本后重载窗口，即可单独保留配色。

预览页为模拟布局。装饰依赖 Codex 桌面端的界面结构，版本更新后可能需要适配。
${theme.license}
`);
