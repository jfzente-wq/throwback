// Poster typesetting: every line is justified by the WIDTH axis of the font (Anybody, 50..150), never by spacing or distortion.
// Widths are measured once per character at three axis positions and cached, so fitting text needs no layout reads.
import { esc } from '../../core/engine.js';
const W3 = [50, 100, 150], tab = new Map(); let box = null;
function learn(chars, wt) {
  if (!box) { box = document.createElement('div'); box.style.cssText = 'position:absolute;left:0;top:0;visibility:hidden;white-space:pre;font-kerning:none;font-size:100px;pointer-events:none;contain:strict;width:1px;height:1px;overflow:hidden'; document.body.append(box); }
  box.innerHTML = chars.map(c => W3.map(w => `<span style="position:absolute;font-family:Anybody,Impact,'Arial Narrow',sans-serif;font-weight:${wt};font-stretch:${w}%">${esc(c.repeat(4))}</span>`).join('')).join('');
  const r = [...box.children].map(e => e.getBoundingClientRect().width / 400);
  chars.forEach((c, i) => tab.set(wt + c, [r[i * 3], r[i * 3 + 1], r[i * 3 + 2]])); box.innerHTML = '';
}
export const forget = () => tab.clear();
/** widths in em at 50, 100 and 150 */
export function adv(text, wt = 900) {
  const cs = [...text], miss = [...new Set(cs)].filter(c => !tab.has(wt + c)); if (miss.length) learn(miss, wt);
  return cs.reduce((a, c) => { const w = tab.get(wt + c); a[0] += w[0]; a[1] += w[1]; a[2] += w[2]; return a; }, [0, 0, 0]);
}
/** the width-axis value that makes `text` exactly `em` wide, clamped */
export function axis(a, em, lo = 50, hi = 150) {
  const v = em <= a[1] ? 50 + 50 * (em - a[0]) / Math.max(.001, a[1] - a[0]) : 100 + 50 * (em - a[1]) / Math.max(.001, a[2] - a[1]);
  return Math.min(hi, Math.max(lo, v));
}
const at = (a, v) => v <= 100 ? a[0] + (a[1] - a[0]) * (v - 50) / 50 : a[1] + (a[2] - a[1]) * (v - 100) / 50;
const splits = (ws, n) => { if (n === 1) return [[ws.join(' ')]]; const r = []; for (let i = 1; i <= ws.length - n + 1; i++) for (const t of splits(ws.slice(i), n - 1)) r.push([ws.slice(0, i).join(' '), ...t]); return r; };
export const LH = .8;
/** Fill a W x H box: picks the line breaks, then each line's size and width. -> [{s, fs, wd}] */
export function setType(text, W, H, { lines = 3, lo = 50, hi = 130, wt = 900, max = 1e9, even = false } = {}) {
  let ws = text.toUpperCase().trim().split(/\s+/).filter(Boolean); if (!ws.length) return [];
  if (ws.length > 9) ws = [...ws.slice(0, 8), ws.slice(8).join(' ')];
  let best = null;
  for (let n = 1; n <= Math.min(lines, ws.length); n++) for (const part of splits(ws, n)) {
    const A = part.map(s => adv(s, wt)), lows = A.map(a => at(a, lo)); let fs0 = Math.min(max, H / (n * LH)); if (even) fs0 = Math.min(fs0, ...lows.map(l => W / l));
    const ls = part.map((s, i) => { const fs = Math.min(fs0, W / lows[i]), wd = axis(A[i], W / fs, lo, hi); return { s, fs, wd, w: at(A[i], wd) * fs }; });
    const sizes = ls.map(l => l.fs), mn = Math.min(...sizes), mx = Math.max(...sizes), score = ls.reduce((a, l) => a + l.w * l.fs, 0) * (mn / mx < .6 ? .6 : 1) * (.5 + .5 * mn / fs0);
    if (!best || score > best.score) best = { score, ls };
  }
  return best.ls;
}
/** one line that fills W, at most `max` px high */
export function oneLine(text, W, max, lo = 50, hi = 150, wt = 900) { const a = adv(text, wt), fs = Math.min(max, W / at(a, lo)); return { s: text, fs, wd: axis(a, W / fs, lo, hi) }; }
export const htmlLines = ls => ls.map(l => `<span class="ln" style="font-size:${l.fs.toFixed(1)}px;font-stretch:${l.wd.toFixed(1)}%">${esc(l.s)}</span>`).join('');
export const svgText = (l, x, y, fill, extra = '') => `<text x="${x}" y="${y.toFixed(2)}" fill="${fill}" font-size="${l.fs.toFixed(2)}" style="font-stretch:${l.wd.toFixed(1)}%;${extra}">${esc(l.s)}</text>`;