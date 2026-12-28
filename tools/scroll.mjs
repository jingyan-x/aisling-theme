// Draws the aged gold whiplash that rounds the bottom left corner of the composer (and of the side
// panel's launcher), and bakes it for day and night at three times the size it is shown.
//   node tools/scroll.mjs [--out characters/aisling/ornaments]
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const at = process.argv.indexOf("--out"), dir = at < 0 ? "characters/aisling/ornaments" : process.argv[at + 1];
const n = (v) => +v.toFixed(2);

const LOOKS = {
  night: { goldBright: "#E2CF9C", goldMid: "#AE976A", goldDeep: "#7D6B4E", shade: "#05040F", shadeOpacity: "0.7" },
  day: { goldBright: "#D2B672", goldMid: "#B4965A", goldDeep: "#97803F", shade: "#4A3A24", shadeOpacity: "0.46" },
};

// 236 x 104; the corner it rounds is at 20,80 (radius 14).

// a line that swells and tapers: cubic segments, and its half-width along the way
function lash(segments, width) {
  const pts = [];
  segments.forEach(([p0, p1, p2, p3], s) => {
    for (let i = s ? 1 : 0; i <= 22; i++) {
      const t = i / 22, u = 1 - t;
      const at = (k) => u * u * u * p0[k] + 3 * u * u * t * p1[k] + 3 * u * t * t * p2[k] + t * t * t * p3[k];
      const by = (k) => 3 * u * u * (p1[k] - p0[k]) + 6 * u * t * (p2[k] - p1[k]) + 3 * t * t * (p3[k] - p2[k]);
      const dx = by(0), dy = by(1), l = Math.hypot(dx, dy) || 1;
      pts.push([at(0), at(1), -dy / l, dx / l]);
    }
  });
  let run = 0;
  const along = pts.map((p, i) => (run += i ? Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0));
  const side = (k) => pts.map(([x, y, nx, ny], i) => { const w = width(along[i] / run) * k; return `${n(x + nx * w)} ${n(y + ny * w)}`; });
  return `M${side(1).join("L")}L${side(-1).reverse().join("L")}Z`;
}
const swell = (max, at = 0.5, min = 0.18) => (t) => min + (max - min) * Math.pow(Math.sin(Math.PI * Math.pow(t, Math.log(0.5) / Math.log(at))), 1.35);

const lashes = [
  // the frame itself, a hairline that comes down the side, rounds the corner and runs out
  lash([[[20, 0], [20, 26], [20, 46], [20, 66]], [[20, 66], [20, 74.6], [25.4, 80], [34, 80]], [[34, 80], [90, 80], [160, 80], [234, 80]]], (t) => 0.55 * (1 - 0.6 * t)),
  // the long whip: leaves the side, swings out round the corner and lies back on the foot
  lash([[[20, 22], [19.6, 40], [8.4, 46], [8.2, 62]], [[8.2, 62], [8, 80], [20, 91.4], [37, 90.4]], [[37, 90.4], [56, 89.4], [66, 80.6], [96, 80.2]]], swell(2.1, 0.46)),
  // its counter-curve, crossing it under the corner and closing in a curl
  lash([[[20, 48], [20.4, 62], [16, 68], [18, 76.6]], [[18, 76.6], [21, 88], [40, 82.6], [54, 86.4]], [[54, 86.4], [66, 89.6], [74, 95.4], [81, 91]], [[81, 91], [86.4, 87.4], [82.4, 81.6], [77.6, 83.6]], [[77.6, 83.6], [74.6, 85], [75.6, 88.6], [78.4, 88.2]]], swell(1.5, 0.52, 0.32)),
  // a last ripple along the foot
  lash([[[90, 80.2], [106, 80.4], [114, 86.4], [128, 86]], [[128, 86], [142, 85.4], [152, 80.6], [178, 80]]], swell(1.15, 0.5, 0.1)),
  // a small bud where the whip leaves the side
  lash([[[20, 6], [19.6, 14], [14.8, 18], [15.4, 25]], [[15.4, 25], [15.8, 30], [19, 33], [20, 38]]], swell(0.95, 0.5, 0.1)),
];

const scroll = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 236 104" width="236" height="104">
  <defs>
    <linearGradient id="g" gradientUnits="userSpaceOnUse" x1="4" x2="180" y1="30" y2="92">
      <stop offset="0" stop-color="{{goldDeep}}"/><stop offset="0.2" stop-color="{{goldBright}}"/><stop offset="0.52" stop-color="{{goldMid}}"/><stop offset="1" stop-color="{{goldDeep}}"/>
    </linearGradient>
    <linearGradient id="h" gradientUnits="userSpaceOnUse" x1="110" x2="232" y1="0" y2="0"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
    <linearGradient id="v" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="0" y2="30"><stop offset="0" stop-color="#000"/><stop offset="1" stop-color="#000" stop-opacity="0"/></linearGradient>
    <mask id="m" maskUnits="userSpaceOnUse" x="0" y="0" width="236" height="104"><rect width="236" height="104" fill="url(#h)"/><rect width="40" height="30" fill="url(#v)"/></mask>
    <filter id="metal" filterUnits="userSpaceOnUse" x="0" y="0" width="236" height="104" color-interpolation-filters="sRGB">
      <feGaussianBlur in="SourceAlpha" stdDeviation="0.55" result="round"/>
      <feDiffuseLighting in="round" surfaceScale="1.9" diffuseConstant="1.2" lighting-color="#fff" result="lit"><feDistantLight azimuth="238" elevation="52"/></feDiffuseLighting>
      <feComposite in="SourceGraphic" in2="lit" operator="arithmetic" k1="0.86" k2="0.3" k3="0" k4="0" result="shaded"/>
      <feTurbulence type="fractalNoise" baseFrequency="0.8" numOctaves="2" seed="9"/>
      <feColorMatrix values="0 0 0 0 0.2  0 0 0 0 0.14  0 0 0 0 0.08  0 0 0 0.85 -0.36"/><feComposite in2="SourceAlpha" operator="in" result="grain"/>
      <feOffset in="SourceAlpha" dy="1.1"/><feGaussianBlur stdDeviation="1"/><feComponentTransfer result="sA"><feFuncA type="linear" slope="{{shadeOpacity}}"/></feComponentTransfer>
      <feFlood flood-color="{{shade}}"/><feComposite in2="sA" operator="in" result="shadow"/>
      <feMerge><feMergeNode in="shadow"/><feMergeNode in="shaded"/><feMergeNode in="grain"/></feMerge>
    </filter>
  </defs>
  <g mask="url(#m)"><g filter="url(#metal)" fill="url(#g)">${lashes.map((d) => `<path d="${d}"/>`).join("")}</g></g>
</svg>
`;

fs.mkdirSync(dir, { recursive: true });
for (const [look, vars] of Object.entries(LOOKS)) {
  const svg = scroll.replace(/\{\{(\w+)\}\}/g, (_, k) => vars[k]);
  await sharp(Buffer.from(svg), { density: 72 * 3 }).webp({ quality: 92, alphaQuality: 96, effort: 5 }).toFile(path.join(dir, `scroll-${look}.webp`));
}
console.log("gold drawn");
