// The two crowds. One canvas; torso and head of every character are pre-rendered sprites, faces and arms are drawn live
// so they can act. Everything is in "own view" units: the top team is the same world turned by 180 degrees.
// Light always comes from the stage, which is "up" for both teams: tops are light, undersides are dark.
export const INK = '#1B1A3B';
export const TEAM = [{ m: '#FF3F5E', d: '#C21C47', l: '#FFA3AE' }, { m: '#2478F4', d: '#134DB4', l: '#93C5FF' }];
const YEL = '#FFC929', WHITE = '#FFFBF2', TAU = Math.PI * 2, { sin, cos, abs, min, max, PI } = Math;
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
export const mix = (a, b, k) => { const p = rgb(a), q = rgb(b); return '#' + p.map((v, i) => Math.round(v + (q[i] - v) * k).toString(16).padStart(2, '0')).join(''); };
const shade = c => mix(c, '#4A1440', .24), lite = c => mix(c, '#FFF3D0', .28);

const SKIN = ['#FFD7B5', '#F3B58A', '#DC9564', '#B06E44', '#80492D', '#FFC4A6'];
const HAIR = { k: '#2A1D33', b: '#6B3A22', g: '#EE7A2B', y: '#FFD25C', w: '#E6E9F2', t: '#12B5A6' };
// head: t half width, h up, b down, j jaw (1 = square, .4 = pointed)
const HEAD = { round: { t: 29, h: 29, b: 28, j: .74 }, tall: { t: 25, h: 33, b: 34, j: .72 }, wide: { t: 33, h: 26, b: 25, j: .95 }, egg: { t: 27, h: 31, b: 31, j: 1.1 }, vee: { t: 30, h: 29, b: 33, j: .42 }, box: { t: 27, h: 31, b: 29, j: 1.22 }, small: { t: 26, h: 25, b: 23, j: .9 } };

// h head, s skin, hair [style, colour], hat [type, colour], gl glasses, fh facial hair, w wear, b shoulder half width, st acting style 0..5, n nose, p prop, k size
const CAST = [[
  { h: 'round', s: 4, hair: ['afro', 'k'], gl: 'round', w: 'stripes', b: 35, st: 0, n: 'round' },
  { h: 'tall', s: 0, hair: ['quiff', 'g'], fh: 'beard', w: 'tee', b: 37, st: 1, n: 'long' },
  { h: 'small', s: 2, hair: ['bob', 'k'], hat: ['strawberry'], w: 'plain', b: 30, st: 2, n: 'dot', k: .94 },
  { h: 'box', s: 1, hair: ['bald'], fh: 'tash', w: 'tank', b: 43, st: 3, n: 'round', fc: 'b' },
  { h: 'vee', s: 3, hair: ['long', 'k'], hat: ['flowers'], w: 'dots', b: 31, st: 4, n: 'dot' },
  { h: 'egg', s: 5, hair: ['tuft', 'w'], gl: 'clear', fh: 'tash', w: 'shirt', b: 35, st: 5, n: 'round', fc: 'w' },
  { h: 'round', s: 2, hair: ['puffs', 'b'], w: 'overall', b: 32, st: 0, n: 'dot', p: 'flag' },
  { h: 'wide', s: 0, hair: ['fringe', 'y'], hat: ['bucket', 'm'], w: 'tee', b: 39, st: 2, n: 'long' },
  { h: 'tall', s: 4, hair: ['locs', 'k'], w: 'stripes', b: 35, st: 3, n: 'long' },
  { h: 'small', s: 5, hair: ['bun', 'g'], w: 'plain', b: 30, st: 1, n: 'dot' },
  { h: 'vee', s: 1, hair: ['curly', 'b'], hat: ['band', 'w'], w: 'tank', b: 34, st: 5, n: 'long' },
  { h: 'box', s: 3, hair: ['mohawk', 'k'], gl: 'star', w: 'tee', b: 38, st: 4, n: 'round' },
  { h: 'egg', s: 1, hair: ['bald'], hat: ['cowboy', 'w'], fh: 'stubble', w: 'shirt', b: 37, st: 3, n: 'long' },
  { h: 'round', s: 0, hair: ['pigtails', 'b'], w: 'stripes', b: 31, st: 0, n: 'dot' },
], [
  { h: 'wide', s: 1, hair: ['bald'], hat: ['shark'], w: 'plain', b: 37, st: 1, n: 'dot' },
  { h: 'tall', s: 4, hair: ['puffs', 'k'], gl: 'round', w: 'dots', b: 32, st: 0, n: 'long' },
  { h: 'box', s: 0, hair: ['fringe', 'b'], fh: 'stubble', hat: ['cap', 'm'], w: 'tee', b: 41, st: 3, n: 'round', fc: 'b' },
  { h: 'round', s: 3, hair: ['bob', 'k'], w: 'stripes', b: 32, st: 4, n: 'dot' },
  { h: 'egg', s: 2, hair: ['curly', 'k'], fh: 'beard', w: 'shirt', b: 40, st: 2, n: 'round', fc: 'k' },
  { h: 'vee', s: 5, hair: ['long', 'y'], gl: 'star', w: 'tank', b: 32, st: 5, n: 'long' },
  { h: 'small', s: 4, hair: ['buzz', 'k'], w: 'overall', b: 31, st: 0, n: 'round', p: 'flag', k: .94 },
  { h: 'tall', s: 1, hair: ['long', 'b'], hat: ['beanie', 'm'], w: 'plain', b: 34, st: 1, n: 'long' },
  { h: 'round', s: 0, hair: ['mohawk', 't'], w: 'tank', b: 36, st: 3, n: 'round' },
  { h: 'egg', s: 2, hair: ['bun', 'k'], gl: 'clear', w: 'dots', b: 31, st: 2, n: 'dot' },
  { h: 'wide', s: 5, hair: ['tuft', 'w'], fh: 'santa', w: 'tee', b: 42, st: 5, n: 'round', fc: 'w' },
  { h: 'vee', s: 4, hair: ['locs', 'b'], hat: ['band', 'm'], w: 'stripes', b: 34, st: 4, n: 'long' },
  { h: 'round', s: 3, hair: ['afro', 'b'], w: 'overall', b: 33, st: 0, n: 'dot' },
  { h: 'box', s: 1, hair: ['quiff', 'k'], hat: null, gl: 'round', w: 'shirt', b: 38, st: 2, n: 'long' },
]];
// places in the play view: [x, row] (row 0 front, 1 back, 2 banner crew), index = cast index
const SEATS = [[322, 0], [438, 0], [554, 0], [668, 0], [782, 0], [896, 0], [1010, 0], [1124, 0], [380, 1], [839, 1], [725, 1], [1070, 1], [46, 2], [236, 2]];
const MENU = [[72, 0], [196, 0], [134, 1]]; // per side, cast indexes in MCAST
const MCAST = [[0, 2, 1], [0, 3, 4]];

