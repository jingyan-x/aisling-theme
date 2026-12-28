// Builds a Kettu Format 2 theme package from characters/<id>/.
//   node build.mjs [id]          -> dist/<id>/
//   node build.mjs <id> <variant> -> dist/<id>-<variant>/
//     character.json variants.<variant> may set name, version, description, about, tokens,
//     palette.light|dark (palette roles), colors.light|dark (final colour keys) and css (a file
//     appended to theme.css). Give a variant a name with its own ASCII words: Kettu derives the
//     installed theme's id from them, so it installs beside the main theme instead of over it.
// The character folder holds character.json (palette + art recipe), theme.css, decor templates,
// ornaments (pictures, drawn by tools/scroll.mjs) and components (the parts of
// Kettu it draws itself).
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { contrastIssues, parseColor, ratioOf } from "./tools/contrast.mjs";

const ROOT = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));
const id = process.argv[2] ?? "aisling";
const charDir = path.join(ROOT, "characters", id);
const spec = JSON.parse(fs.readFileSync(path.join(charDir, "character.json"), "utf8"));
const variantName = process.argv[3];
const variant = variantName ? spec.variants?.[variantName] : null;
if (variantName && !variant) throw new Error(`character.json has no variant "${variantName}"`);
if (variant) {
  for (const k of ["name", "version", "description", "about"]) if (variant[k] !== undefined) spec[k] = variant[k];
  Object.assign(spec.tokens, variant.tokens ?? {});
  for (const m of ["light", "dark"]) Object.assign(spec.palette[m], variant.palette?.[m] ?? {});
}
const outName = variant ? `${id}-${variantName}` : id;
// Kettu uses the first sentence as the listing summary and the whole text as the intro.
// Its theme parser rejects CR/LF, so preserve paragraph breaks with Unicode line separators.
const description = spec.about
  ? `${spec.description}\n\n${spec.about}`.replace(/\r?\n/g, "\u2028")
  : spec.description;
if (spec.about && Array.from(spec.description).length > 50) throw new Error("Marketplace summary exceeds 50 characters");
if (description?.length > 280) throw new Error("Theme description exceeds 280 characters");

const out = path.join(ROOT, "dist", outName);
const assets = path.join(out, "assets");

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(path.join(assets, "code"), { recursive: true });
fs.mkdirSync(path.join(assets, "decor"), { recursive: true });

// ------------------------------------------------------------------ colour helpers

const hex2 = (n) => Math.round(Math.min(255, Math.max(0, n))).toString(16).padStart(2, "0");
function toRgb(hex) {
  const c = parseColor(hex);
  if (!c) throw new Error(`bad colour ${hex}`);
  return [c.r * 255, c.g * 255, c.b * 255];
}
/** `hex` at `a` (0..1) as rgb(r g b / a%). */
const alpha = (hex, a) => {
  const [r, g, b] = toRgb(hex);
  return `rgb(${Math.round(r)} ${Math.round(g)} ${Math.round(b)} / ${+(a * 100).toFixed(1)}%)`;
};
/** Mix two opaque colours in sRGB, t = share of `b`. */
const mix = (a, b, t) => {
  const [r1, g1, b1] = toRgb(a);
  const [r2, g2, b2] = toRgb(b);
  return `#${hex2(r1 + (r2 - r1) * t)}${hex2(g1 + (g2 - g1) * t)}${hex2(b1 + (b2 - b1) * t)}`.toUpperCase();
};

// ------------------------------------------------------------------ the 181 colour tokens

