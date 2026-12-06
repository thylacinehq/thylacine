// Copied from github.com/CodedRichy/AsciiTasmanianTigers (index.html, MIT). Changes for this page: wrapped in a
// function, draws into canvas#thyla-ascii and sizes to that canvas's box instead of the window, pointer positions
// are taken relative to it, clicks on links and buttons are ignored, with prefers-reduced-motion it paints one
// still frame, and the page's own CSS follows the sky through html.is-night / html.is-day. The day/night button
// is .tod in the header; the first visit opens at night. Needs ascii/roto-data.js first.
(() => {
// ASCII thylacines walking through a windy eucalypt grassland. Cell renderer in the style of stackedlol/ascii-sharks.
// Reference: ~60 cm shoulder height, long stiff tail, narrow head, 13-21 dark
// stripes over the back and rump, stiff uneven gait, open eucalypt forest and
// grassland (Tasmanian gov / Museums Victoria).
const cv = document.getElementById("thyla-ascii");
if (!cv || !cv.getContext || typeof ROTO === "undefined") return;
const ctx = cv.getContext("2d");
let W, H, DPR, FS, cw, ch, cols, rows, bg, bgN, FAR = [], stars = [], tufts = [], clouds = [], ground = [], canopy = [], motes = [];
// one wind for the whole field: a slow base sway plus gust fronts that roll left -> right (~10 s across)
function gust(x, t) {
  const front = Math.max(0, Math.sin((x / W) * 5.6 - t * 0.55)) ** 3;
  return 0.25 + 0.15 * Math.sin(t * 0.9 + x * 0.004) + front;
}

function hash(a, b) {
  let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) >>> 0;
  h = (Math.imul(h ^ (h >>> 13), 1274126177)) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function noise1(x, s) {
  const i = Math.floor(x), f = x - i, k = f * f * (3 - 2 * f);
  return hash(i, s) * (1 - k) + hash(i + 1, s) * k;
}
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
// Day and night. ?theme=dark or ?theme=light pins one; otherwise the day runs as a cycle
// (?cycle=<seconds> sets its length) that starts at the viewer's own time of day.
const PIN = /theme=dark/.test(location.search) || window.THYLA_THEME === "dark" ? 1
          : /theme=light/.test(location.search) || window.THYLA_THEME === "light" ? 0 : -1;
const LAYOUT = (location.search.match(/layout=(\w+)/) || [])[1] || "";
if (LAYOUT === "below") document.documentElement.classList.add("below");
let TMASK = null;
const CYCLE = +(location.search.match(/cycle=(\d+)/) || [])[1] || 120;
const DAY0 = (() => { const d = new Date(); return ((d.getHours() + d.getMinutes() / 60 - 6 + 24) % 24) / 24; })();
let NB = PIN >= 0 ? PIN : 0, NBq = -1, DARK = NB >= 0.5, DAYP = 0;
// The button holds the scene at noon (0.25) or midnight (0.75). Pressing it runs the sky forward
// to the other one, so the sun really sets or rises. ?cycle=<seconds> keeps the old automatic day.
const AUTO = /cycle=\d+/.test(location.search), TOD_DUR = 2.6;
let todGoal = (() => {
  try { const v = localStorage.getItem("thyla-tod"); if (v === "day") return 0.25; if (v === "night") return 0.75; } catch (_) {}
  return 0.75;
})(), todFrom = todGoal, todSpan = 0, todT0 = -1;
DAYP = todGoal;
const smooth = (x) => x * x * (3 - 2 * x);
function nightAmt(p) {                       // p: 0 = sunrise, 0.5 = sunset
  if (p < 0.06) return smooth(0.5 - p / 0.12);
  if (p < 0.44) return 0;
  if (p < 0.56) return smooth((p - 0.44) / 0.12);
  if (p < 0.94) return 1;
  return smooth(1 - (p - 0.94) / 0.12);
}
function parseC(c) {
  if (c[0] === "#") { const h = c.length === 4 ? c.replace(/\w/g, (x) => x + x).slice(1) : c.slice(1); return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)).concat(1); }
  const m = c.match(/[\d.]+/g).map(Number); return m.length === 3 ? m.concat(1) : m;
}
const _thc = new Map(), _inv = new Map();
const inv = (c) => (typeof c === "string" ? ((v) => `rgba(${255 - v[0]},${255 - v[1]},${255 - v[2]},${v[3]})`)(parseC(c)) : c.map((x) => 255 - x));
function TH(light, dark) {                   // a colour between its day and night values; null night = inverted day
  if (dark === null) dark = typeof light === "string" ? (_inv.get(light) || (_inv.set(light, inv(light)), _inv.get(light))) : inv(light);
  if (typeof light !== "string") return NB === 0 ? light : NB === 1 ? dark : light.map((v, i) => v + (dark[i] - v) * NB);
  if (NB === 0) return light; if (NB === 1) return dark;
  const k = light + dark; let e = _thc.get(k);
  if (!e) { e = { a: parseC(light), b: parseC(dark), q: -1, s: "" }; _thc.set(k, e); }
  if (e.q !== NBq) { e.q = NBq; const v = e.a.map((x, i) => x + (e.b[i] - x) * NB);
    e.s = `rgba(${v[0] | 0},${v[1] | 0},${v[2] | 0},${v[3].toFixed(3)})`; }
  return e.s;
}
// Night values. Inverting the day greens gave purple and blue, and the inverted pale hills sank into the black,
// so night has its own colours from the warm palette: hills and trunks ash to smoke, grass and canopy smoke to
// dust, bone where the moon catches an edge, and amber only for the gust sheen.
//   ash #2a2620  smoke #5a544d  dust #989188  bone #f7ede0  amber #f3ae58
const NIGHT = {
  // glyphs are 7-9px and thin, so each value sits a step above its swatch to read at that size
  farHill: "rgb(80,74,66)", hillTop: [66, 61, 54], hillLow: [118, 111, 102],  // ash -> smoke
  farRidge: "rgb(168,160,150)", ridge: "rgb(152,145,136)", moonRim: "rgba(247,237,224,0.75)",
  trunk: "rgb(118,111,102)", trunkHi: "rgb(152,145,136)",                     // smoke -> dust, lit higher up
  leafIn: [138, 131, 122], leafOut: [204, 195, 183],                          // dust core, moonlit rim
  groundFar: [112, 105, 96], groundNear: [170, 162, 151],                     // smoke -> dust
  tuftTipFar: [196, 188, 176], tuftTipNear: [247, 237, 224],                  // dust -> bone tips
  tuftFar: [128, 121, 112], tuftNear: [184, 176, 165],                        // smoke -> dust
  sheen: "rgba(243,174,88,0.9)", mote: "rgb(176,168,157)",
  cloud: "rgb(84,78,70)", bird: "rgb(130,123,114)", grid: "rgba(247,237,224,0.045)",
};
const mix = (A, B, t) => `rgb(${Math.round(lerp(A[0], B[0], t))},${Math.round(lerp(A[1], B[1], t))},${Math.round(lerp(A[2], B[2], t))})`;

function setFont() {
  ctx.font = `600 ${FS}px "Geist Mono",ui-monospace,Menlo,monospace`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
}

