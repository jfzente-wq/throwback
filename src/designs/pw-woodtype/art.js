// Printed matter: gig-poster card faces in wood type on uncoated card. Type only, one or two inks, no shapes.
import { setType, oneLine, adv, svgText, LH } from './type.js';
// four inks (decades take them in turn) and two split-fountain fields
export const INKS = ['#C8372A', '#1F3F95', '#1E6A4E', '#1D1A17'], BLACK = '#1D1A17', PAPER = '#F4EFE1';
export const INK = [INKS[0], INKS[1]];
export const FIELD = [['#D4392B', '#DD5A2E'], ['#2B4DB6', '#2868AE']];
export function setPalette(p) { INKS[0] = INK[0] = p.swiss[0]; INKS[1] = INK[1] = p.swiss[1]; FIELD[0] = [...p.wood[0]]; FIELD[1] = [...p.wood[1]]; }
export const rng = s => { let x = 2166136261; for (const c of String(s)) x = Math.imul(x ^ c.charCodeAt(0), 16777619); return () => { x = Math.imul(x ^ (x >>> 15), 2246822519) + 0x6D2B79F5 | 0; return ((x ^ (x >>> 13)) >>> 0) / 4294967296; }; };
export const inkOf = y => INKS[Math.floor(y / 10) % 4];