const ALL_KEYS = `bg-app bg-sidebar bg-surface bg-subtle bg-code-inline bg-code-block bg-hover bg-selected bg-raised queue-back border-default border-subtle border-strong text-primary text-secondary text-tertiary text-placeholder text-disabled icon-default attention attention-dot danger success merged info warning link link-hover danger-tint danger-border success-tint info-tint warning-tint info-tint-hover focus selection edit-ring edit-selection primary-from primary-to primary-hover-from primary-hover-to primary-ring primary-highlight primary-foreground switch-on switch-thumb track control-on send scrollbar-thumb scrim viewer-scrim toast toast-foreground toast-success toast-warning toast-info toast-muted tooltip-bg tooltip-fg tooltip-border mark checker agent-opencode agent-pi agent-other heat-hue heat-0 context-1 context-2 context-3 context-4 context-5 context-6 context-7 limit-ok limit-warn limit-bad usage-green usage-blue usage-orange usage-red syntax-keyword syntax-string syntax-number syntax-function syntax-type syntax-comment diff-add diff-add-word diff-del diff-del-word code-success code-danger code-inline terminal-background terminal-foreground terminal-cursor terminal-selection ansi-black ansi-red ansi-green ansi-yellow ansi-blue ansi-magenta ansi-cyan ansi-white ansi-bright-black ansi-bright-red ansi-bright-green ansi-bright-yellow ansi-bright-blue ansi-bright-magenta ansi-bright-cyan ansi-bright-white message-user-bg message-user-fg message-user-border message-agent-bg message-agent-fg message-agent-border link-underline-color link-underline-hover-color link-icon-bg code-block-header-bg code-block-header-fg code-block-border composer-bg composer-tray-bg composer-border composer-fg composer-send-bg composer-send-fg sidebar-item-fg sidebar-item-hover-bg sidebar-item-hover-fg sidebar-item-active-bg sidebar-item-active-fg sidebar-group-fg tab-track-bg tab-bg tab-fg tab-hover-bg tab-hover-fg tab-active-bg tab-active-fg tab-indicator button-secondary-bg button-secondary-fg button-secondary-hover-bg button-outline-bg button-outline-fg button-outline-border button-ghost-fg button-ghost-hover-bg button-destructive-bg button-destructive-fg switch-off scrollbar-thumb-hover scrollbar-track subagent-bg subagent-border subagent-done subagent-done-bg subagent-done-border subagent-stopped subagent-stopped-bg subagent-stopped-border subagent-failed subagent-failed-bg subagent-failed-border status-dot-running status-dot-active status-dot-waiting status-dot-done status-dot-error status-dot-warning status-dot-idle status-dot-live status-dot-unread`.split(/\s+/);