// ------------------------------------------------------------ static scene
function buildScene() {
  const keep = NB; NB = 1; DARK = true; buildScene0();
  const gD = ground, cD = canopy; bgN = bg;
  NB = 0; DARK = false; buildScene0();
  ground.forEach((p, i) => (p.colD = gD[i].col)); canopy.forEach((p, i) => (p.colD = cD[i].col));
  NB = keep; DARK = NB >= 0.5;
}
function buildScene0() {
  bg = document.createElement("canvas");
  bg.width = W * DPR; bg.height = H * DPR;
  const g = bg.getContext("2d");
  g.setTransform(DPR, 0, 0, DPR, 0, 0);
  g.fillStyle = TH("#fff", "#000"); g.fillRect(0, 0, W, H);
  g.font = ctx.font; g.textAlign = "center"; g.textBaseline = "middle";

  const N = cols * rows;
  const GL = new Array(N).fill(""), CL = new Array(N).fill("");
  const put = (c, r, gl, col) => { if (c >= 0 && c < cols && r >= 0 && r < rows) { GL[r * cols + c] = gl; CL[r * cols + c] = col; } };
  const hy = H * 0.5;
  const hr = hy / ch;

  // (sun and moon are drawn live, crossing the sky)
  // thin cloud streaks (drawn live, drifting)
  clouds = []; ground = []; canopy = [];
  for (let k = 0; k < 6; k++) {
    const cy = Math.floor((0.08 + hash(k, 3) * 0.26) * rows * 0.9), cx = Math.floor(hash(k, 4) * cols), len = 10 + Math.floor(hash(k, 5) * 26);
    clouds.push({ cx, cy, len, k, v: 0.6 + hash(k, 6) * 0.8 });
  }

  // ridgelines (row index per column)
  const far = [], mid = [];
  for (let c = 0; c < cols; c++) {
    far[c] = Math.floor(hr - rows * 0.11 * (0.2 + noise1(c * 0.02 + 3, 11) + 0.5 * noise1(c * 0.07, 12)));
    mid[c] = Math.floor(hr + rows * 0.012 - rows * 0.085 * (noise1(c * 0.025 + 40, 21) + 0.4 * noise1(c * 0.09, 22)));
  }
  for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) {
    const h = hash(c, r);
    if (r >= mid[c] + 2) {                                   // ground
      const depth = clamp((r * ch - hy) / (H - hy), 0, 1);
      if (h < 0.05 + 0.14 * depth) {
        const gl = depth < 0.35 ? "." : depth < 0.7 ? (h < 0.1 ? "," : ".") : (h < 0.2 ? "," : h < 0.3 ? ";" : ".");
        ground.push({ c, r, gl, col: mix(TH([200, 188, 158], NIGHT.groundFar), TH([150, 128, 92], NIGHT.groundNear), depth), h });
      }
    } else if (r >= mid[c]) {                                // mid ridge edge
      put(c, r, "_", TH("rgb(120,132,112)", NIGHT.ridge));
    } else if (r > far[c]) {                                 // mid hills (fade with height)
      const f = (r - far[c]) / Math.max(1, mid[c] - far[c]);
      if (h < 0.25 + 0.5 * f) put(c, r, ":", mix(TH([196,206,196], NIGHT.hillTop), TH([138,152,128], NIGHT.hillLow), f));
    } else if (r === far[c]) {
      put(c, r, "-", TH("rgb(176,188,196)", NIGHT.farRidge));
    }
    if (r > far[c] - 1 && r < far[c] && h < 0.1) put(c, r, ".", TH("rgb(214,220,226)", NIGHT.moonRim));
  }
  FAR = far;
  TMASK = null;
  if (LAYOUT === "cells") {
    const oc = document.createElement("canvas"); oc.width = cols; oc.height = rows;
    const o = oc.getContext("2d"), words = "SOFTWARE PRODUCTS AND BESPOKE DIGITAL SOLUTIONS.".split(" ");
    const capEl = document.querySelector(".cap");
    const skyTop = Math.ceil(((capEl ? capEl.getBoundingClientRect().bottom : 0) + 10) / ch);
    const skyBot = Math.min(...far.slice(0, Math.floor(cols * 0.8))) - 2, maxW = cols * 0.9, aspect = ch / cw;
    // largest letter height whose word-wrapped lines fit between the caption and the hills
    let lh = 4, lines = [words.join(" ")];
    for (let h = Math.floor(skyBot - skyTop); h >= 4; h--) {
      o.font = `800 ${h}px system-ui, sans-serif`;
      const ls = []; let cur = "";
      for (const w of words) { const t = cur ? cur + " " + w : w; if (o.measureText(t).width * aspect <= maxW || !cur) cur = t; else { ls.push(cur); cur = w; } }
      ls.push(cur);
      if (ls.every((l) => o.measureText(l).width * aspect <= maxW) && ls.length * h * 1.12 <= skyBot - skyTop) { lh = h; lines = ls; break; }
    }
    o.setTransform(aspect, 0, 0, 1, Math.floor(cols * 0.04), 0); o.font = `800 ${lh}px system-ui, sans-serif`; o.textBaseline = "top"; o.fillStyle = "#000";
    lines.forEach((l, i) => o.fillText(l, 0, skyTop + i * lh * 1.12));
    const d = o.getImageData(0, 0, cols, rows).data; TMASK = new Uint8Array(cols * rows);
    for (let i = 0; i < cols * rows; i++) TMASK[i] = d[i * 4 + 3] > 120 ? 2 : 0;
  }
  stars = [];
  for (let i = 0; i < Math.floor(cols * 0.6); i++) { const c = Math.floor(hash(i, 91) * cols), r = Math.floor(hash(i, 92) * (far[c] - 3)); if (r > 1) stars.push({ c, r, s: hash(i, 93) * 6.28, b: hash(i, 94) }); }
  // far hills body (behind mid hills)
  for (let c = 0; c < cols; c++) for (let r = far[c] + 1; r < mid[c]; r++) {
    if (GL[r * cols + c] === "" && hash(c + 5, r) < 0.18) put(c, r, ".", TH("rgb(196,206,212)", NIGHT.farHill));
  }

  // eucalypts on the mid ridge: pale peeling trunks, sparse drooping canopy
  const trees = [];
  for (let k = 0; k < Math.max(5, Math.floor(cols / 16)); k++) trees.push(Math.floor(hash(k, 77) * cols));
  trees.forEach((tc, k) => {
    const base = mid[clamp(tc, 0, cols - 1)] + 1;
    const h = Math.floor(rows * (0.14 + 0.1 * hash(k, 78)));
    let x = tc;
    for (let i = 0; i < h; i++) {
      if (i > h * 0.35 && hash(k, i) < 0.25) x += hash(k, i + 99) < 0.5 ? -1 : 1;
      put(x, base - i, i % 3 === 2 ? "!" : "|", i > h * 0.5 ? TH("rgb(150,140,124)", NIGHT.trunkHi) : TH("rgb(122,112,98)", NIGHT.trunk));
    }
    const topx = x, topy = base - h;
    const rx = 4 + Math.floor(hash(k, 80) * 4), ry = 2 + Math.floor(hash(k, 81) * 2);
    for (let dy = -ry; dy <= ry + 2; dy++) for (let dx = -rx; dx <= rx; dx++) {
      const e = (dx / rx) ** 2 + (dy / (ry + 1)) ** 2;
      if (e < 1 && hash(topx + dx + k * 13, topy + dy) < 0.5 - e * 0.3) {
        const hh = hash(dx + k, dy);
        canopy.push({ c: topx + dx, r: topy + dy, gl: hh < 0.3 ? "%" : hh < 0.55 ? "&" : hh < 0.8 ? "*" : "\"", col: mix(TH([138,158,118], NIGHT.leafIn), TH([92,112,84], NIGHT.leafOut), e), h: hh, e });
      }
    }
    for (let b = 1; b < 4; b++) put(topx + (b % 2 ? b : -b), topy + 1 + b, "\\", TH("rgb(122,112,98)", NIGHT.trunk));
  });

  g.strokeStyle = TH("rgba(20,30,50,0.06)", NIGHT.grid); g.lineWidth = 1 / DPR; g.beginPath();
  for (let c = 0; c <= cols; c++) { g.moveTo(c * cw + 0.5 / DPR, 0); g.lineTo(c * cw + 0.5 / DPR, H); }
  for (let r = 0; r <= rows; r++) { g.moveTo(0, r * ch + 0.5 / DPR); g.lineTo(W, r * ch + 0.5 / DPR); }
  g.stroke();
  for (let i = 0; i < N; i++) if (GL[i]) {
    g.fillStyle = CL[i];
    g.fillText(GL[i], (i % cols) * cw + cw / 2, Math.floor(i / cols) * ch + ch / 2 + 1);
  }

  // dynamic grass tufts
  tufts = [];
  const nT = Math.floor((W * H) / 17000);
  for (let i = 0; i < nT; i++) {
    const y = hy + H * 0.08 + hash(i, 5) * (H * 0.9 - hy - H * 0.08 + 0);
    const d = clamp((y - hy) / (H - hy), 0, 1);
    tufts.push({ x: hash(i, 6) * W, y, h: Math.max(1, Math.round((1 + d * 2 + hash(i, 7) * 1.5) * (15 / ch))), d, s: hash(i, 8) * 6.28 });
  }
  tufts.sort((a, b) => a.y - b.y);
  motes = [];
  for (let i = 0; i < 70; i++) motes.push({ x: hash(i, 31) * W, y: hy + H * 0.04 + hash(i, 32) * (H - hy) * 0.85, s: hash(i, 33) * 6.28, v: 0.6 + hash(i, 34) * 0.8 });
}

