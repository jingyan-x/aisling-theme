// WCAG 2 contrast checks that mirror Kettu's own `contrastIssues` (app.asar, src/shared):
// the same pair table, the same alpha compositing, and the same worst-case model for region
// backgrounds (every image pixel may be pure black or pure white, laid at its opacity over the
// region colour, then the overlay on top).
import fs from "node:fs";

const PAIRS = JSON.parse(fs.readFileSync(new URL("./contrast-pairs.json", import.meta.url), "utf8"));

const clamp = (x) => Math.min(1, Math.max(0, x));

/** Parses #hex, rgb()/rgba() and the first colour stop of a gradient into {r,g,b,a} in 0..1. */
export function parseColor(value) {
  if (typeof value !== "string") return null;
  const v = value.trim().toLowerCase();
  if (v === "transparent") return { r: 0, g: 0, b: 0, a: 0 };
  let m = v.match(/^#([0-9a-f]{3,8})$/);
  if (m) {
    let h = m[1];
    if (h.length === 3 || h.length === 4) h = [...h].map((c) => c + c).join("");
    if (h.length !== 6 && h.length !== 8) return null;
    const n = (i) => parseInt(h.slice(i, i + 2), 16) / 255;
    return { r: n(0), g: n(2), b: n(4), a: h.length === 8 ? n(6) : 1 };
  }
  m = v.match(/^rgba?\((.*)\)$/);
  if (m) {
    const p = m[1].replace("/", " / ").split(/[\s,/]+/).filter(Boolean);
    const ch = (x) => (x.endsWith("%") ? parseFloat(x) / 100 : parseFloat(x) / 255);
    const al = (x) => (x === undefined ? 1 : x.endsWith("%") ? parseFloat(x) / 100 : parseFloat(x));
    return { r: ch(p[0]), g: ch(p[1]), b: ch(p[2]), a: al(p[3]) };
  }
  m = v.match(/(#[0-9a-f]{3,8}|rgba?\([^)]*\))/);
  return m ? parseColor(m[1]) : null;
}

export const composite = (c, under) => ({
  r: c.r * c.a + under.r * (1 - c.a),
  g: c.g * c.a + under.g * (1 - c.a),
  b: c.b * c.a + under.b * (1 - c.a),
  a: 1,
});

export function luminance({ r, g, b }) {
  const f = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

export function contrastRatio(fg, bg) {
  const under = { ...bg, a: 1 };
  const [x, y] = [luminance(composite(fg, under)), luminance(under)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

const BLACK = { r: 0, g: 0, b: 0, a: 1 };
const WHITE = { r: 1, g: 1, b: 1, a: 1 };
const REGION_FOR_BG = { "bg-sidebar": "sidebar", "bg-app": "thread", "bg-surface": "composer" };

function underOverlay(bg, surface, windowBases) {
  const op = bg.opacity ?? 1;
  const ov = bg.overlay ? parseColor(bg.overlay) : null;
  const layer = ov ? { ...ov, a: clamp(ov.a * (bg.overlayOpacity ?? 1)) } : { ...BLACK, a: 0 };
  const bases = surface && surface.a === 1 ? [surface] : windowBases.length ? windowBases : [BLACK, WHITE];
  const out = [];
  for (const base of bases) for (const ex of [BLACK, WHITE]) out.push(composite(layer, op < 1 ? composite({ ...ex, a: op }, base) : ex));
  return out;
}

/**
 * Returns the failing pairs for one mode's colours. With `backgrounds`/`window` it applies
 * Kettu's worst-case model; without them it checks the flat colours only.
 */
export function contrastIssues(colors, { backgrounds, window: win } = {}) {
  const read = (k) => (colors[k] === undefined ? null : parseColor(colors[k]));
  const translucent = Boolean(win?.material && win.material !== "none");
  const winBases = backgrounds?.window
    ? underOverlay(backgrounds.window, read("bg-sidebar") ?? read("bg-app"), [BLACK, WHITE])
    : translucent
      ? [BLACK, WHITE].map((ex) => {
          const d = read("bg-sidebar") ?? read("bg-app");
          return d ? composite({ ...d, a: clamp(d.a * (win.opacity ?? 1)) }, ex) : ex;
        })
      : [];
  const resolved = (tok) => {
    const c = read(tok);
    const rb = REGION_FOR_BG[tok] && backgrounds?.[REGION_FOR_BG[tok]];
    if (rb) {
      const s = underOverlay(rb, c, winBases);
      return c && c.a < 1 ? s.map((x) => composite(c, x)) : s;
    }
    if (!c || c.a === 0) return [];
    if (c.a < 1 && winBases.length) return winBases.map((b) => composite(c, b));
    return c.a === 1 ? [c] : [];
  };
  let bases = ["bg-app", "bg-sidebar", "bg-surface"].flatMap(resolved);
  if (!bases.length) bases = ["bg-app", "bg-sidebar", "bg-surface"].map(read).filter((b) => b && b.a === 1);
  if (winBases.length && !bases.length) bases = winBases;

  const issues = [];
  for (const g of PAIRS.groups) {
    if (PAIRS.exempt.includes(g.fg)) continue;
    const fgKey = g.fg.slice(2);
    const fg = read(fgKey);
    if (!fg) continue;
    const min = g.minRatio ?? PAIRS.minRatio;
    for (const on of g.on) {
      const bgKey = on.slice(2);
      const bc = read(bgKey);
      const rb = REGION_FOR_BG[bgKey] && backgrounds?.[REGION_FOR_BG[bgKey]];
      let unders;
      if (rb) {
        const s = underOverlay(rb, bc, winBases);
        unders = bc && bc.a < 1 ? s.map((x) => composite(bc, x)) : s;
      } else {
        if (!bc || bc.a === 0) continue;
        unders = bc.a < 1 ? (winBases.length ? [...bases, ...winBases] : bases).map((b) => composite(bc, b)) : [bc];
      }
      if (!unders.length) continue;
      const ratio = Math.min(...unders.map((u) => contrastRatio(fg, u)));
      if (ratio < min) issues.push({ fg: fgKey, bg: bgKey, ratio, min });
    }
  }
  return issues;
}

/** Contrast of two plain colour strings (fg may be translucent; bg is taken as opaque). */
export function ratioOf(fg, bg) {
  return contrastRatio(parseColor(fg), parseColor(bg));
}