// ---------- sprite painting ----------
const P = {
  head(c, H, dy = 0, g = 0) { const t = H.t + g, h = H.h + g, b = H.b + g; c.beginPath(); c.moveTo(0, dy - h); c.bezierCurveTo(t * .68, dy - h, t, dy - h * .6, t, dy); c.bezierCurveTo(t, dy + b * .55, t * H.j * .8, dy + b, 0, dy + b); c.bezierCurveTo(-t * H.j * .8, dy + b, -t, dy + b * .55, -t, dy); c.bezierCurveTo(-t, dy - h * .6, -t * .68, dy - h, 0, dy - h); c.closePath(); },
  dot(c, x, y, r, f, ry) { c.fillStyle = f; c.beginPath(); c.ellipse(x, y, r, ry ?? r, 0, 0, TAU); c.fill(); },
  poly(c, f, pts, r = 0) { c.fillStyle = f; c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(...p) : c.moveTo(...p))); c.closePath(); c.fill(); if (r) { c.strokeStyle = f; c.lineWidth = r; c.lineJoin = 'round'; c.stroke(); } },
  line(c, col, w, pts) { c.strokeStyle = col; c.lineWidth = w; c.lineCap = c.lineJoin = 'round'; c.beginPath(); pts.forEach((p, i) => (i ? (p.length > 2 ? c.quadraticCurveTo(...p) : c.lineTo(...p)) : c.moveTo(...p))); c.stroke(); },
};
/** fills the current path in base colour with a darker crescent on the underside */
function crescent(c, path, col, d = 6, dark = shade(col)) { path(0); c.fillStyle = dark; c.fill(); c.save(); path(0); c.clip(); path(-d); c.fillStyle = col; c.fill(); c.restore(); }

function torso(c, a, T) {
  const b = a.b, sk = SKIN[a.s], body = dy => { c.beginPath(); c.moveTo(-b, 46); c.lineTo(-b, -8 + dy); c.quadraticCurveTo(-b, -27 + dy, -14, -33 + dy); c.lineTo(14, -33 + dy); c.quadraticCurveTo(b, -27 + dy, b, -8 + dy); c.lineTo(b, 46); c.closePath(); };
  const base = { tee: T.m, plain: WHITE, stripes: WHITE, tank: T.m, dots: T.m, shirt: T.m, overall: WHITE }[a.w];
  if (a.w === 'tank') { crescent(c, body, sk, 4); c.save(); body(0); c.clip(); P.poly(c, T.m, [[-b + 14, -40], [-13, -40], [-13, -26], [0, -13], [13, -26], [13, -40], [b - 14, -40], [b - 9, -8], [b + 2, 8], [b + 2, 50], [-b - 2, 50], [-b - 2, 8], [-b + 9, -8]]); P.poly(c, WHITE, [[-b, 13], [b, 13], [b, 21], [-b, 21]]); c.restore(); }
  else {
    crescent(c, body, base, 4, base === WHITE ? '#DCDDEC' : T.d); c.save(); body(0); c.clip();
    if (a.w === 'stripes') for (let y = -24; y < 46; y += 16) { c.fillStyle = T.m; c.fillRect(-b, y, b * 2, 8); }
    if (a.w === 'dots') for (let y = -26, r = 0; y < 46; y += 11, r++) for (let x = -b + (r % 2 ? 4 : 11); x < b + 4; x += 14) P.dot(c, x, y, 2.9, WHITE);
    if (a.w === 'plain') { P.poly(c, T.m, [[-b, 6], [b, 6], [b, 20], [-b, 20]]); P.dot(c, 0, 13, 13, WHITE); P.dot(c, 0, 13, 8, T.m); }
    if (a.w === 'tee') { P.poly(c, YEL, Array.from({ length: 10 }, (_, i) => { const r = i % 2 ? 5.5 : 13, n = i * PI / 5 - PI / 2; return [cos(n) * r, 4 + sin(n) * r]; }), 2); }
    if (a.w === 'overall') { for (const s of [-1, 1]) P.poly(c, T.m, [[s * 13, -40], [s * 22, -40], [s * 19, 0], [s * 11, 0]]); P.poly(c, T.m, [[-19, -10], [19, -10], [22, 12], [b, 18], [b, 50], [-b, 50], [-b, 18], [-22, 12]]); P.dot(c, -14, -5, 3, YEL); P.dot(c, 14, -5, 3, YEL); P.poly(c, T.d, [[-9, 4], [9, 4], [8, 18], [-8, 18]], 2); }
    if (a.w === 'shirt') { P.poly(c, WHITE, [[-10, -40], [10, -40], [7, 50], [-7, 50]]); for (const s of [-1, 1]) { P.poly(c, T.l, [[s * 5, -36], [s * 19, -38], [s * 20, -18], [s * 9, -13]], 2); for (const [x, y] of [[24, -8], [18, 12], [33, 8]]) if (x < b - 3) for (let i = 0; i < 5; i++) P.dot(c, s * x + cos(i * TAU / 5) * 3.4, y + sin(i * TAU / 5) * 3.4, 2.3, YEL); } }
    c.restore();
  }
  // neck with the shadow of the chin
  if (a.w !== 'tank') { c.save(); body(0); c.clip(); P.dot(c, 0, -34, 15, a.w === 'shirt' ? sk : base === WHITE ? T.m : T.d, 10); c.restore(); }
  P.poly(c, shade(sk), [[-9, -48], [9, -48], [10, -33], [0, -27], [-10, -33]], 2);
}