function resize() {
  DPR = Math.min(devicePixelRatio || 1, 2);
  const box = cv.getBoundingClientRect();
  W = Math.max(1, Math.round(box.width)); H = Math.max(1, Math.round(box.height));
  cv.width = W * DPR; cv.height = H * DPR;
  // same cell metrics as the ascii-sharks renderer
  cw = clamp(Math.round(W / 120), 7, 14); ch = Math.round(cw * 1.45); FS = Math.round(ch * 0.74);
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  setFont();
  cols = Math.ceil(W / cw) + 1; rows = Math.ceil(H / ch) + 1;
  // On a phone the GitHub CTA spans most of the bottom edge, so an animal on the nearest ground line walks
  // straight behind it. There, the animals' paths stop a little above the CTA's top edge.
  GYMAX = 0.98;
  const cta = document.querySelector(".cta");
  if (cta && W < 700) {
    const b = cta.getBoundingClientRect(), top = (b.top - box.top) / H;
    if (top > 0.7 && top < 1) GYMAX = top - 0.03;
  }
  for (const a of animals) { a.gyT = Math.min(a.gyT, GYMAX); a.gy = Math.min(a.gy, GYMAX); }
  buildScene();
}

// ------------------------------------------------------------ thylacines
// Glyph tables lifted from ascii-sharks (src/renderer.ts).
const ACCENTS = ["#e0892c", "#e03a32", "#b44ae0", "#33c8cc", "#3cb54a", "#3150e8", "#d9c14a"];
const SKIN_RAMP = ":;t%SX8#@";
const FIN_GLYPHS = "%;tS:";
const RIDGE_GLYPHS = "@8%";
const EDGE_HEAVY = ":;";
const EDGE_LIGHT = ".',`";
let TUFT = [[150, 150, 90], [120, 120, 60], [150, 168, 120], [104, 130, 80]];
let STRIPE_C = TH("rgb(70,48,32)", "rgb(42,26,14)");           // dark brown, a step darker so it still separates from the darker coat
let COAT_PALE = TH([234, 220, 192], [235, 213, 171]), COAT_DARK = TH([122, 92, 62], [150, 116, 76]);   // cream belly, greyer tawny back   // cream belly, warm tawny back   // greyish sandy-brown, matched darker to the live photos

// Body, head, coat and stripes are one real film frame (Hobart Zoo, 1933), cut out
// and stored as shading + stripe cells. The film has no usable stride at 240p, so
// the legs are a rig: a lateral-sequence walk (hind, fore, hind, fore) with each
// paw pinned to the ground during stance and the knee/elbow solved by 2-bone IK.
// Phase comes from distance walked, so a planted paw never slides.
const BODY = Uint8Array.from(atob(ROTO.frames[0]), (c) => c.charCodeAt(0));
const RW = ROTO.w, RH = ROTO.h, GYR = ROTO.gy;
const STR_G = ROTO.sh * 0.36;         // body travel per gait cycle, grid px: paw travel ~0.46 SH, a walk not a lunge
const STRIDE = STR_G / ROTO.sh;       // same, in shoulder heights
const DUTY = 0.68, LIFT = ROTO.sh * 0.085, GU = ROTO.sh / 61;   // GU: grid units per old unit
const SM = [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]];
// leg specs in grid px. root = shoulder/hip, L = [upper, lower, foot], R = radii at root, joint, ankle, paw
const LEGDEF = {
  fore: { ...ROTO.legs.fore, back: 1, foot: 0 },
  hind: { ...ROTO.legs.hind, back: -1, foot: 0.5 },
};
const LEGS = [  // draw order is decided per cell: near legs over the body, far legs under it
  { def: LEGDEF.hind, off: 0.0, near: true }, { def: LEGDEF.fore, off: 0.25, near: true },
  { def: LEGDEF.hind, off: 0.5, near: false }, { def: LEGDEF.fore, off: 0.75, near: false },
];
function ik(rx, ry, tx, ty, L1, L2, bendBack) {
  let dx = tx - rx, dy = ty - ry, d = Math.hypot(dx, dy);
  const dm = (L1 + L2) * 0.995; if (d > dm) { tx = rx + (dx * dm) / d; ty = ry + (dy * dm) / d; dx = tx - rx; dy = ty - ry; d = dm; }
  const a = Math.acos(clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1)), th = Math.atan2(dy, dx);
  const j1 = [rx + L1 * Math.cos(th + a), ry + L1 * Math.sin(th + a)], j2 = [rx + L1 * Math.cos(th - a), ry + L1 * Math.sin(th - a)];
  return (j1[0] > j2[0]) === (bendBack > 0) ? [j1, [tx, ty]] : [j2, [tx, ty]];   // +x is toward the tail
}
function rigLegs(ph, bob, rmin) {   // rmin: legs never thinner than ~1 cell on screen, so small animals stay joined
  const out = [];
  for (const lg of LEGS) {
    const D = lg.def, p = (((ph + lg.off) % 1) + 1) % 1, A = DUTY * STR_G;
    let fwd, lift = 0;
    if (p < DUTY) fwd = A / 2 - (A * p) / DUTY;                                   // planted: slides back under the body
    else { const w = (p - DUTY) / (1 - DUTY), e = w * w * (3 - 2 * w); fwd = -A / 2 + A * e; lift = LIFT * Math.sin(Math.PI * w); }
    const far = lg.near ? 0 : 1;
    const rx = D.root[0] + (D.foot ? 11 : 3) * GU * far, ry = D.root[1] + bob - 1.5 * GU * far;
    const px = D.root[0] + (D.foot ? 11 : 3) * GU * far - fwd + (D.foot ? -1 : 4) * GU, py = GYR - D.R[3] - lift - 1.5 * GU * far;
    // foot segment: fore = carpus, near vertical; hind = long hock, slanting back; both curl during swing
    const lf = lift / LIFT, ang = D.foot ? 0.92 + 0.1 * lf : 0.08 + 0.3 * lf;
    const ax = px + D.L[2] * Math.sin(ang), ay = py - D.L[2] * Math.cos(ang);
    const [j, an] = ik(rx, ry, ax, ay, D.L[0], D.L[1], D.back);
    out.push({ near: lg.near, hind: D.foot > 0, seg: [[rx, ry, j[0], j[1], D.R[0], Math.max(rmin, D.R[1]), 0.5], [j[0], j[1], an[0], an[1], Math.max(rmin, D.R[1]), Math.max(rmin, D.R[2]), 0.47], [an[0], an[1], px, py, Math.max(rmin, D.R[2]), Math.max(rmin, D.R[3]), 0.42], [px, py + D.R[3] * 0.3, px - D.R[3] * (D.foot ? 1.5 : 1.2), py + D.R[3] * 0.4, Math.max(rmin, D.R[3] * 0.9), Math.max(rmin * 0.8, D.R[3] * 0.6), 0.3]] });   // legs within a value step of the flank (r49, r58); short foot pad   // foot pad points forward (toward the head)   // pale paws (r35, r58)
  }
  for (const l of out) {               // bounding boxes for a cheap reject
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const s of l.seg) { x0 = Math.min(x0, s[0] - s[4], s[2] - s[5]); x1 = Math.max(x1, s[0] + s[4], s[2] + s[5]); y0 = Math.min(y0, s[1] - s[4], s[3] - s[5]); y1 = Math.max(y1, s[1] + s[4], s[3] + s[5]); }
    l.bb = [x0, y0, x1, y1];
  }
  return out;
}
let THIGH = false;                     // set by legTone: the hit was a hind leg's upper segment
function legTone(L, gx, gy) {         // tone of the first leg segment hit, or -1
  if (gx < L.bb[0] || gx > L.bb[2] || gy < L.bb[1] || gy > L.bb[3]) return -1;
  for (let i = 0; i < L.seg.length; i++) { const s = L.seg[i]; if (cap(gx, gy, s[0], s[1], s[2], s[3], s[4], s[5])) { THIGH = L.hind && i === 0; return s[6]; } }
  return -1;
}
function cap(u, v, ax, ay, bx, by, r0, r1) {
  const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy;
  const t = L2 ? clamp(((u - ax) * dx + (v - ay) * dy) / L2, 0, 1) : 0;
  const r = r0 + (r1 - r0) * t, ex = u - (ax + dx * t), ey = v - (ay + dy * t);
  return ex * ex + ey * ey < r * r;
}