function colorsFor(p, mode) {
  const dark = mode === "dark";
  const s = p.syntax;
  const ansi = p.ansi;
  const selection = alpha(p.primary, dark ? 0.3 : 0.2);
  const c = {
    "bg-app": p.bgApp,
    "bg-sidebar": p.bgSidebar,
    "bg-surface": p.bgSurface,
    "bg-subtle": p.bgSubtle,
    "bg-code-inline": p.bgCodeInline,
    "bg-code-block": p.bgCodeBlock,
    "bg-hover": p.bgHover,
    "bg-selected": p.bgSelected,
    "bg-raised": p.bgRaised,
    "queue-back": p.bgSubtle,
    "border-default": p.border,
    "border-subtle": p.borderSubtle,
    "border-strong": p.borderStrong,
    "text-primary": p.text,
    "text-secondary": p.text2,
    "text-tertiary": p.text3,
    "text-placeholder": p.text3,
    "text-disabled": p.textDisabled,
    "icon-default": p.text2,
    attention: p.gold,
    "attention-dot": dark ? p.gold : p.primary,
    danger: p.danger,
    success: p.success,
    merged: p.merged,
    info: p.info,
    warning: p.warning,
    link: p.link,
    "link-hover": p.linkHover,
    "danger-tint": p.dangerTint,
    "danger-border": p.dangerBorder,
    "success-tint": p.successTint,
    "info-tint": p.infoTint,
    "warning-tint": p.warningTint,
    "info-tint-hover": p.infoTintHover,
    focus: p.primary,
    selection,
    "edit-ring": p.primary,
    "edit-selection": selection,
    "primary-from": p.primary,
    "primary-to": p.primaryTo,
    "primary-hover-from": p.primaryHover,
    "primary-hover-to": p.primaryHoverTo,
    "primary-ring": alpha(p.primary, dark ? 0.36 : 0.28),
    "primary-highlight": alpha(p.primary, dark ? 0.16 : 0.12),
    "primary-foreground": p.primaryFg,
    "switch-on": p.primary,
    "switch-thumb": dark ? "#F7F4FD" : "#FFFFFF",
    track: p.borderStrong,
    "control-on": p.primary,
    send: p.primary,
    "scrollbar-thumb": p.scrollThumb,
    scrim: dark ? "rgb(5 5 14 / 45%)" : alpha(p.text, 0.16),
    "viewer-scrim": dark ? "rgb(6 6 16 / 92%)" : alpha(mix(p.text, "#000000", 0.35), 0.9),
    toast: p.toast,
    "toast-foreground": p.toastFg,
    "toast-success": "#86DDB6",
    "toast-warning": "#F0C46A",
    "toast-info": "#9FC8F2",
    "toast-muted": "#ABA6BC",
    "tooltip-bg": p.tooltipBg,
    "tooltip-fg": p.tooltipFg,
    "tooltip-border": p.tooltipBorder,
    mark: alpha(dark ? p.gold : p.goldBright, dark ? 0.3 : 0.34),
    checker: alpha(p.text, dark ? 0.07 : 0.06),
    "agent-opencode": p.chart.agents[0],
    "agent-pi": p.chart.agents[1],
    "agent-other": p.chart.agents[2],
    "heat-hue": p.primary,
    "heat-0": alpha(p.text, dark ? 0.07 : 0.065),
    "limit-ok": p.chart.limit[0],
    "limit-warn": p.chart.limit[1],
    "limit-bad": p.chart.limit[2],
    "usage-green": p.chart.usage[0],
    "usage-blue": p.chart.usage[1],
    "usage-orange": p.chart.usage[2],
    "usage-red": p.chart.usage[3],
    "syntax-keyword": s.keyword,
    "syntax-string": s.string,
    "syntax-number": s.number,
    "syntax-function": s.function,
    "syntax-type": s.type,
    "syntax-comment": s.comment,
    "diff-add": alpha(p.diff.addFg, dark ? 0.13 : 0.1),
    "diff-add-word": alpha(p.diff.addFg, dark ? 0.3 : 0.22),
    "diff-del": alpha(p.diff.delFg, dark ? 0.12 : 0.08),
    "diff-del-word": alpha(p.diff.delFg, dark ? 0.3 : 0.2),
    "code-success": p.success,
    "code-danger": p.danger,
    "code-inline": p.codeInline,
    "terminal-background": p.bgCodeBlock,
    "terminal-foreground": p.text,
    "terminal-cursor": p.primary,
    "terminal-selection": selection,
    "message-user-bg": p.bubble,
    "message-user-fg": p.bubbleFg,
    "message-user-border": p.bubbleBorder,
    "message-agent-bg": "transparent",
    "message-agent-fg": p.text,
    "message-agent-border": "transparent",
    "link-underline-color": alpha(p.link, 0.32),
    "link-underline-hover-color": p.linkHover,
    "link-icon-bg": "transparent",
    "code-block-header-bg": p.codeHeaderBg,
    "code-block-header-fg": p.text2,
    "code-block-border": p.border,
    "composer-bg": p.bgSurface,
    "composer-tray-bg": p.bgSubtle,
    "composer-border": p.borderStrong,
    "composer-fg": p.text,
    "composer-send-bg": p.primary,
    "composer-send-fg": p.primaryFg,
    "sidebar-item-fg": p.text2,
    "sidebar-item-hover-bg": p.bgHover,
    "sidebar-item-hover-fg": p.text,
    "sidebar-item-active-bg": p.bgSelected,
    "sidebar-item-active-fg": p.selectedFg,
    "sidebar-group-fg": p.text3,
    "tab-track-bg": p.bgSubtle,
    "tab-bg": "transparent",
    "tab-fg": p.text2,
    "tab-hover-bg": p.bgHover,
    "tab-hover-fg": p.text,
    "tab-active-bg": p.bgSurface,
    "tab-active-fg": p.text,
    "tab-indicator": p.primary,
    "button-secondary-bg": p.bgSubtle,
    "button-secondary-fg": p.text,
    "button-secondary-hover-bg": p.bgHover,
    "button-outline-bg": p.bgSurface,
    "button-outline-fg": p.text,
    "button-outline-border": p.border,
    "button-ghost-fg": p.text2,
    "button-ghost-hover-bg": p.bgHover,
    "button-destructive-bg": p.destructiveBg,
    "button-destructive-fg": p.destructiveFg,
    "switch-off": alpha(p.text, dark ? 0.16 : 0.14),
    "scrollbar-thumb-hover": p.text3,
    "scrollbar-track": "transparent",
    "subagent-bg": p.bgSurface,
    "subagent-border": p.border,
    "subagent-done": p.success,
    "subagent-done-bg": "transparent",
    "subagent-done-border": p.borderSubtle,
    "subagent-stopped": p.text3,
    "subagent-stopped-bg": "transparent",
    "subagent-stopped-border": p.borderSubtle,
    "subagent-failed": p.danger,
    "subagent-failed-bg": "transparent",
    "subagent-failed-border": p.borderSubtle,
    "status-dot-running": p.primary,
    "status-dot-active": p.primary,
    "status-dot-waiting": p.gold,
    "status-dot-done": p.success,
    "status-dot-error": p.danger,
    "status-dot-warning": p.warning,
    "status-dot-idle": alpha(p.text, dark ? 0.2 : 0.18),
    "status-dot-live": p.success,
    "status-dot-unread": dark ? p.teal : p.primary,
  };
  p.chart.context.forEach((col, i) => (c[`context-${i + 1}`] = col));
  const ansiKeys = {
    black: "ansi-black", red: "ansi-red", green: "ansi-green", yellow: "ansi-yellow", blue: "ansi-blue",
    magenta: "ansi-magenta", cyan: "ansi-cyan", white: "ansi-white", brightBlack: "ansi-bright-black",
    brightRed: "ansi-bright-red", brightGreen: "ansi-bright-green", brightYellow: "ansi-bright-yellow",
    brightBlue: "ansi-bright-blue", brightMagenta: "ansi-bright-magenta", brightCyan: "ansi-bright-cyan",
    brightWhite: "ansi-bright-white",
  };
  for (const [k, key] of Object.entries(ansiKeys)) c[key] = ansi[k];

  const missing = ALL_KEYS.filter((k) => c[k] === undefined);
  const extra = Object.keys(c).filter((k) => !ALL_KEYS.includes(k));
  if (missing.length || extra.length) throw new Error(`${mode}: missing ${missing} / unknown ${extra}`);
  for (const [k, v] of Object.entries(c)) if (!parseColor(v)) throw new Error(`${mode}: ${k} = ${v} does not parse`);
  // keep the file in the canonical order
  return Object.fromEntries(ALL_KEYS.map((k) => [k, c[k]]));
}

