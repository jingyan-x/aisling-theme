<img align="right" src="logo.png" width="136" alt="爱丝琳 · 白昼">

# 爱丝琳 · Aisling for Codex

白昼用羊皮纸与青蓝色，夜间用午夜靛紫与淡紫色。原生主题包含界面配色、字体及代码高亮。可选的 Codex++ 装饰为侧栏加上金色签名与星轨，并在对话右侧显示对应的日夜立绘。

**[下载 Codex 版 0.1.5](https://github.com/jingyan-x/aisling-theme/releases/download/v0.1.5-codex/aisling-0.1.5-codex.zip)**　·　[Kettu 主分支](https://github.com/jingyan-x/aisling-theme/tree/main)　·　[全部版本](https://github.com/jingyan-x/aisling-theme/releases)

<br clear="right">

![启用 Codex++ 装饰的夜间模拟预览](docs/codex.png)

## 导入原生主题

1. 解压 `aisling-0.1.5-codex.zip`，打开 `index.html`。选择白昼或夜间，点「复制主题」。
2. 在 Codex「设置 → 外观」中找到对应的浅色或深色主题，点「导入」，粘贴主题串并提交。
3. 分别导入两套后，可以选择跟随系统切换。

也可以直接复制 [浅色主题串](themes/aisling-codex/light.txt) 或 [深色主题串](themes/aisling-codex/dark.txt)。浅色使用 Rosé Pine 高亮，深色使用 Tokyo Night。

## 可选的 Windows 装饰

将 `aisling-art.js` 放到 `%APPDATA%\Codex++\user_scripts\`，在 Codex++ 用户脚本管理中刷新并启用，然后重载窗口。脚本仅添加本地样式和内嵌图片。禁用并重载即可保留原生配色、移除装饰。

原生主题已用 Codex Windows 26.1215 的导入逻辑验证。装饰在浏览器模拟布局中检查，实际显示取决于客户端界面结构。

## 维护

配色预设在 [codex.json](characters/aisling/codex.json)，装饰样式在 [codex.css](characters/aisling/codex.css)。重新导出时，将[同版 Kettu 包](https://github.com/jingyan-x/aisling-theme/releases/download/v0.1.5-kettu/aisling-0.1.5-kettu.zip)解压到 `aisling-kettu` 目录，在仓库根目录运行以下命令。

```sh
node tools/codex.mjs characters/aisling aisling-kettu aisling-codex
```

仅供私人使用。角色与美术素材 © Bluepoch。
