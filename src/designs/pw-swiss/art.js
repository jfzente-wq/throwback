// Swiss poster faces: one geometric form per song, three flat colours from a five-colour palette, the year always on the same baseline.
import { esc } from '../../core/engine.js';
import { fit, wrap, clip } from './type.js';
export let RED = '#C8281E', BLUE = '#1E3F9E', YEL = '#F2B91B';
export const INKC = '#16150F', PAPER = '#F1ECE0', INK = [RED, BLUE];
export function setPalette(p) { RED = INK[0] = p.swiss[0]; BLUE = INK[1] = p.swiss[1]; YEL = p.swissAcc; }
export const rng = s => { let x = 2166136261; for (const c of String(s)) x = Math.imul(x ^ c.charCodeAt(0), 16777619); return () => { x = Math.imul(x ^ (x >>> 15), 2246822519) + 0x6D2B79F5 | 0; return ((x ^ (x >>> 13)) >>> 0) / 4294967296; }; };
const n1 = v => +v.toFixed(1);

// [ground, form, accent, type]
const schemes = () => [[PAPER, RED, INKC, INKC], [INKC, YEL, PAPER, PAPER], [BLUE, PAPER, YEL, PAPER], [YEL, INKC, RED, INKC], [RED, PAPER, INKC, PAPER], [PAPER, BLUE, YEL, INKC], [YEL, BLUE, PAPER, INKC]];

// forms live in a band y 52..104 and may bleed off the sides
const FORMS = [
  (r, a, b) => { const cx = n1(18 + r() * 64), R = 20 + r() * 14; return `<circle cx="${cx}" cy="78" r="${n1(R)}" fill="${a}"/><circle cx="${cx}" cy="78" r="${n1(R * .42)}" fill="${b}"/>`; },
  (r, a, b) => { const L = r() < .5, B = r() < .5, x = L ? 0 : 100, y = B ? 104 : 52, sx = L ? 1 : -1, dy = B ? -1 : 1, sw = sx * dy > 0 ? 1 : 0, q = R => `M${x} ${y}L${x + sx * R} ${y}A${R} ${R} 0 0 ${sw} ${x} ${y + dy * R}Z`, R = 58 + r() * 14; return `<path d="${q(n1(R))}" fill="${a}"/><path d="${q(n1(R * .5))}" fill="${b}"/>`; },
  (r, a, b) => { let s = '', x = 4 + r() * 20; const k = Math.floor(r() * 5); for (let i = 0; i < 5; i++) { const h = 14 + r() * 38; s += `<rect x="${n1(x)}" y="${n1(104 - h)}" width="12" height="${n1(h)}" fill="${i === k ? b : a}"/>`; x += 16; } return s; },
  (r, a, b) => { const y = 72 + r() * 18; return `<path d="M0 ${n1(y)}L100 ${n1(y - 34)}V${n1(y - 12)}L0 ${n1(y + 22)}Z" fill="${a}"/><path d="M0 ${n1(y + 26)}L100 ${n1(y - 8)}V${n1(y - 1)}L0 ${n1(y + 33)}Z" fill="${b}"/>`; },
  (r, a, b) => { const cx = 22 + r() * 56, R = 30 + r() * 10, h = (R, f) => `<path d="M${n1(cx - R)} 104A${n1(R)} ${n1(R)} 0 0 1 ${n1(cx + R)} 104Z" fill="${f}"/>`; return h(R, a) + h(R * .5, b); },
  (r, a, b) => { let s = ''; for (let i = 0; i < 4; i++) s += `<rect x="0" y="${54 + i * 13}" width="${n1(34 + r() * 66)}" height="9" fill="${i % 2 ? b : a}"/>`; return s; },
];