const HAIRBACK = {
  afro(c, H, k) { for (let i = 0; i < 12; i++) { const n = PI * .93 + i * PI * 1.14 / 11; P.dot(c, cos(n) * (H.t + 4), -9 + sin(n) * (H.h + 1), 15.5, shade(k)); } for (let i = 0; i < 12; i++) { const n = PI * .95 + i * PI * 1.1 / 11; P.dot(c, cos(n) * (H.t + 3), -12 + sin(n) * (H.h + 1), 14, k); } P.dot(c, 0, -16, H.t + 4, k); },
  long(c, H, k) { const f = (g, d) => { c.beginPath(); c.moveTo(0, -H.h - 6); c.bezierCurveTo(H.t + 12, -H.h - 6, H.t + 10 - g, 0, H.t + 13 - g, 40 - d); c.quadraticCurveTo(0, 54 - d, -H.t - 13 + g, 40 - d); c.bezierCurveTo(-H.t - 10 + g, 0, -H.t - 12, -H.h - 6, 0, -H.h - 6); c.fill(); }; c.fillStyle = shade(k); f(0, 0); c.fillStyle = k; f(1, 5); },
  bob(c, H, k) { const f = d => { c.beginPath(); c.roundRect(-H.t - 8, -H.h - 6, H.t * 2 + 16, H.h + 28 - d, [34, 34, 13, 13]); c.fill(); }; c.fillStyle = shade(k); f(0); c.fillStyle = k; f(5); },
  locs(c, H, k) { for (let i = -4; i <= 4; i++) { const x = i * (H.t + 5) / 4; P.line(c, i % 2 ? shade(k) : k, 9.5, [[x * .7, -H.h + 6], [x * 1.2, -8, x * 1.18, 30 - abs(i) * 1.5 + (i % 2 ? 5 : 0)]]); } },
  puffs(c, H, k) { for (const s of [-1, 1]) { P.dot(c, s * (H.t - 1), -H.h + 1, 17, shade(k)); P.dot(c, s * (H.t - 1), -H.h - 2, 15.5, k); P.dot(c, s * (H.t - 6), -H.h - 8, 5, lite(k)); } },
  pigtails(c, H, k) { for (const s of [-1, 1]) { P.dot(c, s * (H.t + 10), 9, 10.5, shade(k), 17); P.dot(c, s * (H.t + 10), 6, 9.5, k, 15); P.dot(c, s * (H.t + 4), -7, 5.5, YEL); } },
  bun(c, H, k) { P.dot(c, 0, -H.h - 9, 14, shade(k)); P.dot(c, 0, -H.h - 12, 12.5, k); P.dot(c, -3, -H.h - 16, 4.5, lite(k)); },
  mohawk(c, H, k) { for (let i = 0; i < 5; i++) { const x = -18 + i * 9; P.poly(c, i % 2 ? shade(k) : k, [[x - 7, -H.h + 8], [x * 1.25, -H.h - 22 + abs(i - 2) * 5], [x + 7, -H.h + 8]], 5); } },
};
function hairCap(c, H, k, line) { c.save(); P.head(c, H, 0, 3.5); c.clip(); const f = d => { c.beginPath(); c.moveTo(-60, -70); c.lineTo(60, -70); line(c, H, d); c.closePath(); c.fill(); }; c.fillStyle = mix(SKIN[2], k, .0); c.fillStyle = shade(k); f(0); c.fillStyle = k; f(4); c.restore(); }
const LINE = {
  part: (c, H, d) => { c.lineTo(60, 2 - d); c.lineTo(H.t - 2, 1 - d); c.quadraticCurveTo(H.t - 6, -14 - d, -6, -H.h + 8 - d); c.quadraticCurveTo(-H.t + 6, -13 - d, -H.t + 2, 1 - d); c.lineTo(-60, 2 - d); },
  fringe: (c, H, d) => { c.lineTo(60, 1 - d); c.lineTo(H.t - 2, 0 - d); for (let i = 0; i < 4; i++) { const w = (H.t * 2 - 4) / 4, x = H.t - 2 - i * w; c.quadraticCurveTo(x - w * .2, -10 - d, x - w, -13 - d + (i === 3 ? 13 : 0)); } c.lineTo(-60, 1 - d); },
  high: (c, H, d) => { c.lineTo(60, -5 - d); c.lineTo(H.t - 1, -5 - d); c.quadraticCurveTo(H.t - 6, -H.h + 11 - d, 0, -H.h + 11 - d); c.quadraticCurveTo(-H.t + 6, -H.h + 11 - d, -H.t + 1, -5 - d); c.lineTo(-60, -5 - d); },
};
const HAIRFRONT = {
  afro(c, H, k) { hairCap(c, H, k, LINE.high); for (let i = 0; i < 7; i++) P.dot(c, -H.t + 5 + i * (H.t * 2 - 10) / 6, -H.h + 11 - sin(i / 6 * PI) * 5, 7, k); P.dot(c, -10, -H.h - 12, 8, lite(k), 5); },
  long(c, H, k) { hairCap(c, H, k, LINE.part); }, bob(c, H, k) { hairCap(c, H, k, LINE.fringe); P.line(c, lite(k), 4, [[-14, -H.h + 2], [0, -H.h - 3, 14, -H.h + 2]]); },
  locs(c, H, k) { hairCap(c, H, k, LINE.high); for (const s of [-1, 1]) P.line(c, k, 8, [[s * 12, -H.h + 3], [s * (H.t + 4), -H.h + 8, s * (H.t + 2), 6]]); },
  puffs(c, H, k) { hairCap(c, H, k, LINE.high); }, pigtails(c, H, k) { hairCap(c, H, k, LINE.part); }, bun(c, H, k) { hairCap(c, H, k, LINE.part); },
  mohawk(c, H, k) { c.globalAlpha = .28; hairCap(c, H, k, LINE.high); c.globalAlpha = 1; for (let i = 0; i < 3; i++) P.poly(c, k, [[-9 + i * 9 - 6, -H.h + 11], [-9 + i * 9, -H.h - 8], [-9 + i * 9 + 6, -H.h + 11]], 4); },
  fringe(c, H, k) { hairCap(c, H, k, LINE.fringe); }, buzz(c, H, k) { hairCap(c, H, k, LINE.high); },
  quiff(c, H, k) { hairCap(c, H, k, LINE.high); const f = (d, g) => { c.beginPath(); c.moveTo(-H.t + 2, -H.h + 12 - d); c.bezierCurveTo(-H.t - 6, -H.h - 20 - d + g, 12, -H.h - 28 - d + g, H.t + 6, -H.h - 10 - d + g); c.bezierCurveTo(H.t + 4, -H.h + 8 - d, H.t - 6, -H.h + 13 - d, -H.t + 2, -H.h + 12 - d); c.fill(); }; c.fillStyle = shade(k); f(0, 2); c.fillStyle = k; f(3, 2); P.line(c, lite(k), 4, [[-10, -H.h - 8], [6, -H.h - 17, 20, -H.h - 9]]); },
  curly(c, H, k) { hairCap(c, H, k, LINE.high); for (let i = 0; i < 8; i++) { const n = PI + i * PI / 7; P.dot(c, cos(n) * (H.t - 1), -10 + sin(n) * (H.h - 6), 10.5, i % 2 ? shade(k) : k); } for (let i = 0; i < 5; i++) P.dot(c, -16 + i * 8, -H.h - 3 - sin(i / 4 * PI) * 4, 9, i % 2 ? k : lite(k)); },
  tuft(c, H, k) { for (const s of [-1, 1]) for (let i = 0; i < 3; i++) P.dot(c, s * (H.t + 1 - i), 2 - i * 8, 8 - i, i % 2 ? k : shade(k)); },
  bald(c, H, k, sk) { P.dot(c, -9, -H.h + 10, 8, lite(sk), 4.5); },
};
const HAT = {
  bucket(c, H, T, col) { const k = col, y = -H.h + 14, w = H.t; const f = d => { c.beginPath(); c.moveTo(-w + 3, y + 1); c.lineTo(-w + 9, y - 25 + d); c.quadraticCurveTo(0, y - 35 + d, w - 9, y - 25 + d); c.lineTo(w - 3, y + 1); c.closePath(); c.fill(); }; c.fillStyle = k; f(0); P.line(c, WHITE, 5, [[-w + 5, y - 7], [0, y - 13, w - 5, y - 7]]); c.fillStyle = shade(k); c.beginPath(); c.moveTo(-w + 2, y - 2); c.quadraticCurveTo(0, y - 9, w - 2, y - 2); c.lineTo(w + 11, y + 11); c.quadraticCurveTo(0, y + 1, -w - 11, y + 11); c.closePath(); c.fill(); c.fillStyle = k; c.beginPath(); c.moveTo(-w + 2, y - 3); c.quadraticCurveTo(0, y - 10, w - 2, y - 3); c.lineTo(w + 10, y + 7); c.quadraticCurveTo(0, y - 3, -w - 10, y + 7); c.closePath(); c.fill(); },
  cap(c, H, T, k) { const y = -H.h + 13, w = H.t + 1; c.fillStyle = k; c.beginPath(); c.moveTo(-w, y); c.bezierCurveTo(-w, y - 34, w, y - 34, w, y); c.closePath(); c.fill(); P.poly(c, WHITE, [[-11, y - 3], [-9, y - 21], [9, y - 21], [11, y - 3]], 3); P.dot(c, 0, y - 26, 3.5, shade(k)); c.fillStyle = shade(k); c.beginPath(); c.moveTo(-w - 2, y - 1); c.quadraticCurveTo(0, y - 12, w + 2, y - 1); c.quadraticCurveTo(w + 4, y + 11, 0, y + 7); c.quadraticCurveTo(-w - 4, y + 11, -w - 2, y - 1); c.fill(); c.fillStyle = mix(k, '#1B1A3B', .12); c.beginPath(); c.moveTo(-w - 1, y - 2); c.quadraticCurveTo(0, y - 13, w + 1, y - 2); c.quadraticCurveTo(w + 2, y + 6, 0, y + 3); c.quadraticCurveTo(-w - 2, y + 6, -w - 1, y - 2); c.fill(); },
  beanie(c, H, T, k) { const y = -H.h + 13, w = H.t + 2; P.dot(c, 0, y - 32, 9, WHITE); c.fillStyle = k; c.beginPath(); c.moveTo(-w, y); c.bezierCurveTo(-w, y - 38, w, y - 38, w, y); c.closePath(); c.fill(); for (let i = -1; i <= 1; i++) P.line(c, T.l, 4, [[i * 13, y - 4], [i * 13, y - 16, i * 8, y - 24]]); c.fillStyle = shade(k); c.beginPath(); c.roundRect(-w - 2, y - 7, w * 2 + 4, 14, 7); c.fill(); c.fillStyle = WHITE; c.beginPath(); c.roundRect(-w - 2, y - 9, w * 2 + 4, 13, 6.5); c.fill(); },
  cowboy(c, H, T, k) { const y = -H.h + 11, w = H.t; c.fillStyle = k; c.beginPath(); c.moveTo(-w + 6, y); c.bezierCurveTo(-w + 6, y - 34, -8, y - 34, 0, y - 24); c.bezierCurveTo(8, y - 34, w - 6, y - 34, w - 6, y); c.fill(); P.line(c, T.m, 6, [[-w + 8, y - 5], [0, y - 9, w - 8, y - 5]]); const br = d => { c.beginPath(); c.moveTo(-w - 19, y - 12 + d); c.quadraticCurveTo(-w, y + 5 + d, 0, y - 3 + d); c.quadraticCurveTo(w, y + 5 + d, w + 19, y - 12 + d); c.quadraticCurveTo(w, y + 14 + d, 0, y + 7 + d); c.quadraticCurveTo(-w, y + 14 + d, -w - 19, y - 12 + d); c.fill(); }; c.fillStyle = '#BFC2DA'; br(4); c.fillStyle = k; br(0); },
  flowers(c, H, T) { const w = H.t; for (let i = 0; i < 6; i++) P.dot(c, -w + 6 + i * (w * 2 - 12) / 5, -H.h + 13 - sin(i / 5 * PI) * 10, 7, i % 2 ? '#2F8F5B' : '#49B36F', 5); for (let i = 0; i < 5; i++) { const n = i / 4, x = -w + 2 + n * (w * 2 - 4), y = -H.h + 11 - sin(n * PI) * 12, col = [WHITE, YEL, T.m, YEL, WHITE][i], r = i === 2 ? 1.25 : 1; for (let q = 0; q < 5; q++) P.dot(c, x + cos(q * TAU / 5 - 1.5) * 5.6 * r, y + sin(q * TAU / 5 - 1.5) * 5.6 * r, 4.7 * r, col); P.dot(c, x, y, 3.5 * r, i === 1 || i === 3 ? '#E4572E' : YEL); } },
  band(c, H, T, k) { c.save(); P.head(c, H, 0, 3.5); c.clip(); P.line(c, shade(k), 9, [[-40, -H.h + 19], [0, -H.h + 10, 40, -H.h + 19]]); P.line(c, k, 8, [[-40, -H.h + 17], [0, -H.h + 8, 40, -H.h + 17]]); c.restore(); },
  strawberry(c, H, T) { const y = -H.h + 15, w = H.t + 5, f = d => { c.beginPath(); c.moveTo(-w, y + 2); c.bezierCurveTo(-w - 6, y - 30 - d, -15, y - 44 - d, 0, y - 44 - d); c.bezierCurveTo(15, y - 44 - d, w + 6, y - 30 - d, w, y + 2); c.quadraticCurveTo(0, y - 8, -w, y + 2); c.fill(); }; c.fillStyle = T.d; f(-2); c.save(); c.beginPath(); c.rect(-60, -100, 120, 100 + y - 3); c.clip(); c.fillStyle = T.m; f(0); c.restore(); for (const [x, q] of [[-20, -10], [-7, -19], [8, -13], [21, -9], [-17, -26], [17, -25], [1, -31]]) P.dot(c, x, y + q, 1.9, '#FFE38A', 3); for (let i = 0; i < 5; i++) { const n = PI * (1.02 + i * .24) - PI * .0; P.poly(c, '#2F8F5B', [[-5, y - 42], [cos(n) * 18, y - 41 - sin(n) * 9], [5, y - 42]], 5); } P.line(c, '#49B36F', 5, [[0, y - 43], [2, y - 50, 7, y - 53]]); },
  shark(c, H, T) { const k = '#6E93B8', y = -H.h + 17, w = H.t + 7; P.poly(c, shade(k), [[-4, y - 34], [9, y - 59], [17, y - 30]], 6); P.poly(c, k, [[-6, y - 34], [6, y - 59], [12, y - 30]], 6); c.fillStyle = k; c.beginPath(); c.moveTo(-w, y + 24); c.bezierCurveTo(-w - 4, y - 48, w + 4, y - 48, w, y + 24); c.lineTo(w - 8, y + 24); c.bezierCurveTo(w - 6, y - 14, -w + 6, y - 14, -w + 8, y + 24); c.closePath(); c.fill(); c.fillStyle = WHITE; for (let i = 0; i < 6; i++) { const n = (i + .5) / 6, x = -w + 10 + n * (w * 2 - 20), yy = y - 1 - sin(n * PI) * 8; c.beginPath(); c.moveTo(x - 5, yy - 4); c.lineTo(x + 5, yy - 4); c.lineTo(x, yy + 6); c.fill(); } for (const s of [-1, 1]) { P.dot(c, s * 20, y - 19, 5.5, WHITE); P.dot(c, s * 20, y - 18, 3, INK); } },
};
function headBack(c, a) {
  const H = HEAD[a.h], sk = SKIN[a.s], k = HAIR[a.hair[1]] || HAIR.k; HAIRBACK[a.hair[0]]?.(c, H, k);
  if (!['long', 'bob'].includes(a.hair[0]) && a.hat?.[0] !== 'shark') for (const s of [-1, 1]) { P.dot(c, s * (H.t + 2), 3, 7, shade(sk), 8); P.dot(c, s * (H.t + 1.5), 2, 6, sk, 7); }
  crescent(c, d => P.head(c, H, d), sk, 5);
  if (a.fh === 'beard' || a.fh === 'santa') { const q = HAIR[a.fc || a.hair[1]]; c.save(); P.head(c, H, a.fh === 'santa' ? 8 : 3, 4); c.clip(); const f = d => { c.beginPath(); c.moveTo(-60, 2); c.lineTo(-H.t + 5, 2); c.quadraticCurveTo(-H.t + 8, 11 - d, -12, 8); c.quadraticCurveTo(0, 5, 12, 8); c.quadraticCurveTo(H.t - 8, 11 - d, H.t - 5, 2); c.lineTo(60, 2); c.lineTo(60, 70 - d); c.lineTo(-60, 70 - d); c.fill(); }; c.fillStyle = q; f(0); c.restore(); }
  if (a.fh === 'stubble') { c.save(); P.head(c, H); c.clip(); c.globalAlpha = .2; P.dot(c, 0, H.b, H.t + 3, INK, 21); c.restore(); }
}
function headFront(c, a, T) { const H = HEAD[a.h], k = HAIR[a.hair[1]] || HAIR.k, hat = a.hat; if (hat?.[0] !== 'shark') HAIRFRONT[a.hair[0]]?.(c, H, k, SKIN[a.s]); if (hat) HAT[hat[0]](c, H, T, { m: T.m, w: WHITE, y: YEL }[hat[1]]); }

