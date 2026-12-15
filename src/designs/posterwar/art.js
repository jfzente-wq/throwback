// Printed matter: the gig-poster card faces (two inks per decade on paper, real multiply inside each static SVG), halftones, torn edges.
import { setType, oneLine, svgText, LH } from './type.js';
export const INK = ['#F2402B', '#1E4FDB'], MIX = '#32104A', PAPER = '#FAF6EC', BLACK = '#17101F';
export const rng = s => { let x = 2166136261; for (const c of String(s)) x = Math.imul(x ^ c.charCodeAt(0), 16777619); return () => { x = Math.imul(x ^ (x >>> 15), 2246822519) + 0x6D2B79F5 | 0; return ((x ^ (x >>> 13)) >>> 0) / 4294967296; }; };
const n1 = v => +v.toFixed(1), dot = (x, y, r) => `M${n1(x - r)} ${n1(y)}a${n1(r)} ${n1(r)} 0 1 0 ${n1(2 * r)} 0a${n1(r)} ${n1(r)} 0 1 0 ${n1(-2 * r)} 0`;
/** staggered dot screen; size(x, y) -> radius factor 0..1 */
export function screen(x0, y0, x1, y1, g, size) { let d = '', row = 0; for (let y = y0; y <= y1; y += g * .5, row++) for (let x = x0 + (row % 2 ? g / 2 : 0); x <= x1; x += g) { const r = size(x, y) * g * .5; if (r > g * .06) d += dot(x, y, r); } return d; }

// [light ink, dark ink] by decade. The dark one always carries the year on the light one or on paper.
const PAIRS = { 1950: ['#E9C46A', '#7A1F2B'], 1960: ['#FF8A3C', '#8E1246'], 1970: ['#F3B229', '#7B2D12'], 1980: ['#FF86B4', '#0B5560'], 1990: ['#B9D04A', '#4A2391'], 2000: ['#76C4EC', '#A8231A'], 2010: ['#6ED3AE', '#1B2A66'], 2020: ['#C3A8F2', '#0D5A41'] };
export const pair = y => PAIRS[Math.min(2020, Math.max(1950, Math.floor(y / 10) * 10))];

const MOTIF = [
  (x, y, r) => dot(x, y, r),
  (x, y, r) => screen(x - r, y - r, x + r, y + r, r * .2, (a, b) => { const d = Math.hypot(a - x, b - y) / r; return d > .98 ? 0 : 1.02 - d * .72; }),
  (x, y, r) => { let d = ''; for (let k = 1; k > .1; k -= .3) d += dot(x, y, r * k) + dot(x, y, r * (k - .15)); return d; },
  (x, y, r) => { let d = ''; for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283, b = a + .262; d += `M${n1(x)} ${n1(y)}L${n1(x + Math.cos(a) * r * 1.5)} ${n1(y + Math.sin(a) * r * 1.5)}L${n1(x + Math.cos(b) * r * 1.5)} ${n1(y + Math.sin(b) * r * 1.5)}z`; } return d; },
  (x, y, r) => { let d = ''; for (let i = 0; i < 6; i++) { const yy = y - r + i * r / 3; d += `M${n1(x - r * 1.4)} ${n1(yy)}h${n1(r * 2.8)}v${n1(r * (.28 - i * .04))}h${n1(-r * 2.8)}z`; } return d; },
  (x, y, r) => `M${n1(x - r)} ${n1(y)}a${n1(r)} ${n1(r)} 0 0 1 ${n1(2 * r)} 0zM${n1(x - r)} ${n1(y + r)}a${n1(r)} ${n1(r)} 0 0 1 ${n1(2 * r)} 0z`,
  (x, y, r) => `M${n1(x - r)} ${n1(y + r)}L${n1(x)} ${n1(y - r)}L${n1(x + r)} ${n1(y + r)}zM${n1(x)} ${n1(y + r)}L${n1(x + r)} ${n1(y - r)}L${n1(x + 2 * r)} ${n1(y + r)}zM${n1(x - 2 * r)} ${n1(y + r)}L${n1(x - r)} ${n1(y - r)}L${n1(x)} ${n1(y + r)}z`,
  (x, y, r) => screen(x - r, y - r, x + r, y + r, r * .22, (a, b) => Math.max(0, (b - y + r) / (2 * r))),
];
export const motif = (k, x, y, r, fill, mul = true) => `<path d="${MOTIF[k % MOTIF.length](x, y, r)}" fill="${fill}" fill-rule="evenodd"${mul ? ' style="mix-blend-mode:multiply"' : ''}/>`;