function drawAnimal(a) {
  const unit = a.hs * Math.min(H, W * 1.1), s = unit / ROTO.sh, k = s * a.sc, gyS = a.gy * H, ax = a.x, dir = a.dir;
  const cyc = ((a.ph % 1) + 1) % 1, bob = -0.9 * GU * Math.cos(4 * Math.PI * cyc);
  a.tseed ??= Math.random() * 6.28;
  const TP = ROTO.tail, th0 = -0.03 * Math.cos(4 * Math.PI * cyc - 0.5) + 0.014 * Math.sin(2 * Math.PI * cyc + 0.4) + 0.008 * Math.sin(T * 0.8 + a.tseed), th1 = -0.028 * Math.cos(4 * Math.PI * cyc - 1.3) + 0.006 * Math.sin(T * 1.3 + a.tseed);
  const tailDY = TP ? (gx) => { const e = gx - TP[0]; if (e <= 0) return 0; const d = e / TP[2], w = Math.min(1, d / 0.18); return w * w * (3 - 2 * w) * e * (th0 + th1 * d); } : () => 0;
  // live tail: a tapered capsule from the pivot, rotated by the gait (root fixed, tip lags a little)
  let tailHit = () => -1;
  if (ROTO.tailA) {
    const [Px, Py, ta, L, RS] = ROTO.tailA, nR = RS.length - 1, ph0 = ta + th0, c0 = Math.cos(ph0), s0 = Math.sin(ph0);
    tailHit = (gx, gy) => {
      const dx = gx - Px, dy = gy - Py, u0 = dx * c0 + dy * s0;
      if (u0 < 0 || u0 > L) return -1;
      const ph = ph0 + th1 * (u0 / L), c = Math.cos(ph), s = Math.sin(ph), u = dx * c + dy * s, w = -dx * s + dy * c;
      if (u < 0 || u > L) return -1;
      const tt = u / L, f = tt * nR, i = Math.min(nR - 1, f | 0), r = RS[i] + (RS[i + 1] - RS[i]) * (f - i);
      if (Math.abs(w) > r) return -1;
      const tcd = w / Math.max(r, 1e-3);   // -1 top .. +1 underside
      return clamp(0.40 + 0.18 * Math.max(-tcd, 0) - 0.12 * Math.max(tcd, 0) + 0.16 * tt ** 1.5, 0, 1);
    };
  }
  const legs = window.__noLegs ? [] : rigLegs(cyc, bob, (0.75 * cw) / (s * a.sc));   // >= 1.5 cells wide: distant legs stay joined
  const xA = ax - dir * (0 - ROTO.ax) * k, xB = ax - dir * (RW - ROTO.ax) * k;
  const c0 = Math.floor(Math.min(xA, xB) / cw), c1 = Math.ceil(Math.max(xA, xB) / cw);
  const r0 = Math.floor((gyS - GYR * s) / ch), r1 = Math.ceil((gyS + 0.08 * unit) / ch);
  // stripes: each photo stripe is a slanted line; snap it to exactly one cell per row (two if it is
  // wide enough on screen) so neighbouring bars always keep a pale gap instead of merging
  const sset = new Set();
  const nBody = ROTO.stripes.filter((b) => !b[6]).length;
  // stripe level of detail: bars are ~0.078 SH apart; when that is under ~1.8 cells on screen,
  // neighbours would land in adjacent columns and read as one dark band, so keep every 2nd (or 3rd)
  const gapPx = (ROTO.sgap || 0.078) * ROTO.sh * k, step = Math.max(1, Math.ceil((2.0 * cw) / gapPx));
  ROTO.stripes.forEach(([xt, yt0, xb, yb0, wd, clr, onTail], i) => {
    const dy = tailDY(xt), yt = yt0 + dy, yb = yb0 + dy;
    if (false) { const rr = Math.floor((gyS - (GYR - (yt + yb) / 2 - bob) * s) / ch), cc = Math.floor((ax - dir * (xt - ROTO.ax) * k) / cw); sset.add(cc * 4096 + rr); if (wd * k > 1.2 * cw) sset.add((cc - dir) * 4096 + rr); return; }
    if (yb - yt < 1 || (ROTO.stripes.length - 1 - i) % step) return;
    const rA0 = Math.floor((gyS - (GYR - yt - bob) * s) / ch), rB0 = Math.floor((gyS - (GYR - yb - bob) * s) / ch);
    if (rB0 - rA0 < 3 && i < ROTO.stripes.length - (ROTO.ntail || 0)) return;   // body stripes need 4+ rows; tail-root bands may be short
    const rA = Math.floor((gyS - (GYR - yt - bob) * s) / ch), rB = Math.max(Math.floor((gyS - (GYR - yb - bob) * s) / ch), i >= ROTO.stripes.length - (ROTO.ntail || 0) ? Math.floor((gyS - (GYR - yt - bob) * s) / ch) + 1 : -1);   // a tail band is never a lone dot
    for (let r = rA; r <= rB; r++) {
      const gy = GYR - (gyS - (r * ch + ch / 2)) / s - bob;
      if ((gy < yt - 0.5 || gy > yb + 0.5) && r > rA + 1) continue;
      const gx = xt + ((xb - xt) * (gy - yt)) / (yb - yt), px = ax - dir * (gx - ROTO.ax) * k;
      const c = Math.floor(px / cw);
      sset.add(c * 4096 + r);
      // wedge: two cells wide along the spine, tapering to one down the flank (only where a pale gap still fits)
      // bold rump bands are 2 cells wide (front ones 1) whenever a pale gap still fits between them
      if (false && (clr || 0) * k * step > 2.4 * cw) sset.add((c - dir) * 4096 + r)   /* second column always on the tail side: clean parallel bands, no zig-zag */;
    }
  });
  const cellOf = (p) => { const px = ax - dir * (p[0] - ROTO.ax) * k, py = gyS - (GYR - p[1] - bob) * s; return Math.floor(px / cw) * 4096 + Math.floor(py / ch); };
  const eyeC = ROTO.eye ? cellOf(ROTO.eye) : -1, noseC = ROTO.nose ? cellOf(ROTO.nose) : -1;
  const shX = ax - dir * (RW * 0.5 - ROTO.ax) * k, shW = RW * 0.33 * k, shH = 0.07 * unit;
  for (let r = r0; r <= r1; r++) {
    if (r < 0 || r * ch > H) continue;
    for (let c = c0; c <= c1; c++) {
      if (c < 0 || c * cw > W) continue;
      let n = 0, sum = 0, ns = 0, nl = 0, nfar = 0;
      for (let q = 0; q < 4; q++) {
        const px = c * cw + cw * SM[q][0], py = r * ch + ch * SM[q][1];
        const gx = ROTO.ax - (dir * (px - ax)) / k, gy = GYR - (gyS - py) / s;
        let t = -1;
        for (const L of legs) if (L.near && (t = legTone(L, gx, gy)) >= 0) break;
        // the thigh is body: where it overlaps the trunk, the coat (and its rump stripes) shows through
        if (t >= 0 && THIGH) { const v0 = BODY[((gy - bob) | 0) * RW + (gx | 0)]; if (gx >= 0 && gx < RW && gy - bob >= 0 && v0 && v0 !== 255) t = -1; }
        if (t >= 0) { n++; nl++; sum += t; continue; }
        const bx = gx | 0, by = (gy - bob) | 0;
        const v = bx >= 0 && by >= 0 && bx < RW && by < RH ? BODY[by * RW + bx] : 0;
        if (v === 255) { n++; ns++; sum += 1; continue; }
        if (v) { n++; sum += (v - 1) / 190; continue; }
        const tq = tailHit(gx, gy - bob);
        if (tq >= 0) { n++; sum += tq; continue; }
        for (const L of legs) if (!L.near && (t = legTone(L, gx, gy)) >= 0) break;
        if (t >= 0) { n++; nfar++; sum += Math.min(1, t + 0.38); }
      }
      const hh = hash(c, r), key = (hh * 1e9) >>> 0;
      if (!n) {
        const ex = (c * cw + cw / 2 - shX) / shW, ey = (r * ch + ch / 2 - gyS - 0.02 * unit) / shH;
        if (ex * ex + ey * ey < 1 && hh < 0.75) {
          ctx.globalAlpha = 0.5; ctx.fillStyle = TH("rgb(170,160,140)", "rgb(10,7,4)");
          ctx.fillText(ex * ex + ey * ey < 0.4 ? ":" : ".", c * cw + cw / 2, r * ch + ch / 2 + 1);
        }
        continue;
      }
      const tone = 0.2 + 0.8 * (sum / n), far = nfar === n;     // floor keeps pale fur (snout, legs) visible on white
      const roll = hash(key, Math.floor(T * 2.4 + (key % 997) / 97));
      let gl, col, alpha = 1, tile = null;
      const mark = c * 4096 + r === eyeC || c * 4096 + r === noseC;
      if (mark) { tile = TH("rgb(40,28,20)", "rgb(20,12,6)"); gl = "@"; col = TH("rgb(70,50,34)", "rgb(60,40,24)"); }
      else if (n <= 1) { continue; }
      else if (false) {
        const set = tone >= 0.45 ? EDGE_HEAVY : EDGE_LIGHT;
        gl = set[(key >>> 8) % set.length]; alpha = n === 2 ? 0.9 : 0.6;
        col = mix([150, 112, 74], [52, 36, 24], tone);
      } else if ((nl === 0 && n >= 3 && sset.has(c * 4096 + r)) || (ns >= 1 && nl === 0) || c * 4096 + r === eyeC || c * 4096 + r === noseC) {   // eye/nose/gape are smaller than a cell: one hit marks it   // stripe bar, or eye/nose mark
        tile = STRIPE_C; gl = RIDGE_GLYPHS[(key >>> 8) % RIDGE_GLYPHS.length]; col = TH("rgb(92,66,46)", "rgb(65,45,21)");   // quiet glyph on the band: the band reads as one solid stroke
      } else {
        tile = mix(COAT_PALE, COAT_DARK, tone);
        gl = nl >= 2 ? FIN_GLYPHS[(key >>> 8) % FIN_GLYPHS.length]
                     : SKIN_RAMP[clamp(Math.floor(tone * 8.99) + (((key >>> 4) % 3) - 1), 0, SKIN_RAMP.length - 1)];
        col = mix(TH([184, 156, 120], [200, 176, 136]), TH([116, 84, 54], [110, 82, 50]), tone);   // glyph a step darker than its tile, not black: the coat stays mid so the stripes read
        // (the sharks' accent re-roll is left off the animal: on a coat it reads as noise, per the critic)
      }
      if (far) alpha *= 0.85;
      if (tile) { ctx.globalAlpha = n === 2 ? 0.72 : 1; ctx.fillStyle = tile; ctx.fillRect(c * cw + 1, r * ch + 1, cw - 1, ch - 1); }
      ctx.globalAlpha = n === 2 ? alpha * 0.72 : alpha; ctx.fillStyle = col;
      ctx.fillText(gl, c * cw + cw / 2, r * ch + ch / 2 + 1);
    }
  }
  ctx.globalAlpha = 1;
}