// ---------- live face ----------
function star(c, x, y, r, f) { P.poly(c, f, Array.from({ length: 10 }, (_, i) => { const q = i % 2 ? r * .52 : r, n = i * PI / 5 - PI / 2; return [x + cos(n) * q, y + sin(n) * q]; }), 2); }
function face(c, a, f, blink) {
  const H = HEAD[a.h], sk = SKIN[a.s], ds = mix(sk, '#A8283F', .38), dark = a.s === 4, ink = INK, ox = f.gx * 6.5, oy = f.gy * 5.5 + (H.h > 30 ? 0 : 1), eo = H.t * .41;
  c.lineCap = c.lineJoin = 'round';
  P.dot(c, ox - eo - 6, oy + 9, 5.5, mix(sk, '#FF4F5E', dark ? .3 : .34), 4); P.dot(c, ox + eo + 6, oy + 9, 5.5, mix(sk, '#FF4F5E', dark ? .3 : .34), 4);
  const shades = a.gl === 'round' || a.gl === 'star', up = shades && f.eyes === 'wide';
  if (!shades || up) for (const s of [-1, 1]) {
    const x = ox + s * eo, y = oy - 3 - (up ? 3 : 0), e = f.eyes;
    if (blink && (e === 'dot' || e === 'wide')) P.line(c, ink, 3.4, [[x - 5, y], [x, y + 2, x + 5, y]]);
    else if (e === 'dot') { P.dot(c, x, y, 4.3, ink, 5.6); P.dot(c, x + 1.3, y - 2, 1.4, WHITE); }
    else if (e === 'wide') { P.dot(c, x, y, 8.6, WHITE, 9.6); P.dot(c, x + f.gx * 3, y + f.gy * 3.6, 3.7, ink, 4); }
    else if (e === 'half') { P.dot(c, x, y + 1, 5, ink, 3.2); P.line(c, ink, 3.2, [[x - 7, y - 1.5], [x + 7, y - 1.5]]); }
    else if (e === 'happy') P.line(c, ink, 3.9, [[x - 6.5, y + 2.5], [x, y - 8, x + 6.5, y + 2.5]]);
    else if (e === 'shut') P.line(c, ink, 3.6, [[x - 6.5, y - 1], [x, y + 6, x + 6.5, y - 1]]);
    else if (e === 'tight') P.line(c, ink, 3.8, [[x - s * -6, y - 5.5], [x - s * 4, y], [x + s * 6, y + 5]]);
  }
  for (const s of [-1, 1]) { const x = ox + s * eo, y = oy - 15 - f.brow * 5 - (shades ? 3 : 0); if (!a.hat || f.brow > -.3) P.line(c, ['w', 'y', 'g'].includes(a.fc || a.hair[1]) ? mix(HAIR[a.fc || a.hair[1]], '#5B2A1A', .45) : ink, 3.8, [[x - s * 6, y - f.tilt * -4 * -1], [x, y - 2.2, x + s * 7, y + f.tilt * -4]]); }
  // nose
  const nx = ox * 1.45, ny = oy * 1.35 + 5; if (a.n === 'round') { P.dot(c, nx, ny + 1, 5.8, ds, 5); P.dot(c, nx, ny - .8, 5, mix(sk, '#FF7C6B', .3), 4); } else if (a.n === 'long') P.line(c, ds, 3.6, [[nx + 1, ny - 8], [nx + 7, ny + 2, nx - 1, ny + 3]]); else P.line(c, ds, 3.4, [[nx - 3, ny], [nx, ny + 3, nx + 3, ny]]);
  if (a.gl) { const gy = oy - 2 + (up ? 12 : 0), g = a.gl === 'clear'; P.line(c, g ? ink : INK, 2.8, [[ox - eo, gy - 1], [ox + eo, gy - 1]]);
    for (const s of [-1, 1]) { const x = ox + s * eo; if (g) { c.strokeStyle = ink; c.lineWidth = 2.6; c.beginPath(); c.arc(x, gy, 10, 0, TAU); c.stroke(); } else if (a.gl === 'star') { star(c, x, gy, 14, INK); star(c, x, gy, 10, YEL); } else { P.dot(c, x, gy, 11.5, INK); P.poly(c, '#5A6A9C', [[x - 5, gy - 5], [x - 1, gy - 7], [x - 5, gy + 2]], 2); } } }
  mouth(c, ox * 1.15, oy * 1.1 + 16, f.mouth, f.open, ink, a);
  if (a.fh === 'tash' || a.fh === 'santa') { const q = HAIR[a.fc || a.hair[1]], x = ox * 1.2, y = oy * 1.2 + 11.5; for (const s of [-1, 1]) { c.fillStyle = s < 0 ? q : shade(q); c.beginPath(); c.moveTo(x, y - 3); c.quadraticCurveTo(x + s * 10, y - 6, x + s * 18, y + 3); c.quadraticCurveTo(x + s * 9, y + 6, x, y + 2); c.fill(); } }
}
function mouth(c, x, y, m, open, ink, a) {
  const D = (w, h) => { c.fillStyle = ink; c.beginPath(); c.moveTo(x - w, y - 3); c.quadraticCurveTo(x, y - 1, x + w, y - 3); c.bezierCurveTo(x + w, y + h, x - w, y + h, x - w, y - 3); c.fill(); c.lineWidth = 2.5; c.strokeStyle = ink; c.stroke(); c.save(); c.clip(); P.dot(c, x, y + h * .78, w * .72, '#FF6B74', h * .36); c.fillStyle = WHITE; c.fillRect(x - w, y - 5, w * 2, 5.6); c.restore(); };
  if (m === 'smile') P.line(c, ink, 3.8, [[x - 9, y - 1], [x, y + 8, x + 9, y - 1]]);
  else if (m === 'grin') D(11, 12);
  else if (m === 'yell') D(12.5, 19 + open * 3);
  else if (m === 'sing') { P.dot(c, x, y + 2, 5.5 + open * 2.5, ink, 3 + open * 7); if (open > .4) P.dot(c, x, y + 4 + open * 3, 3.6, '#FF6B74', 2.4); }
  else if (m === 'o') { P.dot(c, x, y + 2, 5, ink, 6.4); P.dot(c, x, y + 5, 2.8, '#FF6B74', 2); }
  else if (m === 'puff') { P.dot(c, x - 15, y - 2, 7.5, mix(SKIN[a.s], '#FF4F5E', .42)); P.dot(c, x + 15, y - 2, 7.5, mix(SKIN[a.s], '#FF4F5E', .42)); P.line(c, ink, 3.6, [[x - 3.5, y + 1], [x, y - 1.5, x + 3.5, y + 1]]); }
  else if (m === 'frown') P.line(c, ink, 3.8, [[x - 8.5, y + 5], [x, y - 5, x + 8.5, y + 5]]);
  else if (m === 'wobble') P.line(c, ink, 3.6, [[x - 10, y + 2], [x - 6, y - 4, x - 3, y + 1], [x, y + 6, x + 3, y + 1], [x + 6, y - 4, x + 10, y + 2]]);
  else if (m === 'teeth') { c.fillStyle = ink; c.beginPath(); c.roundRect(x - 12, y - 4, 24, 11.5, 5); c.fill(); c.fillStyle = WHITE; c.beginPath(); c.roundRect(x - 9.8, y - 2, 19.6, 7.5, 3); c.fill(); P.line(c, ink, 1.5, [[x - 4, y - 2], [x - 4, y + 5]]); P.line(c, ink, 1.5, [[x + 3, y - 2], [x + 3, y + 5]]); }
  else if (m === 'smirk') P.line(c, ink, 3.8, [[x - 6, y + 3], [x + 5, y + 5, x + 10, y - 3]]);
  else if (m === 'wail') { c.fillStyle = ink; c.beginPath(); c.moveTo(x - 11, y + 9); c.bezierCurveTo(x - 11, y - 9, x + 11, y - 9, x + 11, y + 9); c.quadraticCurveTo(x, y + 5, x - 11, y + 9); c.fill(); P.dot(c, x, y + 4, 6, '#FF6B74', 2.8); }
  else P.line(c, ink, 3.6, [[x - 6, y + 1], [x + 6, y + 1]]);
}
function arm(c, a, T, s, hx, hy, point) {
  const sk = SKIN[a.s], sx = s * (a.b - 8), sy = -19, mx = (sx + hx) / 2, my = (sy + hy) / 2, L = Math.hypot(hx - sx, hy - sy), out = max(6, 34 - L * .3), ex = mx + s * out, ey = my + (hy < sy ? 8 : 12);
  P.line(c, shade(sk), 14.5, [[sx, sy], [ex, ey + 1.5, hx, hy]]); P.line(c, sk, 11.5, [[sx, sy - .5], [ex, ey, hx, hy]]);
  if (a.w !== 'tank') { const t = .42, q1x = sx + (ex - sx) * t, q1y = sy + (ey - sy) * t, rx = ex + (hx - ex) * t, ry = ey + (hy - ey) * t; P.line(c, ['plain', 'stripes', 'overall'].includes(a.w) ? T.m : T.d, 18, [[sx, sy], [q1x, q1y, q1x + (rx - q1x) * t, q1y + (ry - q1y) * t]]); }
  const n = Math.atan2(hy - ey, hx - ex); if (point) P.line(c, sk, 6.5, [[hx, hy], [hx + cos(n) * 18, hy + sin(n) * 18]]);
  P.dot(c, hx, hy + 1.5, 9.6, shade(sk)); P.dot(c, hx, hy, 9.2, sk); P.line(c, sk, 5.5, [[hx - s * 4, hy], [hx - s * 10 + cos(n) * 3, hy + sin(n) * 5]]);
}

