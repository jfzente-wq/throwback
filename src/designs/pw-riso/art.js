// Two-ink risograph: paper + red-orange + blue. Where the inks overprint the colour is the dark MIX (multiply, only inside static SVGs).
import { setType, oneLine, svgText, LH } from './type.js';
export const INK = ['#F2402B', '#1E4FDB'], PAPER = '#FAF6EC';
export let MIX = '#32104A';
export function setPalette(p) { INK[0] = p.ink[0]; INK[1] = p.ink[1]; MIX = p.mix; }
export const rng = s => { let x = 2166136261; for (const c of String(s)) x = Math.imul(x ^ c.charCodeAt(0), 16777619); return () => { x = Math.imul(x ^ (x >>> 15), 2246822519) + 0x6D2B79F5 | 0; return ((x ^ (x >>> 13)) >>> 0) / 4294967296; }; };
const n1 = v => +v.toFixed(1), MUL = 'mix-blend-mode:multiply', M = `style="${MUL}"`;
/** share of the red ink on a poster: the decade sets the balance between the two inks (1950s red, 2020s blue) */
export const share = y => .85 - Math.min(7, Math.max(0, Math.floor((y - 1950) / 10))) * .1;
/** staggered dot screen; size(x, y) -> radius factor 0..1 */
function screen(x0, y0, x1, y1, g, size) { let d = '', row = 0; for (let y = y0; y <= y1; y += g * .5, row++) for (let x = x0 + (row % 2 ? g / 2 : 0); x <= x1; x += g) { const r = size(x, y) * g * .5; if (r > g * .08) d += `M${n1(x - r)} ${n1(y)}a${n1(r)} ${n1(r)} 0 1 0 ${n1(2 * r)} 0a${n1(r)} ${n1(r)} 0 1 0 ${n1(-2 * r)} 0`; } return d; }