let HS_OVERRIDE = 0, GYMAX = 0.98;
const HS = (gy) => HS_OVERRIDE || 0.075 + (gy - 0.61) * 0.5;          // size from depth
function mk(id, gy, x, face) {
  return { id, gy, gyT: gy, hs: HS(gy), x, v: 0.8 + 0.08 * (id % 3), psi: face, face, sc: 1, dir: face ? -1 : 1,
    ph: id * 2, m: 1, hd: 0.06, mode: "walk", timer: 3 + id * 2.5, t: id * 5, turnT: 8 + id * 5, depthT: 4 + id * 2 };
}
const animals = [mk(1, 0.92, 0.35 * innerWidth, 0), mk(2, 0.72, 0.75 * innerWidth, Math.PI), mk(3, 0.74, 0.92 * innerWidth, Math.PI)];
// the third is a half-grown young one: it left the pouch and now follows its mother (id 2)
Object.assign(animals[2], { kid: 0.5, mom: 2, hs: HS(0.74) * 0.5 });
// ?hero: one large animal pacing side-on, for comparing with reference photos
if (location.search.includes("hero")) {
  animals.length = 1;
  Object.assign(animals[0], { gy: 0.9, gyT: 0.9, depthT: 1e9, timer: 1e9 });
  HS_OVERRIDE = 0.34;
}