// ---------- acting ----------
const rest = (a, o) => { o.dy = 0; o.rot = 0; o.hr = 0; o.hy = 0; o.sq = 0; o.lx = -a.b - 1; o.ly = 22; o.rx = a.b + 1; o.ry = 22; o.fl = o.fr = 0; o.eyes = 'dot'; o.mouth = 'smile'; o.brow = 0; o.tilt = 0; o.gx = 0; o.gy = 0; o.pt = 0; o.tear = 0; o.hold = 1; };
/** mode, character, seconds in this mode, S = {look:[x,y]|null, beat, n, level, t} */
function act(mode, ch, t, S, o) {
  const a = ch.a, st = a.st, s = ch.seed, T = S.t + s * 9; rest(a, o);
  const look = (x, y, k = 1) => { o.gx = max(-1, min(1, (x - ch.x) / 190)) * k; o.gy = max(-1, min(1, (y - ch.y + 70) / 170)) * k; };
  const clap = y => { const q = abs(sin(T * 9)) * 13; o.lx = -3 - q; o.rx = 3 + q; o.ly = o.ry = y; o.fl = o.fr = 1; };
  const ups = (w, sp) => { o.lx = -a.b - 4 + sin(T * sp) * w; o.rx = a.b + 4 + sin(T * sp + 1) * w; o.ly = -102 + cos(T * sp) * 5; o.ry = -104 + cos(T * sp + 1) * 5; };
  if (mode === 'sit') {
    o.dy = 21 + sin(T * 1.3) * 1.2; o.eyes = 'half'; o.mouth = st === 2 ? 'flat' : 'smile'; o.brow = -.1; if (S.look) look(S.look[0], S.look[1], .8); else o.gy = -.5;
    if (st === 3) { o.eyes = 'shut'; o.mouth = 'o'; o.hr = .2 + sin(T) * .04; o.hy = 4 + sin(T) * 2; o.gx = o.gy = 0; }
    if (st === 1) { o.rx = 13; o.ry = -35; o.fr = 1; o.hr = .12; }
  } else if (mode === 'watch') {
    o.dy = 15 - S.beat * 3; o.eyes = 'half'; o.mouth = st % 2 ? 'flat' : 'smile'; o.hr = (S.n % 2 ? 1 : -1) * .05; if (S.look) look(S.look[0], S.look[1]); else o.gy = -.6;
    if (st === 1) { o.rx = 13; o.ry = -35; o.fr = 1; o.hr = .12; }
  } else if (mode === 'stand') {
    o.dy = -abs(sin(T * 2.6)) * 3; o.mouth = st % 2 ? 'grin' : 'smile'; o.brow = .35; o.gy = -.5 + sin(T * .9) * .2; o.gx = sin(T * .7) * .5; if (S.look) look(S.look[0], S.look[1]);
    if (t < 2.4 || (T % 7) < 1.6) { if (st % 3 === 0) { o.rx = a.b + 6 + sin(T * 8) * 12; o.ry = -94; } if (st === 1) ups(6, 5); if (st === 2) clap(-34); }
  } else if (mode === 'groove') {
    const side = S.n % 2 ? 1 : -1, b = S.beat; o.dy = -b * (6 + s * 6); o.sq = -b * .03; o.rot = side * .045; o.hr = side * .07; o.brow = .25; o.mouth = ['grin', 'smile', 'sing', 'smile', 'sing', 'smile'][st]; o.open = S.level;
    if (S.look) look(S.look[0], S.look[1]); else { o.gx = side * .25; o.gy = -.2; }
    if (st === 0) { o.lx = -a.b + side * 13; o.rx = a.b + side * 13; o.ly = o.ry = -92; } else if (st === 1) { const q = (1 - b) * 15; o.lx = -3 - q; o.rx = 3 + q; o.ly = o.ry = -36; o.fl = o.fr = 1; }
    else if (st === 2) { o.rx = a.b + 2; o.ry = -66 - b * 26; } else if (st === 3) { o.gy = -.5 + b * 1.3; o.hy = b * 6; o.eyes = 'shut'; } else if (st === 4) { o.eyes = 'happy'; o.lx = -a.b - 6; o.ly = -50 - (side > 0 ? 24 : 0); o.rx = a.b + 6; o.ry = -50 - (side < 0 ? 24 : 0); }
  } else if (mode === 'lean') {
    if (S.look) { look(S.look[0], S.look[1]); o.rot = max(-1, min(1, (S.look[0] - ch.x) / 330)) * .17; o.hr = o.rot * .7; } o.dy = -4 - S.beat * 4; o.brow = .7; o.eyes = st % 3 === 1 ? 'wide' : 'dot'; o.mouth = st % 2 ? 'o' : 'smile';
    if (st === 2 && S.look) { const d = S.look[0] > ch.x ? 1 : -1; if (d > 0) { o.rx = a.b + 24; o.ry = -22; } else { o.lx = -a.b - 24; o.ly = -22; } o.pt = 1; }
  } else if (mode === 'nervous') {
    o.dy = 5 + sin(T * 31) * .8; o.hr = sin(T * 2) * .05; o.eyes = 'wide'; o.brow = .6; o.tilt = 1; o.mouth = st % 2 ? 'teeth' : 'wobble'; if (S.look) look(S.look[0], S.look[1]);
    if (st === 0 || st === 4) { o.lx = -23; o.rx = 23; o.ly = o.ry = -41; o.fl = o.fr = 1; } if (st === 3) { o.lx = -a.b + 4; o.rx = a.b - 4; o.ly = o.ry = -80; o.fl = o.fr = 1; }
  } else if (mode === 'scheme') {
    o.dy = 3 + sin(T * 2) * 2; o.eyes = st % 2 ? 'half' : 'dot'; o.mouth = st === 3 ? 'teeth' : st % 2 ? 'smirk' : 'grin'; o.brow = -.2; o.tilt = -1; o.hr = sin(T * 1.5) * .07; if (S.look) look(S.look[0], S.look[1]); else o.gy = -.8;
    if (st === 0 || st === 5) { const q = sin(T * 10) * 4; o.lx = -5 + q; o.rx = 5 - q; o.ly = -30 + q; o.ry = -30 - q; o.fl = o.fr = 1; } if (st === 2) { o.rx = a.b + 5; o.ry = -92 + sin(T * 8) * 5; o.pt = 1; }
  } else if (mode === 'hush') {
    o.dy = -5; o.gy = -1; o.gx = max(-1, min(1, (590 - ch.x) / 420)); o.eyes = 'wide'; o.brow = 1; o.mouth = ['puff', 'o', 'puff', 'teeth', 'o', 'puff'][st]; o.hy = -3;
    if (st === 4) { o.lx = -a.b + 8; o.rx = a.b - 8; o.ly = o.ry = -56; o.fl = o.fr = 1; } if (st === 3) { o.lx = -23; o.rx = 23; o.ly = o.ry = -42; o.fl = o.fr = 1; }
  } else if (mode === 'cheer' || mode === 'wild') {
    const j = abs(sin(T * 5.6)), k = mode === 'wild' ? 1 : max(.35, 1 - t * .22); o.dy = -j * 30 * k; o.sq = (j < .25 ? -.07 : .04); o.rot = sin(T * 2.8) * .07; o.eyes = st % 3 === 1 ? 'tight' : 'happy'; o.mouth = st === 5 ? 'grin' : 'yell'; o.open = j; o.brow = .7; o.gy = -.3; ups(st === 2 ? 2 : 9, 9 + s * 3); if (st === 5) { o.lx = -a.b + 2; o.ly = -8; o.ry = -100 - j * 12; }
  } else if (mode === 'lament') {
    o.tilt = 1; o.brow = .2; o.gy = .5;
    if (st === 0 || st === 5) { o.rx = 5; o.ry = -62; o.fr = 1; o.eyes = 'shut'; o.mouth = 'wobble'; o.hr = sin(T * 3.4) * .13; o.hy = 5; o.dy = 7; }
    else if (st === 1 || st === 4) { o.lx = -17; o.rx = 17; o.ly = o.ry = -92; o.fl = o.fr = 1; o.eyes = 'wide'; o.mouth = 'wail'; o.brow = 1; o.gy = 0; o.hr = sin(T * 2) * .06; }
    else if (st === 2) { o.dy = 6; o.eyes = 'shut'; o.mouth = 'wail'; o.tear = 1; o.hr = sin(T * 12) * .03; o.gy = -.5; }
    else { o.dy = 19; o.hy = 9; o.hr = -.16; o.eyes = 'half'; o.mouth = 'frown'; }
  } else if (mode === 'laugh') {
    const q = abs(sin(T * 8)); o.dy = -q * 7; o.eyes = st % 2 ? 'happy' : 'tight'; o.mouth = 'yell'; o.open = q; o.hr = (st % 2 ? 1 : -1) * (.1 + q * .05); o.brow = .5;
    if (st % 2 === 0) { const d = ch.x > 590 ? -1 : 1; if (d > 0) { o.rx = a.b + 8; o.ry = -84 + q * 5; } else { o.lx = -a.b - 8; o.ly = -84 + q * 5; } o.pt = 1; if (d > 0) { o.lx = -6; o.ly = -6; o.fl = 1; } else { o.rx = 6; o.ry = -6; o.fr = 1; } } else if (st === 1) { o.lx = -12; o.rx = 12; o.ly = o.ry = -8; o.fl = o.fr = 1; }
  } else if (mode === 'polite') { o.dy = 6; o.mouth = st % 2 ? 'flat' : 'smile'; o.brow = st % 2 ? -.1 : .3; o.gy = -.5; clap(-34); if (st === 3) { o.eyes = 'half'; o.mouth = 'frown'; } }
  if (ch.row === 2 && mode !== 'lament') { const y = -34 + (mode === 'sit' ? 8 : 0), q = mode === 'groove' ? S.beat * 5 : mode === 'cheer' || mode === 'wild' ? 22 : 0; o.lx = -a.b - 2; o.rx = a.b + 2; o.ly = o.ry = y - q; o.fl = o.fr = 1; o.dy *= .5; }
  if (a.p && o.hold && ['stand', 'groove', 'cheer', 'wild', 'lean'].includes(mode)) { o.rx = a.b + 7; o.ry = -70 - (mode === 'groove' ? S.beat * 12 : 0) - (mode === 'cheer' || mode === 'wild' ? 24 : 0); o.fr = 0; }
}