const uniq = s => [...new Set(s.split(' & ').map(x => x.trim()))].slice(0, 2).join(' & ');
export const shortArtist = uniq;
export const shortTitle = t => { const k = t.replace(/\s*[([].*$/, '').replace(/\s+-\s+.*$/, '').trim(); return k.length > 1 ? k : t; };

/** artist: filled to the measure with the width axis, two lines only for long names, cut with an ellipsis if still too small */
function artist(text, x, y, W, fill, max, minfs) {
  let ws = text.toUpperCase().split(/\s+/), one = oneLine(ws.join(' '), W, max, 50, 150);
  if (one.fs >= minfs) return { svg: svgText(one, x, y + one.fs * .68, fill), h: one.fs * .68 };
  let ls = setType(ws.join(' '), W, 2 * max * LH, { lines: 2, lo: 50, hi: 150, max });
  while (ws.length > 1 && ls[0].fs < minfs) { ws = ws.slice(0, -1); ls = setType(ws.join(' ') + '…', W, 2 * max * LH, { lines: 2, lo: 50, hi: 150, max }); }
  let yy = y, s = ''; for (const l of ls) { s += svgText(l, x, yy + l.fs * .68, fill); yy += l.fs * LH; }
  return { svg: s, h: yy - y - ls[ls.length - 1].fs * (LH - .68) };
}
/** title: small, one fixed width (100), baseline on `base` */
function title(text, x, base, W, fill, max, minfs) {
  let t = text.toUpperCase(), fs = 0;
  for (;;) { const em = adv(t)[1]; fs = Math.min(max, W / em); if (fs >= minfs || t.length < 5) break; t = t.slice(0, -2).trimEnd() + '…'; }
  return svgText({ s: t, fs, wd: 100 }, x, base, fill);
}

/** 100 x 140 units: year in two storeys across the full measure, artist fitted below, title small */
export function faceSVG(song) {
  const r = rng(song.t + song.a), A = inkOf(song.y), B = r() < .5 ? A : (A === BLACK ? INKS[0] : BLACK), y = String(song.y), L = 6, W = 88;
  const l1 = oneLine(y.slice(0, 2), W, 58, 80, 125), l2 = oneLine(y.slice(2), W, 58, 80, 125);
  const top = 7, c1 = l1.fs * .68, c2 = l2.fs * .68, y2 = top + c1 + 3.5, end = y2 + c2, rule = end + 6.5;
  const ar = artist(shortArtist(song.a), L, rule + 5.5, W, B, 24, 9.5);
  return `<svg class="art" viewBox="0 0 100 140" aria-hidden="true"><path d="M0 0h100v140H0z" fill="${PAPER}"/>${svgText(l1, L, top + c1, A)}${svgText(l2, L, y2 + c2, A)}<path d="M${L} ${rule.toFixed(1)}h${W}" stroke="${A}" stroke-width=".7"/>${ar.svg}${title(shortTitle(song.t), L, 134, W, B, 9.5, 6.4)}<path d="M.3 .3h99.4v139.4H.3z" fill="none" stroke="#1D1A17" stroke-opacity=".22" stroke-width=".6"/></svg>`;
}
let SC = 1; export const setScale = u => { SC = u; };
/** the running year on the strip that stays visible in a crowded row */
export function stripSVG(song) {
  const min = 13 / (1.2 * SC); let nm = song.a.trim().toUpperCase(), n = oneLine(nm, 128, 12, 100, 100);
  while (n.fs < min && nm.length > 3) { nm = nm.replace(/…$/, '').slice(0, -1).trimEnd() + '…'; n = oneLine(nm, 128, 12, 100, 100); }
  const A = inkOf(song.y), l = oneLine(String(song.y), 128, 41, 60, 150);
  return `<svg class="vy" viewBox="0 0 35 140" aria-hidden="true" style="overflow:visible"><path d="M0 0h100v140H0z" fill="${PAPER}"/><g transform="translate(47 134) rotate(-90)">${svgText(n, 0, 0, BLACK)}</g><g transform="translate(31.2 134) rotate(-90)">${svgText(l, 0, 0, A)}</g><path d="M.3 0v140M0 .3h100M0 139.7h100" stroke="#1D1A17" stroke-opacity=".22" stroke-width=".6"/></svg>`;
}
/** jagged horizontal tear across w; n teeth, amp high. Returns points left to right. */
export function tear(seed, w, n, amp, slope = 0) { const r = rng(seed), p = []; for (let i = 0; i <= n; i++) { const x = i === 0 ? 0 : i === n ? w : w * (i + (r() - .5) * .55) / n; p.push([+x.toFixed(1), +(-slope + 2 * slope * x / w + (i % 2 ? 1 : -1) * amp * (.55 + r() * .45)).toFixed(1)]); } return p; }
/** a few faint, uneven patches for the big reveal year only: a static tile, rasterised once */
export function inkTile(id, fill) {
  const r = rng('ink'); let d = '';
  for (let i = 0; i < 9; i++) d += `<ellipse cx="${(r() * 400).toFixed(0)}" cy="${(r() * 400).toFixed(0)}" rx="${(50 + r() * 90).toFixed(0)}" ry="${(30 + r() * 60).toFixed(0)}" fill="#7A2A10" opacity="${(.012 + r() * .016).toFixed(3)}"/>`;
  for (let i = 0; i < 40; i++) d += `<circle cx="${(r() * 400).toFixed(0)}" cy="${(r() * 400).toFixed(0)}" r="${(.8 + r() * 1.6).toFixed(1)}" fill="#7A2A10" opacity=".16"/>`;
  return `<pattern id="${id}" width="400" height="400" patternUnits="userSpaceOnUse"><rect width="400" height="400" fill="${fill}"/>${d}</pattern>`;
}
/** octagonal chamfered woodblock printer's slug token in team ink with cream border, notched inner rule, and center star ornament */
export const tokenSVG = `<svg viewBox="0 0 100 100" aria-hidden="true">
  <polygon points="22,2 78,2 98,22 98,78 78,98 22,98 2,78 2,22" fill="#F6F0E1"/>
  <polygon points="25,7 75,7 93,25 93,75 75,93 25,93 7,75 7,25" class="own"/>
  <path d="M24 15H76V24H85V76H76V85H24V76H15V24H24Z" fill="none" stroke="#F6F0E1" stroke-width="2.4"/>
  <path d="M50 26L58 42L74 50L58 58L50 74L42 58L26 50L42 42Z" fill="#F6F0E1"/>
  <polygon points="50,43 57,50 50,57 43,50" class="own"/>
</svg>`;
