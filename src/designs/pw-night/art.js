// Night posters: one template, matte, two inks each (a muted ground and a deep ink), one large tonal motif or none, the year across the full width.
import { oneLine, svgText } from './type.js';
// team fields: [full colour when it is their turn, near black while they wait]
export const FIELD = [{ on: '#9E1F2C', off: '#260D12' }, { on: '#1B3A8F', off: '#0A1228' }];
export const TOKEN = ['#D2564A', '#6F93E6'], PAPER = '#E9DFC9', DARK = '#0B0708', SOFT = '#D9CEB6', BACKCOL = '#2B1A1E';
export function setPalette(p) { FIELD[0] = { ...p.night[0] }; FIELD[1] = { ...p.night[1] }; TOKEN[0] = p.nightTok[0]; TOKEN[1] = p.nightTok[1]; }
export const rng = s => { let x = 2166136261; for (const c of String(s)) x = Math.imul(x ^ c.charCodeAt(0), 16777619); return () => { x = Math.imul(x ^ (x >>> 15), 2246822519) + 0x6D2B79F5 | 0; return ((x ^ (x >>> 13)) >>> 0) / 4294967296; }; };
const n1 = v => +v.toFixed(1);

// [ground, deep ink] by decade: warm, slightly muted. The ink carries all small text and the year on the ground.
const PAIRS = { 1950: ['#D4AE68', '#34190F'], 1960: ['#D78A62', '#3A121D'], 1970: ['#C8A03A', '#2B1A09'], 1980: ['#CC7B8E', '#2C1024'], 1990: ['#8DA46A', '#1A2818'], 2000: ['#70A2B6', '#0E2430'], 2010: ['#7DB39A', '#0F2924'], 2020: ['#A794CB', '#201636'] };
export const pair = y => PAIRS[Math.min(2020, Math.max(1950, Math.floor(y / 10) * 10))];
const hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)), mix = (a, b, k) => '#' + hex(a).map((v, i) => Math.round(v + (hex(b)[i] - v) * k).toString(16).padStart(2, '0')).join('');

// one large flat tonal shape that bleeds off the edges of the area above the year (a 100 x 54 window, clipped); null = type only
const MOTIF = [
  null,
  (x, r, f) => `<circle cx="${n1(x)}" cy="27" r="${n1(34 + r * 8)}" fill="${f}"/>`,
  (x, r, f) => `<circle cx="${n1(x)}" cy="${n1(54 + r * 10)}" r="${n1(46 + r * 6)}" fill="${f}"/>`,
  (x, r, f) => [1, .7, .4].map((k, i) => `<circle cx="${x < 50 ? 0 : 100}" cy="27" r="${n1(52 * k)}" fill="none" stroke="${f}" stroke-width="${n1(7 - i * 1.6)}"/>`).join(''),
  (x, r, f) => x < 50 ? `<path d="M0 54L0 6L100 54z" fill="${f}"/>` : `<path d="M100 54L100 6L0 54z" fill="${f}"/>`,
  (x, r, f) => [0, 1, 2, 3].map(i => `<path d="M0 ${n1(i * 14)}h100v${n1(10 - i * 1.5)}H0z" fill="${f}"/>`).join(''),
  (x, r, f) => `<path d="M${n1(x - 34)} 54V${n1(26 + r * 6)}a34 34 0 0 1 68 0V54z" fill="${f}"/>`,
  (x, r, f) => `<path d="M${n1(x)} -14L${n1(x + 46)} 27L${n1(x)} 68L${n1(x - 46)} 27z" fill="${f}"/>`,
];
const uniq = s => { const p = [...new Set(s.split(' & ').map(x => x.trim()))]; return p.slice(0, 2).join(' & '); };
export const shortArtist = a => uniq(a);
export const shortTitle = t => { const k = t.replace(/\s*[([].*$/, '').replace(/\s+-\s+.*$/, '').trim(); return k.length > 1 ? k : t; };
/** one small line, bottom edge at `bottom`; shrinks, then truncates */
function line(text, x, bottom, W, fill, max) {
  let w = text, l = oneLine(w, W, max, 54, 90);
  while (w.length > 4 && l.fs < 12.2) { w = w.slice(0, -2).trim(); l = oneLine(w + '…', W, max, 54, 90); }
  return { svg: svgText(l, x, bottom, fill), h: l.fs * .7 };
}

/** 100 x 140 units */
export function faceSVG(song) {
  const r = rng(song.t + song.a), [A0, B0] = pair(song.y), A = mix(A0, '#000000', .14), B = mix(B0, '#000000', .5), y = String(song.y), k = Math.floor(r() * 8), L = 6, W = 88;
  const px = 15 + r() * 70, pr = r(), mo = MOTIF[k];
  const yl = oneLine(y, W, 60, 50, 105), base = 60 + yl.fs * .68;
  const ti = line(shortTitle(song.t), L, 132, W, B, 13), ar = line(shortArtist(song.a), L, 132 - ti.h - 5, W, B, 13);
  return `<svg class="art" viewBox="0 0 100 140" aria-hidden="true"><path d="M0 0h100v140H0z" fill="${A}"/>${mo ? `<svg x="0" y="0" width="100" height="54" viewBox="0 0 100 54">${mo(px, pr, mix(A, B, .34))}</svg>` : ''}${svgText(yl, L, base, B)}${ar.svg}${ti.svg}</svg>`;
}
/** the running year on the strip that stays visible in a crowded row */
export function stripSVG(song) {
  const [A, B] = pair(song.y), l = oneLine(String(song.y), 128, 41, 60, 150), n = oneLine(shortArtist(song.a), 128, 12.5, 56, 110);
  return `<svg class="vy" viewBox="0 0 35 140" aria-hidden="true" style="overflow:visible"><path d="M0 0h100v140H0z" fill="${B}"/><g transform="translate(47 134) rotate(-90)">${svgText(n, 0, 0, mix(A, PAPER, .3))}</g><g transform="translate(31.2 134) rotate(-90)">${svgText(l, 0, 0, A)}</g><path d="M0 0v140" stroke="${DARK}" stroke-width="1.4"/></svg>`;
}
/** jagged horizontal tear across w; n teeth, amp high. Returns points left to right. */
export function tear(seed, w, n, amp, slope = 0) { const r = rng(seed), p = []; for (let i = 0; i <= n; i++) { const x = i === 0 ? 0 : i === n ? w : w * (i + (r() - .5) * .55) / n; p.push([+x.toFixed(1), +(-slope + 2 * slope * x / w + (i % 2 ? 1 : -1) * amp * (.55 + r() * .45)).toFixed(1)]); } return p; }
export const pts = p => p.map(q => q.join(' ')).join('L');
export const sticker = '<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="47" class="own"/><circle cx="50" cy="50" r="39" fill="#160E12"/><circle cx="50" cy="50" r="31" fill="none" stroke="#F2E8D8" stroke-opacity=".7" stroke-width="1.8"/><circle cx="50" cy="50" r="24" fill="none" stroke="#F2E8D8" stroke-opacity=".28" stroke-width="1.2"/><path d="M50 12v8M50 80v8M12 50h8M80 50h8" stroke="#F2E8D8" stroke-opacity=".85" stroke-width="2" stroke-linecap="square"/><circle cx="50" cy="50" r="16" class="own" opacity=".28"/><circle cx="50" cy="50" r="11" class="own"/><circle cx="50" cy="50" r="4" fill="#F2E8D8"/></svg>';
