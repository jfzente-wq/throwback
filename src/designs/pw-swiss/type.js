// One sans typeface in two weights (500, 800). Text is measured once per string with a canvas and cached, so fitting needs no layout reads.
const FAM = '"Inter Tight","Helvetica Neue",Helvetica,Arial,sans-serif';
let ctx = null; const cache = new Map();
export const forget = () => cache.clear();
/** width of `text` in em */
export function em(text, wt = 800) {
  const k = wt + text; let v = cache.get(k);
  if (v == null) { ctx ??= document.createElement('canvas').getContext('2d'); ctx.font = `${wt} 100px ${FAM}`; v = ctx.measureText(text).width / 100; cache.set(k, v); }
  return v;
}
/** largest font size <= max at which `text` is at most W wide (ls = letter-spacing in em) */
export const fit = (text, W, max, wt = 800, ls = -.03) => Math.min(max, W / Math.max(.01, em(text, wt) + ls * [...text].length));
/** shorten with an ellipsis until it fits */
export function clip(text, W, fs, wt = 500) {
  if (em(text, wt) * fs <= W) return text;
  let t = text; while (t.length > 1 && em(t.trimEnd() + '…', wt) * fs > W) t = t.slice(0, -1);
  return t.trimEnd() + '…';
}
/** greedy line breaks, at most `max` lines, the last one clipped */
export function wrap(text, W, fs, wt = 500, max = 2) {
  const ws = text.split(/\s+/).filter(Boolean), out = []; let cur = '';
  for (const w of ws) { const t = cur ? cur + ' ' + w : w; if (!cur || em(t, wt) * fs <= W) cur = t; else { out.push(cur); cur = w; } }
  if (cur) out.push(cur);
  if (out.length > max) { const rest = out.splice(max - 1).join(' '); out.push(rest); }
  return out.map(l => clip(l, W, fs, wt));
}