const uniq = s => { const p = [...new Set(s.split(' & ').map(x => x.trim()))]; return p.slice(0, 2).join(' & '); };
export const shortArtist = a => uniq(a);
export const shortTitle = t => { const k = t.replace(/\s*[([].*$/, '').replace(/\s+-\s+.*$/, '').trim(); return k.length > 1 ? k : t; };
/** text block from y (cap top), returns {svg, h} */
function block(text, x, y, W, H, fill, o = {}) {
  let ws = text.split(/\s+/), ls = setType(text, W, H, { lines: 3, lo: 56, hi: 118, even: true, max: 22, ...o });
  while (ws.length > 1 && ls[0].fs < (o.min || 12.2)) { ws = ws.slice(0, -1); ls = setType(ws.join(' ') + '…', W, H, { lines: 3, lo: 56, hi: 118, even: true, max: 22, ...o }); }
  if (ws.length === 1) { let w = ws[0]; while (w.length > 4 && ls[0].fs < (o.min || 12.2) * .95) { w = w.slice(0, -1); ls = setType(w + '…', W, H, { lines: 1, lo: 56, hi: 118, max: 22, ...o }); } }
  let yy = y, s = ''; for (const l of ls) { s += svgText(l, x, yy + l.fs * .68, fill); yy += l.fs * LH; }
  return { svg: s, h: yy - y - ls[ls.length - 1].fs * (LH - .68) };
}
const low = (text, x, bottom, W, H, fill, o) => { const b = block(text, x, 0, W, H, fill, o); return { svg: `<g transform="translate(0 ${(bottom - b.h).toFixed(2)})">${b.svg}</g>`, h: b.h }; };
const MUL = 'mix-blend-mode:multiply';
const yr = (s, x, y, W, fill, max, o = {}) => { const l = oneLine(s, W, max, 50, 150); return { svg: svgText(l, x, y + l.fs * .68, fill, o.mul ? MUL : ''), h: l.fs * .68 }; };

/** 100 x 140 units */
export function faceSVG(song) {
  const r = rng(song.t + song.a), [A, B] = pair(song.y), y = String(song.y), a = shortArtist(song.a), t = shortTitle(song.t), k = Math.floor(r() * 8), T = Math.floor(r() * 6), L = 6, W = 88; let s = '';
  const bg = c => `<path d="M0 0h100v140H0z" fill="${c}"/>`;
  if (T === 0) { // two-storey year on the light ink, paper knock-out behind it
    s = bg(A) + motif([0, 2, 3, 5][k % 4], 30 + r() * 40, 46, 34, PAPER, false);
    const ti = low(t, L, 134, W, 20, B, { lines: 2, max: 14 }), ar = low(a, L, 134 - ti.h - 4, W, 22, BLACK, { lines: 2, max: 15 }); const mx = (134 - ti.h - ar.h - 4 - 6 - 6 - 3) / 2 / .68, u = yr(y.slice(0, 2), L, 6, W, B, mx, { mul: 1 }); s += u.svg + yr(y.slice(2), L, 9 + u.h, W, B, mx, { mul: 1 }).svg + ar.svg + ti.svg;
  } else if (T === 1) { // dark sheet, light motif, paper year through the middle
    s = bg(B) + motif(k, 50, 70, 44, A, false) + `<path d="M0 43h100v54H0z" fill="${B}"/>` + yr(y, L, 47, W, PAPER, 72).svg;
    const ar = block(a, L, 7, W, 32, A, { lines: 2 }), ti = low(t, L, 133, W, 31, PAPER, { lines: 2, max: 19 }), z = h => `<path d="M0 0h100v${n1(h)}H0z" fill="${B}"/>`; s += z(ar.h + 11) + `<g transform="translate(0 ${n1(129 - ti.h)})">${z(ti.h + 11)}</g>` + ar.svg + ti.svg;
  } else if (T === 2) { // paper, diagonal light field, year printed over it at the foot
    s = bg(PAPER) + `<path d="M0 ${n1(66 + r() * 14)}L100 ${n1(44 + r() * 12)}V140H0z" fill="${A}"/>` + motif([0, 1, 2, 7][k % 4], 72, 64, 26, B.replace('#', '#') + '40', false);
    const u = yr(y, L, 86, W, B, 72, { mul: 1 }); s += u.svg + block(a, L, 7, W, 40, B, { lines: 3, max: 24 }).svg + low(t, L, 81, W, 28, BLACK, { lines: 2, max: 15 }).svg;
  } else if (T === 3) { // light sheet, dark head block with the act, year hanging from it
    s = bg(A) + `<path d="M0 0h100v46H0z" fill="${B}"/>` + motif([1, 7, 4, 3][k % 4], 50, 118, 30, PAPER, false);
    s += block(a, L, 7, W, 33, PAPER, { lines: 2 }).svg + yr(y, L, 52, W, B, 72).svg + `<path d="M0 108h100v32H0z" fill="${A}"/>` + low(t, L, 133, W, 26, B, { lines: 2, max: 17 }).svg;
  } else if (T === 4) { // split sheet: century above, year below, inks swapped
    s = bg(A) + `<path d="M0 70h100v70H0z" fill="${B}"/>` + motif([0, 2, 5][k % 3], 78, 70, 26, r() < .5 ? PAPER : A, false);
    const ar = block(a, L, 6, W, 20, B, { lines: 1, max: 15 }), ti = low(t, L, 134, W, 20, A, { lines: 1, max: 15 }); s += `<path d="M0 0h100v${n1(ar.h + 10)}H0z" fill="${A}"/><path d="M0 ${n1(130 - ti.h)}h100v${n1(ti.h + 10)}H0z" fill="${B}"/>` + ar.svg + ti.svg;
    const h = 70 - ar.h - 13; s += yr(y.slice(0, 2), L, 70 - 3 - h * .97, W, B, h / .7).svg + yr(y.slice(2), L, 73, W, PAPER, (70 - ti.h - 13) / .7).svg;
  } else { // striped or screened sheet with the year on a pasted label
    s = bg(PAPER) + motif([4, 7, 6, 3][k % 4], 50, 30, 44, A, false) + `<path d="M0 ${n1(39 + r() * 4)}L100 ${n1(36 + r() * 4)}V93L0 91z" fill="${B}"/>` + yr(y, L, 43, W, A, 68).svg + `<path d="M0 92h100v48H0z" fill="${PAPER}"/>`;
    const ar = block(a, L, 96.5, W, 20, B, { lines: 2, max: 14 }); s += ar.svg + low(t, L, 134.5, W, Math.max(11, 34 - ar.h), BLACK, { lines: 2, max: 14 }).svg;
  }
  return `<svg class="art" viewBox="0 0 100 140" aria-hidden="true">${s}<path d="M.9 .9h98.2v138.2H.9z" fill="none" stroke="${PAPER}" stroke-width="1.8"/></svg>`;
}
/** the running year on the strip that stays visible in a crowded row */
export function stripSVG(song) {
  const [A, B] = pair(song.y), l = oneLine(String(song.y), 128, 41, 60, 150), n = oneLine(shortArtist(song.a), 128, 12.5, 56, 110);
  return `<svg class="vy" viewBox="0 0 35 140" aria-hidden="true" style="overflow:visible"><path d="M0 0h100v140H0z" fill="${B}"/><g transform="translate(47 134) rotate(-90)">${svgText(n, 0, 0, PAPER)}</g><g transform="translate(31.2 134) rotate(-90)">${svgText(l, 0, 0, A)}</g><path d="M.9 0v140M0 .9h100M0 139.1h100" stroke="${PAPER}" stroke-width="1.8"/></svg>`;
}
/** jagged horizontal tear across w; n teeth, amp high. Returns points left to right. */
export function tear(seed, w, n, amp, slope = 0) { const r = rng(seed), p = []; for (let i = 0; i <= n; i++) { const x = i === 0 ? 0 : i === n ? w : w * (i + (r() - .5) * .55) / n; p.push([+x.toFixed(1), +(-slope + 2 * slope * x / w + (i % 2 ? 1 : -1) * amp * (.55 + r() * .45)).toFixed(1)]); } return p; }
export const pts = p => p.map(q => q.join(' ')).join('L');
export const sticker = '<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="54" cy="55" r="45" fill="#32104A"/><circle cx="50" cy="50" r="46" fill="#FAF6EC"/><circle cx="50" cy="50" r="38" class="own"/><path fill="#FAF6EC" d="M50 19l7 17 17-10-10 17 17 7-17 7 10 17-17-10-7 17-7-17-17 10 10-17-17-7 17-7-10-17 17 10z"/><circle cx="50" cy="50" r="8" class="own"/></svg>';
/** the big sheet of the reveal: act and song with a motif in the placing team's ink, no hint of the decade */
export function sheetSVG(song, team) {
  const r = rng(song.t + song.a), k = Math.floor(r() * 8), a = block(shortArtist(song.a), 6, 8, 88, 46, BLACK, { lines: 3, max: 34, lo: 50, min: 7 }), t = low(shortTitle(song.t), 6, 133, 88, 46, BLACK, { lines: 3, max: 30, lo: 50, min: 7 });
  return `<svg class="art" viewBox="0 0 100 140"><path d="M0 0h100v140H0z" fill="${PAPER}"/>${motif(k, 50, 70, 40, INK[team])}<g class="txt">${a.svg}${t.svg}</g></svg>`;
}