// ------------------------------------------------------------------ code highlighting (VS Code theme JSON)

function codeTheme(p, mode) {
  const s = p.syntax;
  const rule = (scope, foreground, fontStyle) => ({ scope, settings: fontStyle ? { foreground, fontStyle } : { foreground } });
  return {
    name: `${spec.name} · ${mode === "dark" ? "夜" : "白昼"}`,
    type: mode,
    colors: {
      "editor.background": p.bgCodeBlock,
      "editor.foreground": p.text,
      "editor.selectionBackground": alpha(p.primary, mode === "dark" ? 0.32 : 0.22),
      "editorLineNumber.foreground": p.text3,
      "editorCursor.foreground": p.primary,
    },
    tokenColors: [
      { settings: { foreground: p.text, background: p.bgCodeBlock } },
      rule(["comment", "punctuation.definition.comment"], s.comment, "italic"),
      rule(["keyword", "storage", "storage.type", "storage.modifier", "keyword.control", "keyword.operator.new", "keyword.operator.expression"], s.keyword),
      rule(["string", "string.quoted", "string.template", "punctuation.definition.string"], s.string),
      rule(["constant.character.escape", "string.regexp"], s.regex),
      rule(["constant.numeric", "constant.language", "constant.language.boolean", "constant.other"], s.number),
      rule(["entity.name.function", "support.function", "meta.function-call entity.name.function", "variable.function"], s.function),
      rule(["entity.name.type", "entity.name.class", "support.type", "support.class", "entity.other.inherited-class", "storage.type.primitive"], s.type),
      rule(["variable.parameter", "meta.parameter"], s.parameter, "italic"),
      rule(["variable", "meta.definition.variable", "variable.other.readwrite"], s.variable),
      rule(["variable.other.property", "meta.object-literal.key", "support.type.property-name", "entity.other.attribute-name"], s.property),
      rule(["entity.name.tag", "meta.tag.sgml", "punctuation.definition.tag"], s.tag),
      rule(["keyword.operator", "punctuation.accessor", "punctuation.separator"], s.operator),
      rule(["punctuation", "meta.brace"], s.punctuation),
      rule(["entity.name.namespace", "entity.name.module", "support.module"], s.namespace),
      rule(["markup.heading", "entity.name.section"], s.keyword, "bold"),
      rule(["markup.bold"], s.number, "bold"),
      rule(["markup.italic"], s.string, "italic"),
      rule(["markup.inline.raw", "markup.fenced_code"], s.type),
      rule(["markup.underline.link", "string.other.link"], s.function, "underline"),
      rule(["markup.inserted"], p.diff.addFg),
      rule(["markup.deleted"], p.diff.delFg),
      rule(["invalid"], p.danger, "underline"),
    ],
  };
}

// ------------------------------------------------------------------ art

const src = (rel) => path.join(ROOT, rel);
const webp = (img) => img.webp({ quality: 88, alphaQuality: 92, effort: 6, smartSubsample: true });

// a fixed (seeded) fine grain and slow blotches, for worn ink
async function inkWear(W, H) {
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const g = Buffer.alloc(W * H);
  for (let i = 0; i < g.length; i++) g[i] = Math.round(rnd() * 255);
  const grain = await sharp(g, { raw: { width: W, height: H, channels: 1 } }).blur(0.7).raw().toBuffer();
  const w0 = Math.ceil(W / 24), h0 = Math.ceil(H / 24);
  const b = Buffer.alloc(w0 * h0);
  for (let i = 0; i < b.length; i++) b[i] = Math.round(rnd() * 255);
  const wash = await sharp(b, { raw: { width: w0, height: h0, channels: 1 } }).resize(W, H, { kernel: "cubic" }).blur(6).raw().toBuffer();
  return { grain, wash };
}