const NUM = ['dy', 'rot', 'hr', 'hy', 'sq', 'lx', 'ly', 'rx', 'ry', 'brow', 'tilt', 'gx', 'gy'];
export class Crowd {
  constructor(canvas) {
    this.cv = canvas; this.c = canvas.getContext('2d'); this.view = 'menu'; this.beatN = 0; this.up = false; this.t = 0; this.dimT = [0, 0];
    this.ch = CAST.map((list, t) => list.map((a, i) => { const ch = { a: { ...a }, t, i, x: SEATS[i][0], row: SEATS[i][1], y: 0, seed: (i * 37 % 14) / 14, mode: 'sit', next: null, at: 0, from: 0, o: {}, cur: {}, blink: 1 + i * .4, away: 0 }; rest(ch.a, ch.o); rest(ch.a, ch.cur); return ch; }));
    this.teamMode = ['sit', 'sit']; this.look = [null, null]; this.parts = []; this.shells = []; this.S = {};
  }
  /** W,H px, u unit, base = own-view y of the crowd's waistline in px */
  resize(W, H, u, base) {
    const d = min(2, devicePixelRatio || 1); this.W = W; this.H = H; this.u = u; this.d = d; this.cv.width = Math.round(W * d); this.cv.height = Math.round(H * d); this.x0 = (W - 1180 * u) / 2;
    for (const l of this.ch) for (const ch of l) ch.y = base / u + (ch.row === 1 ? -26 : ch.row === 2 ? -22 : 0);
    const K = d * u * 1.45; if (abs(K - (this.K || 0)) > .05) { this.K = K; for (const l of this.ch) for (const ch of l) this.paint(ch); }
  }
  paint(ch) {
    const K = this.K, T = TEAM[ch.t], mk = (w, t, b, fn) => { const e = document.createElement('canvas'); e.width = w * 2 * K; e.height = (t + b) * K; const c = e.getContext('2d'); c.scale(K, K); c.translate(w, t); fn(c); return { e, x: -w, y: -t, w: w * 2, h: t + b }; };
    ch.torso = mk(50, 52, 48, c => torso(c, ch.a, T)); ch.back = mk(54, 66, 60, c => headBack(c, ch.a)); ch.front = mk(58, 92, 44, c => headFront(c, ch.a, T));
  }
  /** change a team's mood; it spreads from x (own view) like a wave */
  mood(t, mode, { x = 590, speed = .0011, rnd = .22, pick } = {}) { this.teamMode[t] = mode; for (const ch of this.ch[t]) { const m = pick?.(ch) || mode; if (ch.mode === m && !ch.next) continue; ch.next = m; ch.at = this.t + abs(ch.x - x) * speed + ((ch.seed * 7.3) % 1) * rnd; } }
  confetti(t, n = 70) { const c = [TEAM[t].m, YEL, WHITE, TEAM[t].l]; for (let i = 0; i < n; i++) { const a = -PI / 2 + (Math.random() - .5) * 1.3, v = 190 + Math.random() * 330; this.parts.push({ t, x: 280 + Math.random() * 880, y: this.ch[t][0].y - 60, vx: cos(a) * v, vy: sin(a) * v, r: Math.random() * 6, w: 4 + Math.random() * 7, c: c[i % 4], l: 1.5 + Math.random() * .7 }); } }
  shell(x, y, col) { const n = 26; for (let i = 0; i < n; i++) { const a = i / n * TAU, v = (i % 2 ? 330 : 200); this.shells.push({ x, y, vx: cos(a) * v, vy: sin(a) * v, c: i % 2 ? col : YEL, l: 1.25, m: 1.25 }); } }
  step(dt, beat, level, playing) {
    this.t += dt; if (beat > .75 && !this.up) { this.up = true; this.beatN++; } else if (beat < .4) this.up = false;
    const S = this.S; S.beat = playing ? beat : 0; S.n = this.beatN; S.level = level; S.t = this.t; const k = 1 - Math.exp(-dt * 15);
    for (const l of this.ch) for (const ch of l) {
      if (ch.next && this.t >= ch.at) { ch.mode = ch.next; ch.next = null; ch.from = this.t; }
      S.look = this.look[ch.t]; const o = ch.o, q = ch.cur; o.open = 0; act(ch.mode, ch, this.t - ch.from, S, o); if (ch.away) o.dy = 130;
      for (const f of NUM) q[f] += (o[f] - q[f]) * k; q.open = o.open; q.eyes = o.eyes; q.mouth = o.mouth; q.fl = o.fl; q.fr = o.fr; q.pt = o.pt; q.tear = o.tear;
      ch.blink -= dt; if (ch.blink < -.12) ch.blink = 1.6 + Math.random() * 4;
    }
  }
  char(c, ch, x, y, k) {
    const q = ch.cur, a = ch.a, T = TEAM[ch.t], z = k * (a.k || 1); if (q.dy > 110) return;
    c.save(); c.translate(x, y + q.dy * k); c.rotate(q.rot); c.scale(z * (1 - q.sq), z * (1 + q.sq));
    const im = p => c.drawImage(p.e, p.x, p.y, p.w, p.h), flag = () => { if (!a.p) return; const X = q.rx, Y = q.ry; P.line(c, '#8A5A3A', 4.5, [[X, Y + 14], [X, Y - 42]]); const w = sin(this.t * 6 + ch.seed * 9) * 4; c.fillStyle = T.m; c.beginPath(); c.moveTo(X, Y - 43); c.quadraticCurveTo(X + 16, Y - 49 + w, X + 33, Y - 42 - w); c.lineTo(X + 25, Y - 31 - w); c.lineTo(X + 33, Y - 19 - w); c.quadraticCurveTo(X + 16, Y - 26 + w, X, Y - 20); c.fill(); star(c, X + 11, Y - 33 + w * .4, 6, WHITE); };
    im(ch.torso); if (!q.fr) { flag(); arm(c, a, T, 1, q.rx, q.ry, q.pt && q.ry < -10 && q.rx > a.b); } if (!q.fl) arm(c, a, T, -1, q.lx, q.ly, q.pt && q.ly < -10 && q.lx < -a.b);
    c.save(); c.translate(0, -62 + q.hy); c.rotate(q.hr); im(ch.back); face(c, a, q, ch.blink < 0); if (q.tear) for (const s of [-1, 1]) { const d = (this.t * 1.7 + (s > 0 ? .5 : 0)) % 1; P.dot(c, s * (15 + d * 9), 2 + d * 26, 3.6 * (1 - d * .4), '#5CC8FF', 5); } im(ch.front); c.restore();
    if (q.fr) arm(c, a, T, 1, q.rx, q.ry, 0); if (q.fl) arm(c, a, T, -1, q.lx, q.ly, 0); c.restore();
  }
  draw(dt) {
    const c = this.c, { W, H, u, d } = this; c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, W, H);
    if (this.shells.length) { for (const p of this.shells) { p.l -= dt; p.vx *= 1 - dt * 1.3; p.vy = p.vy * (1 - dt * 1.3) + 46 * dt; p.x += p.vx * dt * u; p.y += p.vy * dt * u; c.globalAlpha = max(0, min(1, p.l / p.m * 1.6)); P.line(c, p.c, 7 * u, [[p.x, p.y], [p.x - p.vx * .1 * u, p.y - p.vy * .1 * u]]); } c.globalAlpha = 1; this.shells = this.shells.filter(p => p.l > 0); }
    if (this.view === 'menu') {
      for (const t of [0, 1]) for (const r of [1, 0]) MENU.forEach(([x, row], i) => { if (row !== r) return; const ch = this.ch[t][MCAST[t][i]], px = t ? W - x * u : x * u; c.setTransform(d, 0, 0, d, 0, 0); this.char(c, ch, px, H - (r ? 92 : -10) * u, u * 1.62); });
    } else for (const t of [1, 0]) {
      const set = () => { if (t) c.setTransform(-d * u, 0, 0, -d * u, (W - this.x0) * d, H * d); else c.setTransform(d * u, 0, 0, d * u, this.x0 * d, 0); };
      set(); const b = this.ch[t][0].y + 8; c.save(); c.beginPath(); c.rect(-400, b - 420, 2000, 420); c.clip(); for (const r of [2, 1, 0]) for (const ch of this.ch[t]) if (ch.row === r) this.char(c, ch, ch.x, ch.y, 1.08); c.restore();
    }
    if (this.parts.length) { for (const p of this.parts) { const t = p.t; p.l -= dt; p.vy += 420 * dt; p.vx *= 1 - dt * .8; if (p.vy > 90) p.vy = 90; p.x += p.vx * dt; p.y += p.vy * dt; p.r += dt * 7; const s = t ? -1 : 1; const X = t ? (W - this.x0 - p.x * u) : this.x0 + p.x * u, Y = t ? H - p.y * u : p.y * u, n = p.r; c.setTransform(d * u * cos(n) * s, d * u * sin(n) * s, -d * u * sin(n) * .6, d * u * cos(n) * .6, X * d, Y * d); c.globalAlpha = min(1, max(0, p.l * 2)); c.fillStyle = p.c; c.fillRect(-p.w / 2, -p.w / 2, p.w, p.w * .7); } c.globalAlpha = 1; this.parts = this.parts.filter(p => p.l > 0); }
  }
  /** still picture of two sneaking characters of team t, for the steal marker */
  sneak(t) {
    const w = 78, h = 66, K = this.K, e = document.createElement('canvas'); e.width = w * K; e.height = h * K; const c = e.getContext('2d'); c.scale(K, K);
    [[3, 57, 62], [0, 23, 70]].forEach(([i, x, y], n) => { const s = this.ch[t][i], q = {}; rest(s.a, q); q.eyes = 'dot'; q.mouth = n ? 'smirk' : 'teeth'; q.brow = -.1; q.tilt = -1; q.gx = n ? .6 : -.6; q.gy = .2; q.lx = -9; q.rx = 9; q.ly = q.ry = -34; q.fl = q.fr = 1; q.open = 0; this.char(c, { a: { ...s.a, k: 1 }, t, cur: q, torso: s.torso, back: s.back, front: s.front, blink: 1, seed: 0 }, x, y, .56); });
    return e.toDataURL();
  }
}