export const shortArtist = a => [...new Set(a.split(' & ').map(x => x.trim()))].slice(0, 2).join(' & ');
export const shortTitle = t => { const k = t.replace(/\s*[([].*$/, '').replace(/\s+-\s+.*$/, '').trim(); return k.length > 1 ? k : t; };
const T = (s, x, y, fs, wt, fill, extra = '') => `<text x="${x}" y="${y}" font-size="${n1(fs)}" font-weight="${wt}" fill="${fill}" ${extra}>${esc(String(s))}</text>`;

/** 100 x 140 units: act and title flush left at the top, the form in the middle, the year on the foot line */
export function faceSVG(song) {
  const sc = schemes(), r = rng(song.t + song.a), [g, a, b, ink] = sc[Math.floor(r() * sc.length)], form = FORMS[Math.floor(r() * FORMS.length)](r, a, b);
  const art = shortArtist(song.a), fa = Math.max(12, fit(art, 86, 14, 800, 0)), tl = wrap(shortTitle(song.t), 86, 12.5, 500, 2);
  return `<svg class="art" viewBox="0 0 100 140" aria-hidden="true"><rect width="100" height="140" fill="${g}"/><svg x="0" y="52" width="100" height="52" viewBox="0 52 100 52">${form}</svg>`
    + T(clip(art, 86, fa, 800), 7, 17, fa, 800, ink) + tl.map((l, i) => T(l, 7, 31 + i * 14, 12.5, 500, ink)).join('')
    + T(song.y, 6, 132, 33, 800, ink, 'class="yr"')
    + `<rect x=".9" y=".9" width="98.2" height="138.2" fill="none" stroke="${PAPER}" stroke-width="1.8"/></svg>`;
}
/** the running year on the strip that stays visible in a crowded row */
const decade = () => [[PAPER, INKC], [YEL, INKC], [INKC, PAPER], [BLUE, PAPER], [RED, PAPER]];
export function stripSVG(song) {
  const dc = decade(), [g, ink] = dc[((Math.floor(song.y / 10) - 195) % 5 + 5) % 5], a = shortArtist(song.a), y = String(song.y), fs = fit(y, 122, 48, 800, -.02), ln = g === PAPER ? INKC : PAPER;
  return `<svg class="vy" viewBox="0 0 100 140" aria-hidden="true"><rect width="100" height="140" fill="${g}"/>${T(y, 0, 0, fs, 800, ink, `class="yr" transform="translate(${n1(1.5 + fs * .73)} 134) rotate(-90)"`)}${T(clip(a, 112, 10, 800), 0, 0, 10, 800, ink, `transform="translate(${n1(1.5 + fs * .73 + 13.5)} 134) rotate(-90)"`)}<path d="M0 0V140M0 .6H100M0 139.4H100" stroke="${ln}" stroke-width="${g === PAPER ? 1.6 : 1.8}"/></svg>`;
}
export const BACK = `<svg class="art" viewBox="0 0 100 140" aria-hidden="true"><rect width="100" height="140" fill="${PAPER}"/><circle cx="50" cy="70" r="27" fill="none" stroke="${INKC}" stroke-width="2.4"/><rect x=".9" y=".9" width="98.2" height="138.2" fill="none" stroke="${INKC}" stroke-opacity=".25" stroke-width="1.2"/></svg>
  <div class="gl"><svg viewBox="0 0 100 100"><circle class="q" cx="50" cy="50" r="6"/><path class="gp" d="M40 30L72 50L40 70z"/><path class="ga" d="M36 30h9v40h-9zM55 30h9v40h-9z"/></svg></div>`;
export const sticker = `<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="48" fill="#FFFFFF"/><circle cx="50" cy="50" r="42" class="own"/><path d="M50 8A42 42 0 0 1 92 50H50Z" fill="#111111" fill-opacity=".28"/><rect x="44" y="22" width="12" height="56" fill="#FFFFFF"/><rect x="22" y="44" width="56" height="12" fill="#FFFFFF"/><rect x="46" y="46" width="8" height="8" fill="#111111"/></svg>`;
