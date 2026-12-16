// Printed matter: the gig-poster card faces (two inks per decade on paper, real multiply inside each static SVG), torn edges.
import { setType, oneLine, svgText, LH } from './type.js';
export const INK = ['#F2402B', '#1E4FDB'], PAPER = '#FAF6EC', BLACK = '#17101F';
export let MIX = '#32104A';
export function setPalette(p) { INK[0] = p.ink[0]; INK[1] = p.ink[1]; MIX = p.mix; }
export const rng = s => { let x = 2166136261; for (const c of String(s)) x = Math.imul(x ^ c.charCodeAt(0), 16777619); return () => { x = Math.imul(x ^ (x >>> 15), 2246822519) + 0x6D2B79F5 | 0; return ((x ^ (x >>> 13)) >>> 0) / 4294967296; }; };
const n1 = v => +v.toFixed(1), dot = (x, y, r) => `M${n1(x - r)} ${n1(y)}a${n1(r)} ${n1(r)} 0 1 0 ${n1(2 * r)} 0a${n1(r)} ${n1(r)} 0 1 0 ${n1(-2 * r)} 0`;

// [light ink, dark ink] by decade: one tuned family that sits with the red and the cobalt. The dark ink always carries the year on the light one or on paper.
const PAIRS = { 1950: ['#E6C9A0', '#5A1E3A'], 1960: ['#F0C25A', '#4A1D55'], 1970: ['#F2A38F', '#8E1F16'], 1980: ['#F2B8C6', '#5A1740'], 1990: ['#C9B8E8', '#32104A'], 2000: ['#AEC0F0', '#1B3A9E'], 2010: ['#8FCBC0', '#143C6B'], 2020: ['#CFE0A0', '#1E3F3A'] };
export const pair = y => PAIRS[Math.min(2020, Math.max(1950, Math.floor(y / 10) * 10))];

// one large motif per poster
const MOTIF = [
  (x, y, r) => dot(x, y, r),
  (x, y, r) => { let d = ''; for (let k = 1; k > .1; k -= .3) d += dot(x, y, r * k) + dot(x, y, r * (k - .15)); return d; },
  (x, y, r) => { let d = ''; for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283, b = a + .262; d += `M${n1(x)} ${n1(y)}L${n1(x + Math.cos(a) * r)} ${n1(y + Math.sin(a) * r)}L${n1(x + Math.cos(b) * r)} ${n1(y + Math.sin(b) * r)}z`; } return d; },
  (x, y, r) => { let d = ''; for (let i = 0; i < 5; i++) { const yy = y - r + i * r * .42; d += `M${n1(x - r * 1.3)} ${n1(yy)}h${n1(r * 2.6)}v${n1(r * .24)}h${n1(-r * 2.6)}z`; } return d; },
  (x, y, r) => `M${n1(x - r)} ${n1(y + r)}L${n1(x)} ${n1(y - r)}L${n1(x + r)} ${n1(y + r)}zM${n1(x)} ${n1(y + r)}L${n1(x + r)} ${n1(y - r)}L${n1(x + 2 * r)} ${n1(y + r)}z`,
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
const yr = (s, x, y, W, fill, max) => { const l = oneLine(s, W, max, 50, 150); return { svg: svgText(l, x, y + l.fs * .68, fill), h: l.fs * .68 }; };