export const shortArtist = a => [...new Set(a.split(' & ').map(x => x.trim()))].slice(0, 2).join(' & ');
export const shortTitle = t => { const k = t.replace(/\s*[([].*$/, '').replace(/\s+-\s+.*$/, '').trim(); return k.length > 1 ? k : t; };
function block(text, x, y, W, H, fill, o = {}) {
  const set = ws => setType(ws.join(' ') + (ws.cut ? '…' : ''), W, H, { lines: 3, lo: 56, hi: 118, even: true, max: 22, ...o });
  let ws = text.split(/\s+/), ls = set(ws);
  while (ws.length > 1 && ls[0].fs < (o.min || 12.2)) { ws = ws.slice(0, -1); ws.cut = 1; ls = set(ws); }
  if (ws.length === 1) { let w = ws[0]; while (w.length > 4 && ls[0].fs < (o.min || 12.2) * .95) { w = w.slice(0, -1); ls = setType(w + '…', W, H, { lines: 1, lo: 56, hi: 118, max: 22, ...o }); } }
  let yy = y, s = ''; for (const l of ls) { s += svgText(l, x, yy + l.fs * .68, fill); yy += l.fs * LH; }
  return { svg: s, h: yy - y - ls[ls.length - 1].fs * (LH - .68) };
}
const low = (text, x, bottom, W, H, fill, o) => { const b = block(text, x, 0, W, H, fill, o); return { svg: `<g transform="translate(0 ${(bottom - b.h).toFixed(2)})">${b.svg}</g>`, h: b.h }; };
/** a year printed in both inks, the blue one 1.5 units off: that is the misregistration, and it is only ever used on years */
const yearInks = (l, x, y, rot) => `<g style="isolation:isolate"${rot || ''}>${svgText(l, x, y, INK[0])}${svgText(l, x + 1.5, y - 1.1, INK[1], MUL)}</g>`;

/** 100 x 140 units: big flat ink shapes on top, the year in both inks, act and title in the dark mix on paper. Eight compositions, decade sets the red/blue balance, the song varies size and place. */
export function faceSVG(song) {
  const rd = rng(song.t + song.a), T = Math.floor(rd() * 8), fl = rd() < .5, y = String(song.y), [R, B] = INK, ja = rd(), jb = rd(), sr = Math.min(.9, Math.max(.12, share(song.y) + (ja - .5) * .3)); let c = '';
  const P = sr >= .5 ? R : B, S = sr >= .5 ? B : R, rect = (x, yy, w, h, f, m) => `<rect x="${n1(x)}" y="${n1(yy)}" width="${n1(w)}" height="${n1(h)}" fill="${f}"${m ? ' ' + M : ''}/>`, circ = (x, yy, r, f, m) => `<circle cx="${n1(x)}" cy="${n1(yy)}" r="${n1(r)}" fill="${f}"${m ? ' ' + M : ''}/>`;
  if (T === 0) { const xs = 4 + 92 * sr; c = rect(4, 2, xs + 4 - 4, 66, R) + rect(xs - 6 + 1.4, 1.2, 110 - xs, 66, B, 1) + circ(xs, 22 + 26 * jb, 13 + 12 * ja, PAPER); }
  else if (T === 1) { const r = 20 + 22 * Math.min(sr, 1 - sr) + 8 * ja, cx = 40 + 40 * jb; c = rect(4, 4, 92, 62, P) + circ(cx, 35, r, S, 1) + `<path d="${screen(cx - r, 4, cx + r, 66, 6.5, (px, py) => Math.hypot(px - cx, py - 35) < r - 3 ? .5 * Math.max(0, (cx + r - px) / (2 * r)) : 0)}" fill="${PAPER}"/>`; }
  else if (T === 2) { const yb = 4 + 62 * sr, g = 5 + 8 * ja; c = rect(4, 4, 92, yb - 4 + g, R) + rect(4 + 1.4, yb - g - .8, 94, 70 - yb + g, B, 1); }
  else if (T === 3) c = circ(4, 4, 40 + 44 * sr, R) + circ(97.4, 65.2, 40 + 44 * (1 - sr), B, 1);
  else if (T === 4) { const x1 = 30 + 40 * sr + 20 * (jb - .5), x2 = 100 - x1; c = `<path d="M0 0H${n1(x1 + 12)}L${n1(x2 + 12)} 70H0z" fill="${R}"/><path d="M${n1(x1 - 12 + 1.4)} 0H100V70H${n1(x2 - 12 + 1.4)}z" fill="${B}" ${M}/>`; }
  else if (T === 5) { const rr = 22 + 6 * ja; c = rect(4, 4, 92, 62, P) + `<circle cx="${n1(36 + 30 * jb)}" cy="35" r="${n1(rr)}" fill="none" stroke="${S}" stroke-width="${n1(18 + 8 * ja)}" ${M}/>`; }
  else if (T === 6) { const w = 40 + 30 * (1 - sr); c = rect(4, 4, 92, 62, P) + rect(100 - w, 12 + 14 * ja, w, 70, S, 1) + circ(34, 30 + 10 * jb, 20 + 6 * ja, PAPER); }
  else { c = rect(4, 4, 92, 62, S) + circ(30 + 40 * jb, 78, 44 + 10 * ja, P, 1) + circ(30 + 40 * jb, 78, 22, PAPER); }
  const yl = oneLine(y, 88, 50, 50, 150), ti = low(shortTitle(song.t), 6, 135, 88, 20, MIX, { lines: 2, max: 12.5 }), ar = low(shortArtist(song.a), 6, 135 - ti.h - 3, 88, 12.5, MIX, { lines: 1, max: 12.5 });
  return `<svg class="art" viewBox="0 0 100 140" aria-hidden="true"><path d="M0 0h100v140H0z" fill="${PAPER}"/><g style="isolation:isolate"><g${fl ? ' transform="translate(100 0) scale(-1 1)"' : ''}>${c}</g></g><path d="M0 0H100V140H0zM4 4V66H96V4z" fill="${PAPER}" fill-rule="evenodd"/>${yearInks(yl, 6, 69.5 + yl.fs * .68)}${ar.svg}${ti.svg}</svg>`;
}
const fitOne = (s, W, fs) => { let t = s, l = oneLine(t, W, fs, 85, 100); while (l.fs < fs - .01 && t.length > 3) { t = t.slice(0, -1).trimEnd(); l = oneLine(t + '…', W, fs, 85, 100); } return l; };
/** the strip that stays visible in a crowded row (44 x 140): year standing upright in its own column, the act beside it, a flat block of the two inks at the foot */
export function stripSVG(song) {
  const sr = share(song.y), d = String(song.y).split(''), a = fitOne(shortArtist(song.a).toUpperCase(), 92, 11.5), bw = 36 * sr;
  const digits = d.map((ch, i) => svgText({ s: ch, fs: 31, wd: 100 }, 4, 8 + i * 23.5 + 22, MIX)).join('');
  return `<svg class="vy" viewBox="0 0 44 140" aria-hidden="true" style="overflow:visible"><path d="M0 0h100v140H0z" fill="${PAPER}"/><path d="M0 0h1.4v140H0z" fill="${MIX}"/>${digits}<g transform="translate(40.5 102) rotate(-90)">${svgText(a, 0, 0, MIX)}</g><rect x="4" y="108" width="${n1(bw)}" height="28" fill="${INK[0]}"/><rect x="${n1(4 + bw)}" y="108" width="${n1(36 - bw)}" height="28" fill="${INK[1]}"/></svg>`;
}/** jagged tear across w; n teeth, amp high. Returns points left to right. */
export function tear(seed, w, n, amp, slope = 0) { const r = rng(seed), p = []; for (let i = 0; i <= n; i++) { const x = i === 0 ? 0 : i === n ? w : w * (i + (r() - .5) * .55) / n; p.push([+x.toFixed(1), +(-slope + 2 * slope * x / w + (i % 2 ? 1 : -1) * amp * (.55 + r() * .45)).toFixed(1)]); } return p; }
export const sticker = `<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="47" fill="${PAPER}"/><circle cx="53.5" cy="53" r="35" class="mix" opacity=".88"/><circle cx="48" cy="48" r="35" class="own"/><circle cx="48" cy="48" r="21" fill="none" stroke="${PAPER}" stroke-width="4.5"/><path d="M48 18v12M48 66v12M18 48h12M66 48h12" stroke="${PAPER}" stroke-width="4.5"/><circle cx="48" cy="48" r="6.5" fill="${PAPER}"/></svg>`;
