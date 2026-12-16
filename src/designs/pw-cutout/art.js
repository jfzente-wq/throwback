// Cut paper: card faces are one plain sheet with one or two scissor-cut shapes, slightly uneven cut-out numerals, small straight type.
import { setType, oneLine, svgText, LH } from './type.js';
// tomato and deep teal: the two big sheets; MUTE = the same sheets when it is not their turn
export const INK = ['#D2412B', '#0E5560'], MUTE = ['#E2836E', '#48A8A4'], PAPER = '#F3EBDA', BLACK = '#26212B';
export let ACC = '#F0B63A';
export function setPalette(p) { INK[0] = p.cut[0]; INK[1] = p.cut[1]; MUTE[0] = p.mute[0]; MUTE[1] = p.mute[1]; ACC = p.acc; }
// five muted papers for the posters
export const SHEETS = ['#DDA640', '#A8B58B', '#D68C84', '#7F9FB5', '#EBE0C9'];
export const rng = s => { let x = 2166136261; for (const c of String(s)) x = Math.imul(x ^ c.charCodeAt(0), 16777619); return () => { x = Math.imul(x ^ (x >>> 15), 2246822519) + 0x6D2B79F5 | 0; return ((x ^ (x >>> 13)) >>> 0) / 4294967296; }; };
const n1 = v => +v.toFixed(1);