/** 100 x 140 units: three poster templates, the year is the poster */
export function faceSVG(song) {
  const r = rng(song.t + song.a), [A, B] = pair(song.y), y = String(song.y), T = Math.floor(r() * 3), k = Math.floor(r() * 5), L = 6, W = 88, bg = c => `<path d="M0 0h100v140H0z" fill="${c}"/>`;
  const ar = (fill, w = W, o = {}) => block(shortArtist(song.a), L, 7, w, o.H || 12, fill, { lines: 1, max: 13, min: 11, ...o }), ti = fill => low(shortTitle(song.t), L, 134, W, 22, fill, { lines: 2, max: 12.5, min: 11.6 });
  let s;
  if (T === 0) { // light sheet, paper motif behind a two-storey year in the dark ink
    const u = yr(y.slice(0, 2), L, 22, W, B, 56); s = bg(A) + ar(B).svg + u.svg + yr(y.slice(2), L, 27 + u.h, W, B, 56).svg + ti(BLACK).svg;
  } else if (T === 1) { // dark sheet, light motif above a one-line paper year
    s = bg(B) + motif(k, 50, 48, 24, A, false) + ar(A).svg + yr(y, L, 76, W, PAPER, 54).svg + ti(PAPER).svg;
  } else { // paper, light slab at the foot, dark motif and act up top, year on the slab
    s = bg(PAPER) + `<path d="M0 ${n1(58 + r() * 8)}L100 ${n1(52 + r() * 8)}V140H0z" fill="${A}"/>` + motif(k % 4, 77, 33, 16, B, false) + ar(B, 46, { lines: 3, max: 12, H: 36 }).svg + yr(y, L, 72, W, B, 54).svg + ti(BLACK).svg;
  }
  return `<svg class="art" viewBox="0 0 100 140" aria-hidden="true">${s}<path d="M.9 .9h98.2v138.2H.9z" fill="none" stroke="${PAPER}" stroke-width="1.8"/></svg>`;
}/** the running year on the strip that stays visible in a crowded row */
export function stripSVG(song) {
  const [A, B] = pair(song.y), l = oneLine(String(song.y), 128, 41, 60, 150), n = oneLine(shortArtist(song.a), 128, 12.5, 56, 110);
  return `<svg class="vy" viewBox="0 0 35 140" aria-hidden="true" style="overflow:visible"><path d="M0 0h100v140H0z" fill="${B}"/><g transform="translate(47 134) rotate(-90)">${svgText(n, 0, 0, PAPER)}</g><g transform="translate(31.2 134) rotate(-90)">${svgText(l, 0, 0, A)}</g><path d="M.9 0v140M0 .9h100M0 139.1h100" stroke="${PAPER}" stroke-width="1.8"/></svg>`;
}
/** jagged horizontal tear across w; n teeth, amp high. Returns points left to right. */
export function tear(seed, w, n, amp, slope = 0) { const r = rng(seed), p = []; for (let i = 0; i <= n; i++) { const x = i === 0 ? 0 : i === n ? w : w * (i + (r() - .5) * .55) / n; p.push([+x.toFixed(1), +(-slope + 2 * slope * x / w + (i % 2 ? 1 : -1) * amp * (.55 + r() * .45)).toFixed(1)]); } return p; }
export const pts = p => p.map(q => q.join(' ')).join('L');
export const sticker = '<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="53" cy="54" r="44" class="mix"/><circle cx="50" cy="50" r="44" fill="#FAF6EC" stroke="#17101F" stroke-width="3"/><circle cx="50" cy="50" r="36" class="own"/><circle cx="50" cy="50" r="30" fill="none" stroke="#FAF6EC" stroke-width="2" stroke-dasharray="6 4"/><path fill="#FAF6EC" d="M50 22l5.5 16.5L72 32l-9.5 14.5L78 50l-15.5 3.5L72 68l-16.5-6.5L50 78l-5.5-16.5L28 68l9.5-14.5L22 50l15.5-3.5L28 32l16.5 6.5z"/><circle cx="50" cy="50" r="9" class="own"/><circle cx="50" cy="50" r="4" fill="#FAF6EC"/></svg>';
/** the big sheet of the reveal: act and song with a motif in the placing team's ink, no hint of the decade */
export function sheetSVG(song, team) {
  const r = rng(song.t + song.a), k = Math.floor(r() * 8), a = block(shortArtist(song.a), 6, 8, 88, 46, BLACK, { lines: 3, max: 34, lo: 50, min: 7 }), t = low(shortTitle(song.t), 6, 133, 88, 46, BLACK, { lines: 3, max: 30, lo: 50, min: 7 });
  return `<svg class="art" viewBox="0 0 100 140"><path d="M0 0h100v140H0z" fill="${PAPER}"/>${motif(k, 50, 70, 40, INK[team])}<g class="txt">${a.svg}${t.svg}</g></svg>`;
}
