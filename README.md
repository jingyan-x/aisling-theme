<img align="right" src="logo.png" width="136" alt="爱丝琳 · 白昼">

# 爱丝琳 · Aisling for Kettu

《重返未来：1999》爱丝琳的日夜双主题。白昼用羊皮纸底，配青蓝和金色点缀；夜间用午夜靛紫、淡紫和暖金色。白昼的立绘站在金色星环前，夜间默认是回眸场景（也可以换成夜皮肤立绘），都固定在窗口右侧，浅色、深色的立绘浓度分开设置。新建会话页同样有她，市场、总览、用量等页面只保留光晕。侧边面板以满色的梦境海报为底，内容为半透明磨砂玻璃；面板从右侧滑入，盖住立绘，对话栏与悬浮看板随之平滑让位，两边用不透明的分隔条隔开。侧栏左下角是她的手写签名，可选朱红、梦魇绯或金色，日夜各有一套配色，都保留原画的文字阴影。

**[下载 Kettu 版 0.2.0](https://github.com/jingyan-x/aisling-theme/releases/download/v0.2.0-kettu/aisling-0.2.0-kettu.zip)**　·　[Codex 版](https://github.com/jingyan-x/aisling-theme/tree/codex)　·　[全部版本](https://github.com/jingyan-x/aisling-theme/releases)

<br clear="right">

![Kettu 主题日夜实机预览](themes/aisling-kettu/assets/preview.png)

## 安装

在 Kettu 的「安装主题 → 从文件安装」中选中 `aisling-0.2.0-kettu.zip`，无需解压。也可以从本地仓库导入 [themes/aisling-kettu](themes/aisling-kettu) 文件夹。

默认字体风格为「Claude 现代（人文无衬线）」，签名颜色为朱红，立绘浓度浅色、深色都是 0.6：「立绘浓度 · 浅色」管白昼立绘，「立绘浓度 · 深色」管夜间回眸和夜皮肤立绘。升级后，Kettu 会优先使用你已保存的主题选项；从 0.1.x 升级时，原来的「立绘浓度」只作用于浅色，深色需要重新调一次。要使用主题字体，请将「设置 → 外观 → 字体」保持为默认。

## 版本

| 平台 | 分支 | 版本标签 | 安装包 |
| --- | --- | --- | --- |
| Kettu | `main` | `v0.2.0-kettu` | [aisling-0.2.0-kettu.zip](https://github.com/jingyan-x/aisling-theme/releases/download/v0.2.0-kettu/aisling-0.2.0-kettu.zip) |
| Codex | [`codex`](https://github.com/jingyan-x/aisling-theme/tree/codex) | `v0.1.5-codex` | [aisling-0.1.5-codex.zip](https://github.com/jingyan-x/aisling-theme/releases/download/v0.1.5-codex/aisling-0.1.5-codex.zip) |

上表只列正式版，测试版在[全部版本](https://github.com/jingyan-x/aisling-theme/releases)里，标为 Pre-release。

### 版号规则

- 正式版的版号为 `0.x.y`，在 GitHub 上标为 Latest。
- 两个正式版之间的每次修改都发测试版，版号后加字母：`0.1.7a`、`0.1.7b`……每修一次，字母往后进一位。测试版发成 Pre-release，不标 Latest。
- 确认转正后，去掉字母发正式版 `0.1.7`。正式版只保留各测试版中确实起作用的改动，下一轮测试从 `0.1.8a` 开始。
- 标签和安装包名带平台后缀，例如 `v0.1.7a-kettu`、`aisling-0.1.7a-kettu.zip`。
- Kettu 要求主题包的 `version` 是 semver，所以 [character.json](characters/aisling/character.json) 里写 `0.1.7-a`，安装后 Kettu 显示的也是它。按 semver，`0.1.7-a` < `0.1.7-b` < `0.1.7`，正式版排在它所有测试版之后。
- 测试版只提交源文件和标签。README 与 [themes/aisling-kettu](themes/aisling-kettu) 只在发正式版时更新。

## 维护

角色配色和素材配方在 [character.json](characters/aisling/character.json)，侧栏、立绘与侧边面板在 [theme.css](characters/aisling/theme.css)。发布目录保留处理好的图片和字体，原图由本地维护。

要从原图重新构建 Kettu 版，在新工作目录中按配方准备 `raw/`，然后运行 `npm ci` 和 `node build.mjs aisling`。输出在 `dist/aisling`。

要从本分支的成品导出 Codex 版，可直接运行以下命令。最后一个参数指定新的输出目录。

```sh
node tools/codex.mjs characters/aisling themes/aisling-kettu aisling-codex
```

仅供私人使用。角色与美术素材 © Bluepoch。随附字体采用 SIL Open Font License 1.1。