async function processArt(name, r) {
  let img = sharp(src(r.from)).ensureAlpha();
  if (r.crop) {
    const { width: W, height: H } = await sharp(src(r.from)).metadata();
    const left = Math.round(r.crop.left * W), top = Math.round(r.crop.top * H);
    const width = Math.min(W - left, Math.round(r.crop.width * W)), height = Math.min(H - top, Math.round(r.crop.height * H));
    img = sharp(await img.extract({ left, top, width, height }).png().toBuffer()).ensureAlpha();
  }
  if (r.trim) img = sharp(await img.trim({ threshold: 1 }).toBuffer()).ensureAlpha();
  if (r.mirror) img = img.flop();
  if (r.maxHeight || r.maxWidth) img = img.resize({ width: r.maxWidth, height: r.maxHeight, fit: "inside", withoutEnlargement: true, kernel: "lanczos3" });
  let buf = await img.png().toBuffer();
  const meta = await sharp(buf).metadata();

  if (r.dissolve) {
    // Turn a figure into mist: blur the picture and lay the blur over it through feathered ellipses.
    const W = meta.width, H = meta.height;
    const grads = r.dissolve.ellipses
      .map((e, i) => `<radialGradient id="g${i}" cx="0.5" cy="0.5" r="0.5"><stop offset="${e.feather}" stop-color="#fff" stop-opacity="1"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>`)
      .join("");
    const shapes = r.dissolve.ellipses.map((e, i) => `<ellipse cx="${e.cx * W}" cy="${e.cy * H}" rx="${e.rx * W}" ry="${e.ry * H}" fill="url(#g${i})"/>`).join("");
    const mask = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><defs>${grads}</defs>${shapes}</svg>`);
    let blurred = await sharp(buf).blur(r.dissolve.blur ?? 40).png().toBuffer();
    blurred = await sharp(blurred).blur(r.dissolve.blur ?? 40).modulate({ brightness: r.dissolve.brightness ?? 0.8 }).png().toBuffer();
    const veil = await sharp(blurred).composite([{ input: mask, blend: "dest-in" }]).png().toBuffer();
    buf = await sharp(buf).composite([{ input: veil, blend: "over" }]).png().toBuffer();
  }

  if (r.eraseEllipse) {
    const { cx, cy, rx, ry, feather } = r.eraseEllipse;
    const W = meta.width, H = meta.height;
    const mask = Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">` +
        `<defs><radialGradient id="g" cx="0.5" cy="0.5" r="0.5">` +
        `<stop offset="${feather}" stop-color="#fff" stop-opacity="1"/><stop offset="1" stop-color="#fff" stop-opacity="0"/>` +
        `</radialGradient></defs>` +
        `<ellipse cx="${cx * W}" cy="${cy * H}" rx="${rx * W}" ry="${ry * H}" fill="url(#g)"/></svg>`,
    );
    buf = await sharp(buf).composite([{ input: mask, blend: "dest-out" }]).png().toBuffer();
  }

  if (r.fade) {
    // Bake soft edges into the picture's alpha, so they travel with it wherever CSS places it.
    // fade.left|right|top|bottom: [[offset 0-1 from that edge, opacity 0-1], ...]
    const W = meta.width, H = meta.height;
    const dir = { left: [0, 0, 1, 0], right: [1, 0, 0, 0], top: [0, 0, 0, 1], bottom: [0, 1, 0, 0] };
    for (const [edge, stops] of Object.entries(r.fade)) {
      const [x1, y1, x2, y2] = dir[edge];
      const s = stops.map(([o, a]) => `<stop offset="${o}" stop-color="#fff" stop-opacity="${a}"/>`).join("");
      const mask = Buffer.from(
        `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><defs><linearGradient id="g" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${s}</linearGradient></defs>` +
          `<rect width="${W}" height="${H}" fill="url(#g)"/></svg>`,
      );
      buf = await sharp(buf).composite([{ input: mask, blend: "dest-in" }]).png().toBuffer();
    }
  }

  if (r.square) {
    const inner = Math.round(r.square * (1 - 2 * (r.padding ?? 0)));
    const fitted = await sharp(buf).resize({ width: inner, height: inner, fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 }, kernel: "lanczos3" }).png().toBuffer();
    const pad = Math.round((r.square - inner) / 2);
    const file = `assets/${name}.png`;
    await sharp(fitted)
      .extend({ top: pad, bottom: r.square - inner - pad, left: pad, right: r.square - inner - pad, background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .png({ compressionLevel: 9 })
      .toFile(path.join(out, file));
    return { [name]: file };
  }

  if (r.tint) {
    const files = {};
    const W = meta.width, H = meta.height;
    const a = await sharp(buf).extractChannel(3).raw().toBuffer();
    for (const [mode, color] of Object.entries(r.tint)) {
      const file = `assets/${name}-${mode}.webp`;
      if (color === "original") {
        // the artwork as it is, its own colours and the shadow baked in under the strokes
        await webp(sharp(buf)).toFile(path.join(out, file));
      } else if (typeof color === "object") {
        // two tones: the strokes in one colour (or the artwork's own, darkened by keepTone), the
        // shadow baked in under them (its low-alpha near-black pixels, told by how dark they are)
        // in another; age wears the ink with a fixed grain and slow blotches
        const px = await sharp(buf).ensureAlpha().raw().toBuffer();
        const S = color.stroke && toRgb(color.stroke), D = toRgb(color.shadow);
        const wear = color.age ? await inkWear(W, H) : null;
        for (let p = 0, i = 0; i < px.length; i += 4, p++) {
          const w = Math.min(1, Math.max(0, (Math.max(px[i], px[i + 1], px[i + 2]) - 40) / 130));
          const c = S ?? [px[i] * color.keepTone, px[i + 1] * color.keepTone, px[i + 2] * color.keepTone];
          for (let k = 0; k < 3; k++) px[i + k] = Math.round(D[k] + (c[k] - D[k]) * w);
          if (wear) px[i + 3] = Math.round(px[i + 3] * (1 - color.age * (0.22 * wear.grain[p] / 255 + 0.28 * (wear.wash[p] / 255) * w)));
        }
        await webp(sharp(px, { raw: { width: W, height: H, channels: 4 } })).toFile(path.join(out, file));
      } else {
        const [R, G, B] = toRgb(color);
        await webp(sharp({ create: { width: W, height: H, channels: 3, background: { r: R, g: G, b: B } } }).joinChannel(a, { raw: { width: W, height: H, channels: 1 } })).toFile(path.join(out, file));
      }
      files[`${name}-${mode}`] = file;
    }
    return files;
  }

  const file = `assets/${name}.webp`;
  await webp(sharp(buf)).toFile(path.join(out, file));
  return { [name]: file };
}