function update(a, dt) {
  a.t += dt;
  if (a.flee > 0) a.flee -= dt;
  const boost = 1 + 1.2 * Math.min(1, Math.max(0, a.flee || 0));
  a.timer -= dt; a.turnT -= dt; a.depthT -= dt;
  if (a.timer <= 0) {
    if (a.mode === "walk") { a.mode = Math.random() < 0.6 ? "sniff" : "look"; a.timer = 2.5 + Math.random() * 3.5; }
    else { a.mode = "walk"; a.timer = 6 + Math.random() * 9; }
  }
  const unit = a.hs * Math.min(H, W * 1.1), reach = 2.6 * unit;
  const mom = a.mom && animals.find((o) => o.id === a.mom);
  if (!a.mom) { a.v0 ??= a.v; a.v = a.v0 * (1 + 0.12 * Math.sin(a.t * 0.21 + a.id * 2) + 0.05 * Math.sin(a.t * 0.67 + a.id)); }
  if (mom) {
    // keep station just behind her hip, a touch nearer the viewer. It always faces the way she faces:
    // left behind, it hurries; caught ahead after she turns, it waits for her to pass; otherwise it copies her
    const mu = mom.hs * Math.min(H, W * 1.1), md = Math.cos(mom.face) >= 0 ? 1 : -1;
    const lag = ((mom.x - md * 1.5 * mu) - a.x) * md;          // > 0: it has fallen behind its spot; < 0: it is ahead of her
    a.face = mom.face;
    a.gyT = clamp(mom.gy + 0.035, 0.62, 0.98);   // walks on her near side, clear of her legs
    a.flee = Math.max(a.flee || 0, mom.flee || 0);
    const match = mom.v * (mu / unit);                           // her ground speed: shorter legs step faster
    const pace = clamp(1 + lag / (3 * unit), 0.35, 1.7);         // ahead: dawdles so she overtakes; behind: trots to catch up
    a.dd = (a.dd ?? 5 + Math.random() * 5) - dt;
    if (a.dd < -1.5 - Math.random() * 1.5) a.dd = 6 + Math.random() * 8;
    a.catch = lag > (a.catch ? 0.2 : 0.6) * unit;
    if (a.flee > 0 || (mom.mode === "walk" && !(a.dd < 0 && lag < 1.5 * unit))) { a.mode = "walk"; a.v = match * pace; }
    else if (mom.mode === "walk") { a.mode = "sniff"; a.v = match; }         // stops to nose at something, then catches up
    else if (a.catch) { a.mode = "walk"; a.v = match * Math.max(1, pace); } // she has stopped: close the gap first
    else { a.mode = mom.mode === "sniff" && lag < 0 ? "look" : mom.mode; a.v = match; }
    a.vs = (a.vs ?? a.v) + (a.v - (a.vs ?? a.v)) * Math.min(1, dt * 1.5); a.v = a.vs;   // no sudden changes of pace
    a.timer = a.turnT = a.depthT = 1e9;
  }
  // choose a direction: occasional about-face, and always turn back before the edges
  if (a.turnT <= 0) { a.face += Math.PI; a.turnT = 14 + Math.random() * 18; }
  const right = Math.cos(a.face) > 0;
  if (!mom && right && a.x > W - reach * 0.6) { a.face = Math.PI; a.turnT = 10; }
  if (!mom && !right && a.x < reach * 0.6) { a.face = 0; a.turnT = 10; }
  // pick a new depth to wander to, and keep clear of animals at the same depth
  if (a.depthT <= 0) { a.gyT = 0.62 + Math.random() * 0.34; a.depthT = 7 + Math.random() * 9; }
  for (const o of animals) {
    if (o === a || a.mom || o.mom === a.id || Math.abs(o.gy - a.gy) > 0.24) continue;   // mother and young walk together   // ~ the near animal's own height on screen
    const dx = o.x - a.x, near = Math.abs(dx) < 4.8 * unit;
    if (!near) continue;
    a.gyT = clamp(a.gy + (a.gy >= o.gy ? 0.18 : -0.18), 0.62, 0.96);
    // heading into it at the same depth: the lower-id animal turns away rather than walk through
    const toward = Math.cos(a.face) * dx > 0;
    if (toward && a.id < o.id && Math.abs(dx) < 4 * unit) { a.face += Math.PI; a.turnT = 12; }
  }
  a.gyT = Math.min(a.gyT, GYMAX);                       // phones: stay above the GitHub CTA
  // swing the heading round to the target; slow down while turning
  let d = ((a.face - a.psi + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
  const turning = Math.abs(d) > 0.15;
  a.psi += clamp(d, -2.4 * dt, 2.4 * dt);
  const go = a.mode === "walk" ? (turning ? 0.35 : 1) : 0;
  a.m += (go - a.m) * Math.min(1, dt * 2.2);
  const hdT = a.mode === "sniff" ? 0.42 + 0.08 * Math.sin(a.t * 3) : a.mode === "look" ? -0.1 : 0.06;
  a.hd += (hdT - a.hd) * Math.min(1, dt * 2.5);
  const cs = Math.cos(a.psi);
  a.dir = cs >= 0 ? 1 : -1;
  a.sc = Math.max(0.75, Math.abs(cs));                  // foreshorten a little while turning; any narrower and it stops reading as an animal
  a.x += cs * a.v * boost * a.m * unit * dt;
  a.gy += clamp(a.gyT - a.gy, -0.02 * dt, 0.02 * dt) * (a.m > 0.2 ? 1 : 0) * 3;
  a.hs = HS(a.gy) * (a.kid || 1);
  a.ph += (Math.abs(cs) * a.v * boost * a.m / STRIDE) * dt;     // gait cycles locked to ground covered: no foot sliding
}

// click / tap: a burst of energy in the grass that spreads and fades (the ascii-sharks wake idea);
// the pointer and the walking animals leave faint trails in the same field; nearby thylacines bolt
let energy = new Float32Array(0), energyTmp = new Float32Array(0);
const ptr = { x: 0, y: 0, active: false };
const RM = matchMedia("(prefers-reduced-motion: reduce)");
function stamp(x, y, radius, amount) {
  if (energy.length !== cols * rows) return;
  const c0 = Math.floor(x / cw), r0 = Math.floor(y / ch);
  for (let r = r0 - radius; r <= r0 + radius; r++) for (let c = c0 - radius; c <= c0 + radius; c++) {
    if (c < 0 || r < 0 || c >= cols || r >= rows) continue;
    const d = Math.hypot(c - c0, (r - r0) * 1.4);
    if (d > radius + 0.5) continue;
    const i = r * cols + c;
    energy[i] = Math.min(1.6, energy[i] + amount * (1 - d / (radius + 1)));
  }
}
addEventListener("pointermove", (e) => { const b = cv.getBoundingClientRect(); ptr.x = e.clientX - b.left; ptr.y = e.clientY - b.top; ptr.active = e.pointerType !== "touch"; }, { passive: true });
document.documentElement.addEventListener("pointerleave", () => { ptr.active = false; });
addEventListener("pointerdown", (e) => {
  if (e.target.closest && e.target.closest("a, button")) return;
  const b = cv.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top;
  if (x < 0 || y < 0 || x > W || y > H) return;
  for (const a of animals) {
    const u = a.hs * Math.min(H, W * 1.1), bx = a.x, by = a.gy * H - 0.6 * u;
    if (Math.hypot(bx - x, (by - y) * 1.6) < 4.5 * u) {
      a.face = bx >= x ? 0 : Math.PI; a.mode = "walk"; a.timer = 5 + Math.random() * 3; a.turnT = 8; a.flee = 2.6;
    }
  }
  if (!RM.matches) stamp(x, y, 7, 1.6);
}, { passive: true });
const WAKE_GL = [".", ":", "+", "*", "%"];
function drawClicks(t, dt) {
  const n = cols * rows;
  if (energy.length !== n) { energy = new Float32Array(n); energyTmp = new Float32Array(n); }
  // deposits: pointer hover, and each walking animal's feet trample a faint trail
  if (ptr.active) stamp(ptr.x, ptr.y, 1, 0.08);
  for (const a of animals) if (a.mode === "walk" && a.m > 0.3) stamp(a.x, a.gy * H, 1, 0.02 + 0.03 * Math.min(1, a.flee || 0));
  // blur + decay: the burst spreads out and fades
  const decay = Math.exp(-dt * 1.5);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const i = r * cols + c;
    const l = c > 0 ? energy[i - 1] : energy[i], rt = c < cols - 1 ? energy[i + 1] : energy[i];
    const u = r > 0 ? energy[i - cols] : energy[i], d = r < rows - 1 ? energy[i + cols] : energy[i];
    energyTmp[i] = (energy[i] * 4 + l + rt + u + d) * 0.125 * decay;
  }
  const sw = energy; energy = energyTmp; energyTmp = sw;
  // draw: strong cells flare as warm dry-grass glyphs
  for (let i = 0; i < n; i++) {
    const e = energy[i];
    if (e <= 0.1) continue;   // light ground: a lower floor than the sharks' dark water, or the trail never shows
    const lv = Math.min(WAKE_GL.length - 1, Math.floor(e * 3.2));
    ctx.globalAlpha = Math.min(1, 0.45 + e * 0.9);
    ctx.fillStyle = mix(TH([196, 160, 96], [212, 98, 26]), TH([118, 82, 38], [244, 174, 82]), lv / (WAKE_GL.length - 1));
    ctx.fillText(WAKE_GL[lv], (i % cols) * cw + cw / 2, ((i / cols) | 0) * ch + ch / 2 + 1);
  }
  ctx.globalAlpha = 1;
}

function drawTuft(tf, t) {
  const g = gust(tf.x, t) + 0.12 * Math.sin(t * 3.1 + tf.s);
  const bend = (g - 0.3) * 2.2;                                   // -0.5 .. 2.5 cells at the tip
  const lean = bend > 0.5 ? 1 : bend < -0.3 ? -1 : 0;
  const c = Math.floor(tf.x / cw), r = Math.floor(tf.y / ch);
  for (const off of [-1, 0, 1]) {
    const hgt = Math.max(1, tf.h - (off ? 1 : 0));
    for (let i = 0; i < hgt; i++) {
      const top = i === hgt - 1;
      const sx = c + off + (i > 0 ? Math.round((bend * i) / hgt) : 0);
      ctx.fillStyle = top ? mix(TUFT[0], TUFT[1], tf.d) : mix(TUFT[2], TUFT[3], tf.d);
      ctx.fillText(top ? (lean > 0 ? "/" : lean < 0 ? "\\" : "'") : "|", sx * cw + cw / 2, (r - i) * ch + ch / 2 + 1);
    }
  }
}

function drawSky(t) {
  if (NB > 0.02) {
    ctx.fillStyle = "rgb(254,243,226)";
    for (const s of stars) {
      if (TMASK && TMASK[s.r * cols + s.c]) continue;
      ctx.globalAlpha = NB * (0.25 + 0.55 * s.b) * (0.7 + 0.3 * Math.sin(t * (0.6 + s.b) + s.s));
      ctx.fillText(s.b > 0.92 ? "+" : ".", s.c * cw + cw / 2, s.r * ch + ch / 2 + 1);
    }
    ctx.globalAlpha = 1;
  }
  const night = DAYP >= 0.5, u = (DAYP % 0.5) / 0.5;            // 0..1 across the sky
  const sx = W * (0.06 + 0.88 * u) / cw, sy = (H * 0.5 - Math.sin(Math.PI * u) * H * 0.4) / ch;
  const sr = H * (night ? 0.045 : 0.065) / ch, low = clamp(1 - Math.sin(Math.PI * u) * 2.2, 0, 1);  // low: near the horizon
  const core = night ? "rgb(225,220,201)" : mix([236, 184, 104], [212, 98, 26], low);
  const halo = night ? "rgb(150,140,120)" : mix([240, 208, 150], [212, 98, 26], low);
  const c0 = Math.floor(sx - sr * 2), c1 = Math.ceil(sx + sr * 2), r0 = Math.floor(sy - sr * 2), r1 = Math.ceil(sy + sr * 2);
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
    if (c < 0 || c >= cols || r < 0 || r >= (FAR[c] ?? rows)) continue;           // sets behind the far hills
    if (TMASK && TMASK[r * cols + c]) continue;
    const d = Math.hypot((c - sx) * cw, (r - sy) * ch) / (sr * ch);
    if (d < 1) {
      if (night && Math.hypot((c - sx - sr * 0.45) * cw, (r - sy + sr * 0.2) * ch) / (sr * ch) < 0.85) continue;  // crescent
      ctx.fillStyle = core; ctx.fillText(hash(c, r) < 0.5 ? ":" : "'", c * cw + cw / 2, r * ch + ch / 2 + 1);
    } else if (d < 1.9 && hash(c + ((t * 2) | 0), r + 9) < 0.05) {
      ctx.fillStyle = halo; ctx.fillText(".", c * cw + cw / 2, r * ch + ch / 2 + 1);
    }
  }
}

