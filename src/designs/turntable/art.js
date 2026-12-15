// Generated record sleeves: ten pattern families in mid-century print style, seeded from artist + title, inked per decade.
import { esc } from '../../core/engine.js';

const PAL = { // [background, ink A, ink B]
  1950: [['#e9b62f', '#16181a', '#f3efe4'], ['#d5dbd6', '#c8362b', '#1c2a33'], ['#2d5a5a', '#f0c9a0', '#e7622b']],
  1960: [['#efeee8', '#e2572b', '#14566b'], ['#1f7a8c', '#f2c230', '#f4f1e8'], ['#e2572b', '#f8dccb', '#2a1a1f']],
  1970: [['#5b2f1d', '#f08a1d', '#f4d58a'], ['#f0a21d', '#7a2b14', '#f9eed6'], ['#3f5b2c', '#e9c34a', '#f1ebd6']],
  1980: [['#ef3f7b', '#1a1a3a', '#8ff0f2'], ['#1a1a3a', '#ff5d8f', '#3ad0e0'], ['#f7e23b', '#ef3f7b', '#1a1a3a']],
  1990: [['#5b2a86', '#b7e021', '#f3f0fa'], ['#17a673', '#f6f04d', '#14213d'], ['#2b2b2e', '#ff6a13', '#d9dadd']],
  2000: [['#b4d0e8', '#1d3f8f', '#ffffff'], ['#1d3f8f', '#8fd3ff', '#ff5a36'], ['#dfe3e8', '#e0245e', '#2b2d42']],
  2010: [['#ff7f6a', '#1f2a54', '#ffe6da'], ['#1f2a54', '#ffb199', '#45c4b0'], ['#f1ebe8', '#ff5a4f', '#2a6f77']],
  2020: [['#0f3d3e', '#9ef0c0', '#f7f7f2'], ['#9ef0c0', '#10231f', '#ff6b4a'], ['#c9b8ff', '#2a1458', '#fff36b']],
};
const hash = s => { let x = 2166136261; for (const c of s) { x ^= c.codePointAt(0); x = Math.imul(x, 16777619); } return x >>> 0; };
const rng = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const lum = h => { const c = [1, 3, 5].map(i => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; };
const on = h => lum(h) > .26 ? '#14161a' : '#ffffff';
const f = n => n.toFixed(1);

const FAM = [
  // piano bars
  (r, A, B) => { let o = '', x = -2; while (x < 128) { const w = 5 + r() * 9, hh = 18 + r() * 70; o += `<rect x="${f(x)}" y="0" width="${f(w)}" height="${f(hh)}" fill="${r() < .3 ? B : A}"/>`; x += w + 2.5; } return o; },
  // quarter-circle tiles
  (r, A, B) => { let o = ''; const n = 31.5; for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { const q = Math.floor(r() * 4) * 90, c = r() < .55 ? A : B, x = i * n, y = j * n, k = r(); o += `<g transform="translate(${x + n / 2} ${y + n / 2}) rotate(${q})">${k < .7 ? `<path d="M${-n / 2} ${-n / 2}h${n}a${n} ${n} 0 0 1 ${-n} ${n}z" fill="${c}"/>` : k < .88 ? `<circle r="${n / 2 - 1}" fill="${c}"/>` : ''}</g>`; } return o; },
  // overlapping discs
  (r, A, B) => { const x = 34 + r() * 50, y = 22 + r() * 24; return `<circle cx="${f(x)}" cy="${f(y)}" r="${f(30 + r() * 10)}" fill="${A}"/><circle cx="${f(x + 30)}" cy="${f(y + 14)}" r="${f(20 + r() * 12)}" fill="${B}" opacity=".92"/><circle cx="${f(x - 26)}" cy="${f(y + 20)}" r="11" fill="none" stroke="${B}" stroke-width="3.5"/><circle cx="${f(x)}" cy="${f(y)}" r="5" fill="${B}"/>`; },
  // sails
  (r, A, B) => { let o = ''; for (let j = 0; j < 3; j++) for (let i = 0; i < 5; i++) { const x = i * 26 - 2, y = j * 31, l = r() < .5; o += `<path d="${l ? `M${x} ${y + 30}V${y}L${x + 25} ${y + 30}z` : `M${x} ${y}H${x + 25}V${y + 30}z`}" fill="${r() < .62 ? A : B}"/>`; } return o; },
  // sunburst
  (r, A, B) => { const x = 20 + r() * 90, y = 8 + r() * 34, n = 11 + Math.floor(r() * 7); let o = ''; for (let i = 0; i < n; i++) { const a = i / n * 6.283, w = .5 * 6.283 / n; o += `<path d="M${f(x)} ${f(y)}L${f(x + 170 * Math.cos(a))} ${f(y + 170 * Math.sin(a))}L${f(x + 170 * Math.cos(a + w))} ${f(y + 170 * Math.sin(a + w))}z" fill="${A}"/>`; } return o + `<circle cx="${f(x)}" cy="${f(y)}" r="17" fill="${B}"/>`; },
  // sliding stripes with a displaced disc
  (r, A, B) => { const x = 30 + r() * 64, s = 8 + r() * 10; let o = `<rect x="0" y="0" width="126" height="92" fill="${A}" opacity=".0"/>`; for (let i = 0; i < 10; i++) { const dx = (i % 2 ? 1 : -1) * s, y = i * 8, hh = Math.sqrt(Math.max(0, 40 * 40 - (y + 4 - 40) ** 2)); if (hh > 2) o += `<rect x="${f(x - hh + dx)}" y="${y}" width="${f(hh * 2)}" height="6.6" fill="${i % 3 === 1 ? B : A}"/>`; } return o; },
  // halftone
  (r, A, B) => { let o = ''; const cx = r() * 126, cy = r() * 60; for (let j = 0; j < 9; j++) for (let i = 0; i < 13; i++) { const x = i * 10.5 + (j % 2 ? 5 : 0), y = j * 10.4 + 3, d = Math.hypot(x - cx, y - cy), q = Math.max(0, 5.9 - d * .062); if (q > .5) o += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(q)}" fill="${d < 26 ? B : A}"/>`; } return o; },
  // leaves
  (r, A, B) => { let o = ''; const t = r() < .5 ? 24 : -24; for (let j = 0; j < 3; j++) for (let i = 0; i < 6; i++) { const c = r() < .66 ? A : B; o += `<g transform="translate(${i * 23 + (j % 2 ? 12 : 0)} ${j * 33 + 13}) rotate(${j % 2 ? t : -t})"><path d="M0-16C11-6 11 6 0 16C-11 6-11-6 0-16z" fill="${c}"/><path d="M0-13V15" stroke="var(--bg)" stroke-width="1.6"/></g>`; } return o; },
  // boomerangs and stars
  (r, A, B) => { let o = ''; for (let i = 0; i < 3; i++) o += `<path transform="translate(${f(18 + i * 42 + r() * 10)} ${f(14 + r() * 34)}) rotate(${f(r() * 360)}) scale(${f(.95 + r() * .5)})" d="M-24 14C-18-16 18-16 24 14C26 22 16 22 12 14C6 3-6 3-12 14C-16 22-26 22-24 14z" fill="${i === 1 ? B : A}"/>`; for (let i = 0; i < 4; i++) { const x = f(8 + r() * 112), y = f(8 + r() * 46), c = r() < .5 ? A : B; o += `<g transform="translate(${x} ${y}) rotate(${f(r() * 90)})" stroke="${c}" stroke-width="1.7"><path d="M-8 0H8M0-8V8M-5.5-5.5L5.5 5.5M5.5-5.5L-5.5 5.5"/></g>`; } return o; },
  // cropped letter
  (r, A, B, s) => `<rect x="${r() < .5 ? 0 : 63}" width="63" height="92" fill="${B}"/><text x="${f(62 + r() * 12)}" y="78" font-size="118" text-anchor="middle" fill="${A}" class="big">${esc((s.a.replace(/^The /i, '').match(/[\p{L}\d]/u) || ['O'])[0].toUpperCase())}</text>`,
  // arches
  (r, A, B) => { let o = ''; const n = 2 + Math.floor(r() * 2), w = 126 / n; for (let i = 0; i < n; i++) { const up = r() < .6, c = r() < .5; for (let k = 4; k > 0; k--) o += `<circle cx="${f(w * (i + .5))}" cy="${up ? 62 : 4}" r="${f(w / 2 * k / 4)}" fill="${k % 2 ? (c ? B : 'var(--bg)') : A}"/>`; } return o; },
];

export function look(s) {
  const h = hash(s.a + '|' + s.t), r = rng(h), dec = Math.min(2020, Math.max(1950, Math.floor(s.y / 10) * 10)), [bg, A, B] = PAL[dec][Math.floor(r() * 3)];
  const strip = [['#f4f3ef', '#15171a'], ['#15171a', '#ffffff'], [A, on(A)]][Math.floor(r() * 2.6)];
  return { h, r, bg, A, B, ink: on(bg), strip };
}
export function sleeve(s) {
  const k = look(s), fam = FAM[Math.floor(k.r() * FAM.length)], top = k.r() < .4, long = s.t.length > 18 || s.a.length > 20;
  return `<div class="cv${top ? ' top' : ''}" style="--bg:${k.bg};--a:${k.A};--b:${k.B};--ink:${k.ink};--sb:${k.strip[0]};--si:${k.strip[1]}">
    <div class="art"><svg viewBox="0 0 126 92" preserveAspectRatio="xMidYMin slice" aria-hidden="true"><rect width="126" height="92" fill="${k.bg}"/>${fam(k.r, k.A, k.B, s)}</svg><b class="yr">${s.y}</b><i class="stk">Year?</i></div>
    <div class="cap${long ? ' long' : ''}"><b>${esc(s.a)}</b><span>${esc(s.t)}</span></div>
    <div class="sp"><b>${String(s.y).slice(0, 2)}</b><b>${String(s.y).slice(2)}</b></div></div>`;
}