// ------------------------------------------------------------------ decor (SVG templates with {{tokens}})

function renderDecor() {
  const dir = path.join(charDir, "decor");
  if (!fs.existsSync(dir)) return;
  const tokens = spec.decor ?? {};
  for (const file of fs.readdirSync(dir).filter((f) => f.endsWith(".svg"))) {
    const tpl = fs.readFileSync(path.join(dir, file), "utf8");
    for (const [mode, vars] of Object.entries(tokens)) {
      const svg = tpl.replace(/\{\{(\w+)\}\}/g, (_, k) => {
        if (vars[k] === undefined) throw new Error(`decor ${file}: no ${k} for ${mode}`);
        return vars[k];
      });
      fs.writeFileSync(path.join(assets, "decor", file.replace(/\.svg$/, `-${mode === "dark" ? "night" : "day"}.svg`)), svg);
    }
  }
}

// ------------------------------------------------------------------ preview

async function preview() {
  // prefer renders of the built theme (tools/preview.mjs), fall back to the early mockups
  const rendered = (n) => path.join(ROOT, ".preview", `${outName}-${n}-1600.png`);
  const day = fs.existsSync(rendered("day")) ? rendered("day") : path.join(ROOT, "mockups", "day.png");
  const night = fs.existsSync(rendered("night")) ? rendered("night") : path.join(ROOT, "mockups", "night.png");
  if (!fs.existsSync(day) || !fs.existsSync(night)) return undefined;
  const W = 1200, H = 750;
  const a = await sharp(day).resize(W, H).png().toBuffer();
  const b = await sharp(night).resize(W, H).png().toBuffer();
  // night on the right of a gentle diagonal
  const mask = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><polygon points="${W * 0.56},0 ${W},0 ${W},${H} ${W * 0.44},${H}" fill="#fff"/></svg>`);
  const nightCut = await sharp(b).composite([{ input: mask, blend: "dest-in" }]).png().toBuffer();
  await sharp(a).composite([{ input: nightCut }]).png({ compressionLevel: 9 }).toFile(path.join(assets, "preview.png"));
  return "assets/preview.png";
}

// ------------------------------------------------------------------ assemble

const files = {};
for (const [name, recipe] of Object.entries(spec.art)) Object.assign(files, await processArt(name, recipe));
// bundled font faces (OFL), copied as they are
if (fs.existsSync(path.join(charDir, "fonts"))) {
  fs.mkdirSync(path.join(assets, "fonts"), { recursive: true });
  for (const f of fs.readdirSync(path.join(charDir, "fonts")).filter((n) => /\.(woff2|ttf|otf)$/i.test(n)))
    fs.copyFileSync(path.join(charDir, "fonts", f), path.join(assets, "fonts", f));
}
renderDecor();
if (fs.existsSync(path.join(charDir, "ornaments"))) fs.cpSync(path.join(charDir, "ornaments"), path.join(assets, "decor"), { recursive: true });
const previewFile = await preview();

const light = colorsFor(spec.palette.light, "light");
const dark = colorsFor(spec.palette.dark, "dark");
// final colour keys the palette roles do not reach (character.json colors, then a variant's)
Object.assign(light, spec.colors?.light ?? {}, variant?.colors?.light ?? {});
Object.assign(dark, spec.colors?.dark ?? {}, variant?.colors?.dark ?? {});
fs.writeFileSync(path.join(assets, "code", "aisling-day.json"), JSON.stringify(codeTheme(spec.palette.light, "light"), null, 1));
fs.writeFileSync(path.join(assets, "code", "aisling-night.json"), JSON.stringify(codeTheme(spec.palette.dark, "dark"), null, 1));

const theme = {
  kettuTheme: 2,
  name: spec.name,
  author: spec.author,
  version: spec.version,
  license: spec.license,
  description,
  ...(previewFile ? { preview: previewFile } : {}),
  fonts: spec.fonts ?? { ui: "system", prose: "system", heading: "system", code: "jetbrains-mono" },
  tokens: spec.tokens,
  window: { material: "none", opacity: 1 },
  options: spec.options,
  light: {
    colors: light,
    code: "assets/code/aisling-day.json",
    icons: { app: files["icon-day"] },
    backgrounds: spec.backgrounds.light,
  },
  dark: {
    colors: dark,
    code: "assets/code/aisling-night.json",
    icons: { app: files["icon-night"] },
    backgrounds: spec.backgrounds.dark,
  },
};
fs.writeFileSync(path.join(out, "theme.json"), JSON.stringify(theme, null, 2) + "\n");
fs.copyFileSync(path.join(charDir, "theme.css"), path.join(out, "theme.css"));
if (variant?.css) fs.appendFileSync(path.join(out, "theme.css"), "\n" + fs.readFileSync(path.join(charDir, variant.css), "utf8"));

// the parts of Kettu this theme draws itself
if (fs.existsSync(path.join(charDir, "components"))) fs.cpSync(path.join(charDir, "components"), path.join(out, "components"), { recursive: true });

// decor templates are rendered for both modes; drop the renders the stylesheet never uses
{
  const cssText = fs.readFileSync(path.join(out, "theme.css"), "utf8");
  for (const f of fs.readdirSync(path.join(assets, "decor"))) if (!cssText.includes(`assets/decor/${f}`)) fs.rmSync(path.join(assets, "decor", f));
}

// ------------------------------------------------------------------ checks

let failed = false;
const report = (ok, msg) => {
  console.log(`${ok ? "  ok " : "  !! "} ${msg}`);
  if (!ok) failed = true;
};

console.log(`\nBuilt dist/${outName}`);
for (const [mode, colors] of [["light", light], ["dark", dark]]) {
  const flat = contrastIssues(colors);
  report(flat.length === 0, `${mode}: flat colours, Kettu contrast pairs — ${flat.length ? flat.map((i) => `${i.fg}/${i.bg} ${i.ratio.toFixed(2)}`).join(", ") : "all ≥ 4.5 (3 for controls)"}`);
  const withArt = contrastIssues(colors, { backgrounds: theme[mode].backgrounds, window: theme.window });
  console.log(`  ..  ${mode}: Kettu's worst-case art model flags ${withArt.length} pairs (expected: the standee is not veiled; readability is kept by the CSS fade instead)`);
  // extra pairs Kettu does not check but a reader sees
  const p = spec.palette[mode];
  const extra = [
    ["syntax comment / code block", p.syntax.comment, p.bgCodeBlock],
    ["syntax punctuation / code block", p.syntax.punctuation, p.bgCodeBlock],
    ["syntax parameter / code block", p.syntax.parameter, p.bgCodeBlock],
    ["syntax property / code block", p.syntax.property, p.bgCodeBlock],
    ["syntax operator / code block", p.syntax.operator, p.bgCodeBlock],
    ["syntax regex / code block", p.syntax.regex, p.bgCodeBlock],
    ["diff add / add row", p.diff.addFg, mix(p.bgCodeBlock, p.diff.addFg, mode === "dark" ? 0.13 : 0.1)],
    ["diff del / del row", p.diff.delFg, mix(p.bgCodeBlock, p.diff.delFg, mode === "dark" ? 0.12 : 0.08)],
    ["bubble text / bubble", p.bubbleFg, p.bubble],
    ["selected item / selected", p.selectedFg, p.bgSelected],
    ["code header text / header", p.text2, p.codeHeaderBg],
    ["tertiary / selected", p.text3, p.bgSelected],
    ["link / code block", p.link, p.bgCodeBlock],
    ["gold / sidebar", p.gold, p.bgSidebar],
    // Kettu lays --on-fill (white unless theme.css overrides it) on solid fills such as the
    // Overview count pill (attention-dot) and send fills
    ["on-fill / attention-dot (count pill)", p.onFill ?? "#FFFFFF", mode === "dark" ? p.gold : p.primary],
    ["on-fill / send", p.onFill ?? "#FFFFFF", p.primary],
    ...Object.entries(p.ansi)
      .filter(([k]) => !/black|white/i.test(k) || (mode === "light" ? /black/i.test(k) : /white/i.test(k)))
      .map(([k, v]) => [`ansi ${k} / terminal`, v, p.bgCodeBlock]),
  ];
  for (const [label, fg, bg] of extra) {
    const r = ratioOf(fg, bg);
    if (r < 4.5) report(false, `${mode}: ${label} ${r.toFixed(2)}`);
  }
}