function drawWords(t) {
  if (!TMASK) return;
  const ink = TH("rgb(42,26,14)", "rgb(244,174,82)"), soft = TH("rgb(92,66,46)", "rgb(212,140,60)"), hot = TH("rgb(212,98,26)", "rgb(254,243,226)");
  for (let i = 0; i < TMASK.length; i++) {
    const m = TMASK[i]; if (!m) continue;
    const c = i % cols, r = (i / cols) | 0, e = energy.length === TMASK.length ? energy[i] : 0;
    // solid tiles with a glyph a shade off them, the way the animals are drawn, so the letters read as blocks
    ctx.fillStyle = e > 0.25 ? hot : ink; ctx.fillRect(c * cw + 1, r * ch + 1, cw - 1, ch - 1);
    const k = hash(c, r);
    ctx.fillStyle = soft; ctx.fillText(k < 0.4 ? "#" : k < 0.75 ? "%" : "@", c * cw + cw / 2, r * ch + ch / 2 + 1);
  }
}

function drawLive(t, dt) {
  // clouds drift with the wind
  for (const cl of clouds) {
    const x0 = ((cl.cx + t * cl.v * 0.9) % (cols + cl.len + 10)) - cl.len - 5;
    ctx.fillStyle = TH("rgb(214,218,224)", NIGHT.cloud);
    for (let i = 0; i < cl.len; i++) if (hash(i + cl.k * 50, cl.cy) < 0.7) {
      const c = Math.floor(x0 + i);
      if (c >= 0 && c < cols) ctx.fillText(hash(i, cl.k) < 0.5 ? "-" : "~", c * cw + cw / 2, cl.cy * ch + ch / 2 + 1);
    }
  }
  // birds: a small loose flock crossing the sky every ~24 s
  const bp = (t % 24) / 24;
  if (bp < 0.55) {
    const bx = -40 + (bp / 0.55) * (W + 80), by = H * (0.16 + 0.04 * Math.sin(t * 0.5));
    ctx.fillStyle = TH("rgb(112,112,116)", NIGHT.bird);
    [[0, 0], [-2.4, -1], [-2.2, 1], [-4.6, -1.6], [-5, 1.8]].forEach(([dx, dy], i) => {
      const c = Math.floor(bx / cw + dx), r = Math.floor(by / ch + dy + 0.3 * Math.sin(t * 2 + i));
      if (c >= 0 && c < cols) ctx.fillText(Math.sin(t * 9 + i * 1.7) > 0 ? "v" : "-", c * cw + cw / 2, r * ch + ch / 2 + 1);
    });
  }
  // eucalypt canopies rustle: outer leaves shift a cell and flip glyph under a gust
  for (const p of canopy) {
    if (TMASK && TMASK[p.r * cols + p.c]) continue;      // the words sit in front of the trees
    const g = gust(p.c * cw, t);
    const moved = p.e > 0.35 && p.h < (g - 0.45) * 0.9;
    ctx.fillStyle = TH(p.col, p.colD);
    ctx.fillText(moved ? (p.h < 0.4 ? "'" : "*") : p.gl, (p.c + (moved ? 1 : 0)) * cw + cw / 2, p.r * ch + ch / 2 + 1);
  }
  // dry grass ground: a pale sheen band travels with each gust front
  for (const p of ground) {
    const g = gust(p.c * cw, t);
    const lit = p.h < (g - 0.7) * 0.45;
    ctx.fillStyle = lit ? TH("rgb(206,176,112)", NIGHT.sheen) : TH(p.col, p.colD);
    ctx.fillText(lit ? (p.h < 0.05 ? "~" : "'") : p.gl, p.c * cw + cw / 2, p.r * ch + ch / 2 + 1);
  }
  // seed and dust motes carried by the wind
  ctx.fillStyle = TH("rgb(160,132,88)", NIGHT.mote);
  for (const m of motes) {
    m.x += (14 + 70 * gust(m.x, t)) * m.v * dt;
    m.y += Math.sin(t * 1.6 + m.s) * 6 * dt;
    if (m.x > W + 10) { m.x = -10; m.y = H * 0.54 + hash(m.s * 100 | 0, t | 0) * H * 0.4; }
    ctx.fillText(m.s < 2 ? "'" : ".", Math.floor(m.x / cw) * cw + cw / 2, Math.floor(m.y / ch) * ch + ch / 2 + 1);
  }
}