const uniq = s => [...new Set(s.split(' & ').map(x => x.trim()))].slice(0, 2).join(' & ');
export const shortArtist = uniq;
export const shortTitle = t => { const k = t.replace(/\s*[([].*$/, '').replace(/\s+-\s+.*$/, '').trim(); return k.length > 1 ? k : t; };
/** text block from y (cap top) -> {svg, h} */
function block(text, x, y, W, H, fill, o = {}) {
  const cfg = { lines: 2, lo: 56, hi: 118, even: true, max: 13.5, ...o };
  let ws = text.split(/\s+/), ls = setType(text, W, H, cfg);
  while (ws.length > 1 && ls[0].fs < 12.2) { ws = ws.slice(0, -1); ls = setType(ws.join(' ') + '…', W, H, cfg); }
  if (ws.length === 1) { let w = ws[0]; while (w.length > 4 && ls[0].fs < 11.6) { w = w.slice(0, -1); ls = setType(w + '…', W, H, { ...cfg, lines: 1 }); } }
  let yy = y, s = ''; for (const l of ls) { s += svgText(l, x, yy + l.fs * .68, fill, o.style || ''); yy += l.fs * LH; }
  return { svg: s, h: yy - y - ls[ls.length - 1].fs * (LH - .68) };
}
const low = (text, x, bottom, W, H, fill, o) => { const b = block(text, x, 0, W, H, fill, o); return { svg: `<g transform="translate(0 ${(bottom - b.h).toFixed(2)})">${b.svg}</g>`, h: b.h }; };

// ---- scissor shapes: straight cuts, a few curves ----
const P = (cx, cy, rot, x, y) => { const c = Math.cos(rot), s = Math.sin(rot); return `${n1(cx + x * c - y * s)} ${n1(cy + x * s + y * c)}`; };
const SHAPES = [
  (r, cx, cy, s, a) => { const n = 5 + Math.floor(r() * 3); let d = ''; for (let i = 0; i < n; i++) { const t = i / n * 6.283 + (r() - .5) * .6, k = s * (.58 + r() * .46); d += (i ? 'L' : 'M') + P(cx, cy, a, Math.cos(t) * k, Math.sin(t) * k); } return d + 'z'; },
  (r, cx, cy, s, a) => `M${P(cx, cy, a, -s * 1.15, 0)}Q${P(cx, cy, a, 0, -s * .95)} ${P(cx, cy, a, s * 1.15, 0)}Q${P(cx, cy, a, 0, s * .7)} ${P(cx, cy, a, -s * 1.15, 0)}z`,
  (r, cx, cy, s, a) => `M${P(cx, cy, a, -s * .6, -s * .6)}L${P(cx, cy, a, s * 1.05, -s * .6)}A${n1(s * 1.65)} ${n1(s * 1.65)} 0 0 1 ${P(cx, cy, a, -s * .6, s * 1.05)}z`,
  (r, cx, cy, s, a) => `M${P(cx, cy, a, -s * 1.2, -s * .35)}L${P(cx, cy, a, s * 1.15, -s * .52)}L${P(cx, cy, a, s * 1.0, s * .42)}L${P(cx, cy, a, -s * 1.1, s * .5)}z`,
  (r, cx, cy, s, a) => `M${P(cx, cy, a, 0, -s)}A${n1(s)} ${n1(s)} 0 0 1 ${P(cx, cy, a, 0, s)}A${n1(s * 1.45)} ${n1(s * 1.45)} 0 0 0 ${P(cx, cy, a, 0, -s)}z`,
];
// one big confident silhouette in the band between title and year; its colour is a strong contrast to the sheet
const LUM = [.45, .44, .38, .33, .76];
const sheetOf = y => { const d = Math.min(2020, Math.max(1950, Math.floor(y / 10) * 10)); return { 1950: 0, 1960: 0, 1970: 1, 1980: 2, 1990: 3, 2000: 3, 2010: 4, 2020: 4 }[d]; };
const TERRA = '#B5523B', DEEP = '#2E6B6E', OPT = [[DEEP, TERRA], [TERRA, SHEETS[4]], [DEEP, SHEETS[4]], [SHEETS[4], SHEETS[0]], [TERRA, DEEP]];
function composition(r, si, top) {
  const c = OPT[si][Math.floor(r() * 2)], k = [0, 1, 2, 4][Math.floor(r() * 4)], cy = (top + 96) / 2, s = (96 - top) / 2 * 1.05, cx = 50 + (r() - .5) * 22, sx = 1.45 + r() * .4;
  return `<path d="${SHAPES[k](r, cx, cy, s, (r() - .5) * .5)}" fill="${c}" transform="translate(${n1(cx)} ${n1(cy)}) scale(${sx.toFixed(2)} 1) translate(${-n1(cx)} ${-n1(cy)})"/><path d="M-5 -5h110v${n1(top + 5)}H-5z" fill="${SHEETS[si]}"/>`;
}
/** uneven cut-out digits: each one a few degrees off, a little off the line. w = run length, base = baseline */
function digits(year, x0, w, base, l, fill, r) {
  const cell = w / 4; let s = '';
  [...String(year)].forEach((d, i) => {
    const x = x0 + cell * (i + .5) + (r() - .5) * 1.8, y = base + (r() - .5) * 3, a = (r() < .5 ? -1 : 1) * (1 + r() * 2);
    s += `<text x="${n1(x)}" y="${n1(y)}" text-anchor="middle" fill="${fill}" font-size="${l.fs.toFixed(1)}" style="font-stretch:${l.wd.toFixed(1)}%" transform="rotate(${a.toFixed(1)} ${n1(x)} ${n1(y - l.fs * .34)})">${d}</text>`;
  });
  return s;
}

/** 100 x 140 units */
export function faceSVG(song, o = {}) {
  const r = rng(song.t + song.a), si = sheetOf(song.y), L = 6, W = 88, dg = oneLine('0000', 84, 58, 50, 110);
  const ar = block(shortArtist(song.a), L, 7, W, 14, BLACK, { lines: 1 }), ti = block(shortTitle(song.t), L, 7 + ar.h + 3, W, 14, BLACK, { lines: 1, style: 'opacity:.82' });
  const year = o.year === false ? '' : digits(song.y, L, W, 134, dg, BLACK, r);
  return `<svg class="art" viewBox="0 0 100 140" aria-hidden="true"><path d="M0 0h100v140H0z" fill="${SHEETS[si]}"/>${composition(r, si, 7 + ar.h + ti.h + 9)}${year}${ar.svg}${ti.svg}<path d="M.5 .5H99.5V139.5H.5z" fill="none" stroke="${BLACK}" stroke-opacity=".16"/></svg>`;
}
/** the running year and the act on the strip that stays visible in a crowded row */
export function stripSVG(song) {
  const S = SHEETS[sheetOf(song.y)], l = oneLine('0000', 116, 26, 50, 150), r2 = rng(song.y + song.t);
  let a = shortArtist(song.a).toUpperCase(), n = oneLine(a, 124, 10.8, 50, 110);
  while (a.length > 4 && n.fs < 10.8) { a = a.slice(0, -2) + '…'; n = oneLine(a, 124, 10.8, 50, 110); }
  return `<svg class="vy" viewBox="0 0 100 140" aria-hidden="true"><path d="M0 0h100v140H0z" fill="${S}"/><g transform="translate(20 135) rotate(-90)">${digits(song.y, 0, 116, 0, l, BLACK, r2)}</g><g transform="translate(34 135) rotate(-90)">${svgText(n, 0, 0, BLACK)}</g><path d="M.5 0V140" stroke="${BLACK}" stroke-opacity=".28"/></svg>`;
}
export const sticker = '<svg viewBox="0 0 100 100" aria-hidden="true"><polygon points="35.5,10 72.5,8 97.5,33 99.5,72 74.5,99 34.5,97 9.5,74 7.5,34" fill="#17101F" opacity=".42"/><polygon points="32,6 69,4 94,29 96,68 71,95 31,93 6,70 4,30" fill="#FAF5EB"/><polygon points="35,15 67,13 86,33 87,66 67,86 34,85 14,66 13,34" class="own"/><polygon points="50,35 64,49 49,65 36,51" fill="#FAF5EB"/></svg>';