// package limits and CSS sanity (mirrors the rules in Kettu's validateThemeCss)
const all = [];
(function walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const f = path.join(d, e.name);
    e.isDirectory() ? walk(f) : all.push(f);
  }
})(out);
const bytes = all.reduce((n, f) => n + fs.statSync(f).size, 0);
report(all.length <= 500 && bytes <= 25 * 1024 * 1024, `${all.length} files, ${(bytes / 1048576).toFixed(2)} MiB (limit 500 / 25 MiB)`);

const css = fs.readFileSync(path.join(out, "theme.css"), "utf8");
const ALLOWED = new Set(["media", "supports", "container", "keyframes", "-webkit-keyframes", "font-face", "layer", "starting-style", "scope", "property"]);
const noComments = css.replace(/\/\*[\s\S]*?\*\//g, "");
for (const m of noComments.matchAll(/@([a-z-]+)/gi)) if (!ALLOWED.has(m[1].toLowerCase())) report(false, `theme.css: @${m[1]} is not allowed`);
for (const m of noComments.matchAll(/url\(([^)]*)\)/g)) {
  const ref = m[1].trim().replace(/^['"]|['"]$/g, "");
  if (!/^['"]/.test(m[1].trim())) report(false, `theme.css: url(${m[1]}) must be a quoted string`);
  else if (!fs.existsSync(path.join(out, ref))) report(false, `theme.css: missing asset ${ref}`);
}
for (const m of noComments.matchAll(/content\s*:\s*(['"])(.+?)\1/g)) report(false, `theme.css: content must be empty, found "${m[2]}"`);
if (/expression\(|element\(|image-rect\(|behavior\s*:|-moz-binding/i.test(noComments)) report(false, "theme.css: forbidden function or property");
for (const [mode, v] of Object.entries({ light: theme.light, dark: theme.dark })) {
  for (const ref of [v.code, v.icons.app, ...Object.values(v.backgrounds ?? {}).map((b) => b.src)]) {
    if (!fs.existsSync(path.join(out, ref))) report(false, `${mode}: missing ${ref}`);
  }
}
for (const face of theme.fonts?.faces ?? []) if (!fs.existsSync(path.join(out, face.src))) report(false, `font ${face.family}: missing ${face.src}`);
const families = new Set(["system", "inter", "source-serif-4", "jetbrains-mono", ...(theme.fonts?.faces ?? []).map((f) => f.family)]);
for (const o of theme.options ?? [])
  for (const c of o.choices ?? [])
    for (const [slot, fam] of Object.entries(c.patch?.fonts ?? {})) if (!families.has(fam)) report(false, `option ${o.id}/${c.value}: font ${slot} = ${fam} is neither built in nor bundled`);
if ((theme.options ?? []).length > 8) report(false, `${theme.options.length} options (Kettu allows 8)`);
for (const o of theme.options ?? [])
  for (const c of o.choices ?? [])
    for (const v of ["light", "dark"])
      for (const b of Object.values(c.patch?.[v]?.backgrounds ?? {})) if (b.src && !fs.existsSync(path.join(out, b.src))) report(false, `option ${o.id}/${c.value}: missing ${b.src}`);

console.log(failed ? "\nBuild finished WITH PROBLEMS\n" : "\nBuild OK\n");
process.exitCode = failed ? 1 : 0;