let last = performance.now(), T = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now; T += dt;
  if (AUTO) DAYP = (DAY0 + T / CYCLE) % 1;
  else if (todT0 >= 0) {
    const u = Math.min(1, (T - todT0) / TOD_DUR);
    DAYP = (todFrom + todSpan * smooth(u) + 1) % 1;
    if (u >= 1) { DAYP = todGoal; todT0 = -1; }
  }
  NB = PIN >= 0 ? PIN : nightAmt(DAYP); DARK = NB >= 0.5;
  const q = Math.round(NB * 64); if (q !== NBq) {
    NBq = q; NB = q / 64;
    STRIPE_C = TH("rgb(70,48,32)", "rgb(42,26,14)");
    COAT_PALE = TH([234, 220, 192], [235, 213, 171]); COAT_DARK = TH([122, 92, 62], [150, 116, 76]);
    TUFT = [TH([150, 150, 90], NIGHT.tuftTipFar), TH([120, 120, 60], NIGHT.tuftTipNear), TH([150, 168, 120], NIGHT.tuftFar), TH([104, 130, 80], NIGHT.tuftNear)];
    document.documentElement.classList.toggle("is-night", DARK);
    document.documentElement.classList.toggle("is-day", !DARK);
  } else NB = NBq / 64;
  animals.forEach((a) => update(a, dt));
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (NB < 1) ctx.drawImage(bg, 0, 0);
  if (NB > 0) { ctx.globalAlpha = NB; ctx.drawImage(bgN, 0, 0); ctx.globalAlpha = 1; }
  if (NB > 0 && NB < 1) {
    ctx.globalAlpha = 0.28 * Math.sin(Math.PI * NB);
    ctx.fillStyle = "#f4ae52"; ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.globalAlpha = 1;
  }
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  setFont();
  drawSky(T);
  drawWords(T);
  drawLive(T, dt);
  drawClicks(T, dt);
  // painter's order by ground line: tufts and animals interleave
  const items = tufts.map((tf) => ({ y: tf.y, tf })).concat(animals.map((a) => ({ y: a.gy * H, a })));
  items.sort((p, q) => p.y - q.y);
  for (const it of items) it.a ? drawAnimal(it.a) : drawTuft(it.tf, T);
  drawClearings();
  if (!RM.matches || todT0 >= 0) raf = requestAnimationFrame(frame);
}
// Clearings: the page's type sits on the scene with no boxes. Instead the scene thins out around each line of
// text: every cell near a line box is painted over with the sky's current colour, fully under the words and
// fading to nothing a few cells out. It follows the type as the page scrolls, scrubs and fades it.
const CLEAR_SEL = ".copy > *, .top nav a, .top .btn, .tod, .cta, .rail button, .scene h2, .scene h3, .scene li, .scene .empty, .scene .lead";
let CMASK = new Float32Array(0);
function effOpacity(el) {
  let o = 1;
  for (let n = el; n && n !== document.body; n = n.parentElement) {
    const cs = getComputedStyle(n);
    if (cs.visibility === "hidden" || cs.display === "none") return 0;
    o *= +cs.opacity;
    if (o < 0.02) return 0;
  }
  return o;
}
function skyRGB() {
  const v = Math.round(255 * (1 - NB)), w = 0.28 * Math.sin(Math.PI * NB);   // matches the base sky + dusk wash
  return [Math.round(v + (244 - v) * w), Math.round(v + (174 - v) * w), Math.round(v + (82 - v) * w)];
}
function drawClearings() {
  const n = cols * rows;
  if (CMASK.length !== n) CMASK = new Float32Array(n); else CMASK.fill(0);
  const cvb = cv.getBoundingClientRect(), PADX = 1.5, PADY = 0.6, F = 3.5;
  let any = false;
  for (const el of document.querySelectorAll(CLEAR_SEL)) {
    const op = effOpacity(el);
    if (!op) continue;
    const rg = document.createRange(); rg.selectNodeContents(el);
    let rects = Array.from(rg.getClientRects());
    if (!rects.length) rects = [el.getBoundingClientRect()];
    for (const b of rects) {
      if (b.width < 1 || b.height < 1) continue;
      const x0 = (b.left - cvb.left) / cw - PADX, x1 = (b.right - cvb.left) / cw + PADX;
      const y0 = (b.top - cvb.top) / ch - PADY, y1 = (b.bottom - cvb.top) / ch + PADY;
      if (x1 + F < 0 || y1 + F < 0 || x0 - F > cols || y0 - F > rows) continue;
      for (let r = Math.max(0, Math.floor(y0 - F)); r <= Math.min(rows - 1, Math.ceil(y1 + F)); r++) {
        const cy = r + 0.5, dy = cy < y0 ? y0 - cy : cy > y1 ? cy - y1 : 0;
        for (let c = Math.max(0, Math.floor(x0 - F)); c <= Math.min(cols - 1, Math.ceil(x1 + F)); c++) {
          const cx = c + 0.5, dx = cx < x0 ? x0 - cx : cx > x1 ? cx - x1 : 0;
          const d = Math.hypot(dx, dy * 1.45) / F;               // cells are ~1.45x taller than wide
          if (d >= 1) continue;
          const a = (1 - smooth(d)) * op, i = r * cols + c;
          if (a > CMASK[i]) { CMASK[i] = a; any = true; }
        }
      }
    }
  }
  if (!any) return;
  const [R, G, B] = skyRGB();
  for (let i = 0; i < n; i++) {
    const a = CMASK[i]; if (a < 0.02) continue;
    ctx.fillStyle = `rgba(${R},${G},${B},${(a * 0.94).toFixed(3)})`;
    ctx.fillRect((i % cols) * cw, ((i / cols) | 0) * ch, cw, ch);
  }
}
// Reduced motion: one still frame, a few seconds into the walk so the animals are spread out and mid-stride.
let raf = 0;
function still() {
  cancelAnimationFrame(raf);
  for (let i = 0; i < 90; i++) { T += 1 / 30; animals.forEach((a) => update(a, 1 / 30)); }
  last = performance.now();
  frame(last);
}
function start() {
  cancelAnimationFrame(raf);
  if (RM.matches) still();
  else { last = performance.now(); raf = requestAnimationFrame(frame); }
}
let sized = "";
const fit = () => {
  const b = cv.getBoundingClientRect(), key = `${Math.round(b.width)}x${Math.round(b.height)}x${devicePixelRatio}`;
  if (key === sized) return;
  sized = key;
  resize();
  if (RM.matches) frame(performance.now());
};
if (window.ResizeObserver) new ResizeObserver(fit).observe(cv); else addEventListener("resize", fit);
fit();
RM.addEventListener("change", start);
start();
(function () {
  const b = document.querySelector(".tod");
  if (!b) return;
  if (AUTO || PIN >= 0) { b.hidden = true; return; }
  const label = () => { const n = todGoal === 0.75, t = n ? "Switch to day" : "Switch to night"; b.setAttribute("aria-label", t); b.title = t; };
  label();
  b.addEventListener("click", () => {
    todGoal = todGoal === 0.75 ? 0.25 : 0.75;
    let d = ((todGoal - DAYP) % 1 + 1) % 1;          // always run the sky forward
    if (d < 0.02) d += 1;
    todFrom = DAYP; todSpan = d; todT0 = T;
    if (RM.matches) { todT0 = -1; DAYP = todGoal; frame(performance.now()); }
    else if (!raf) raf = requestAnimationFrame(frame);
    try { localStorage.setItem("thyla-tod", todGoal === 0.75 ? "night" : "day"); } catch (_) {}
    label();
  });
})();
if (document.fonts) document.fonts.load('600 12px "Geist Mono"').then(() => { sized = ""; fit(); }).catch(() => {});
})();
