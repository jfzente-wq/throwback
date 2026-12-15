// Materials drawn once in code: walnut table, brushed aluminium, vinyl, rubber mat, platter rim. Light always comes from the top left.
const P = new Uint8Array(512); { let s = 7; for (let i = 0; i < 256; i++) { s = (s * 16807) % 2147483647; P[i] = P[i + 256] = s & 255; } }
const sm = t => t * t * (3 - 2 * t);
function vn(x, y) { const X = Math.floor(x), Y = Math.floor(y), u = sm(x - X), v = sm(y - Y), a = P[(X & 255) + P[Y & 255]], b = P[(X + 1 & 255) + P[Y & 255]], c = P[(X & 255) + P[Y + 1 & 255]], d = P[(X + 1 & 255) + P[Y + 1 & 255]]; return ((a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v) / 255; }
export const cv = (w, h) => { const c = document.createElement('canvas'); c.width = Math.round(w); c.height = Math.round(h); return c; };
const rnd = (() => { let s = 99; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();

export function wood(w, h) {
  const sw = Math.round(w / 2), sh = Math.round(h / 2), c = cv(sw, sh), x = c.getContext('2d'), im = x.createImageData(sw, sh), d = im.data;
  for (let j = 0; j < sh; j++) {
    const board = Math.floor(j / sh * 3 * .9999), oy = board * 61.3, tone = [0, -.07, .035][board];
    for (let i = 0; i < sw; i++) {
      const warp = vn(i * .0042 + oy, j * .011 + oy) * 7 + vn(i * .012, j * .05 + oy) * 1.3, ring = .5 + .5 * Math.sin((j * .085 + warp * 2.1) * 2.2), fine = vn(i * .02 + 9, j * .9 + oy), big = vn(i * .003 + 40, j * .014 + oy);
      let v = .42 + ring * .2 + fine * .2 + big * .26 + tone; v = Math.max(0, Math.min(1.1, v)); const k = (j * sw + i) * 4;
      d[k] = 46 + v * 112; d[k + 1] = 25 + v * 74; d[k + 2] = 15 + v * 46; d[k + 3] = 255;
    }
  }
  x.putImageData(im, 0, 0); return c;
}
export function grain(x, w, h, dpr) { // pores and fibres
  x.lineCap = 'round';
  for (let i = 0; i < 5200; i++) { const px = rnd() * w, py = rnd() * h, l = 6 + rnd() * rnd() * 90; x.strokeStyle = rnd() < .68 ? `rgba(28,12,5,${.06 + rnd() * .17})` : `rgba(255,214,160,${.03 + rnd() * .07})`; x.lineWidth = .5 + rnd() * .8; x.beginPath(); x.moveTo(px, py); x.lineTo(px + l, py + (rnd() - .5) * 1.6); x.stroke(); }
  for (const b of [1, 2]) { const y = Math.round(h * b / 3 * dpr) / dpr; x.fillStyle = 'rgba(20,8,3,.5)'; x.fillRect(0, y, w, 1); x.fillStyle = 'rgba(255,220,170,.12)'; x.fillRect(0, y + 1, w, 1); }
}
export function alu(w, h, base = 206, amp = 15) {
  const c = cv(w, h), x = c.getContext('2d'), im = x.createImageData(w, h), d = im.data;
  for (let j = 0; j < h; j++) { const row = rnd() - .5, o = rnd() * 99; for (let i = 0; i < w; i++) { const t = Math.sin(i / w * 6.283 + o) * .3, v = base + (row * (1 + t) + (vn(i * .06 + o * 7, j * 1.7) - .5) * .8) * amp, k = (j * w + i) * 4; d[k] = v - 1; d[k + 1] = v; d[k + 2] = v - 2; d[k + 3] = 255; } }
  x.putImageData(im, 0, 0); return c;
}
export function vinyl(R) { // radius in device px
  const c = cv(R * 2, R * 2), x = c.getContext('2d'); x.translate(R, R);
  x.fillStyle = '#101114'; x.beginPath(); x.arc(0, 0, R, 0, 7); x.fill();
  const gaps = [.93, .80, .695, .585, .49];
  for (let r = R * .965; r > R * .45; r -= 1.25) { const q = r / R, gap = gaps.some(g => Math.abs(q - g) < .007); x.strokeStyle = gap ? 'rgba(125,128,136,.34)' : `rgba(${rnd() < .5 ? '150,154,164' : '0,0,0'},${.05 + rnd() * .15})`; x.lineWidth = 1; x.beginPath(); x.arc(0, 0, r, 0, 7); x.stroke(); }
  for (let i = 0; i < 26; i++) { x.strokeStyle = `rgba(210,214,224,${.05 + rnd() * .09})`; x.lineWidth = .8; const a = rnd() * 6.28; x.beginPath(); x.arc(0, 0, R * (.5 + rnd() * .45), a, a + .1 + rnd() * .5); x.stroke(); }
  x.strokeStyle = 'rgba(190,195,205,.5)'; x.lineWidth = Math.max(1, R * .008); x.beginPath(); x.arc(0, 0, R * .992, 0, 7); x.stroke();
  return c;
}
export function platter(R) { // aluminium rim with strobe dots, rubber mat
  const c = cv(R * 2, R * 2), x = c.getContext('2d'); x.translate(R, R);
  const g = x.createRadialGradient(0, 0, R * .85, 0, 0, R); g.addColorStop(0, '#8d9093'); g.addColorStop(.2, '#c9cccd'); g.addColorStop(.75, '#dcdedd'); g.addColorStop(1, '#8b8d8f'); x.fillStyle = g; x.beginPath(); x.arc(0, 0, R, 0, 7); x.fill();
  for (const [q, n, s] of [[.967, 100, .0115], [.925, 92, .0085]]) for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; x.save(); x.rotate(a); x.fillStyle = '#26282b'; x.beginPath(); x.roundRect(R * q - R * s, -R * s * 1.25, R * s * 2, R * s * 2.5, R * s * .5); x.fill(); x.restore(); }
  x.fillStyle = '#17181a'; x.beginPath(); x.arc(0, 0, R * .895, 0, 7); x.fill();
  for (let r = R * .885; r > R * .12; r -= R * .0185) { x.strokeStyle = '#2d2f32'; x.lineWidth = R * .0085; x.beginPath(); x.arc(0, 0, r, 0, 7); x.stroke(); x.strokeStyle = '#0b0b0d'; x.lineWidth = R * .004; x.beginPath(); x.arc(0, 0, r - R * .007, 0, 7); x.stroke(); }
  x.strokeStyle = '#17181a'; x.lineWidth = R * .02; for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; x.beginPath(); x.moveTo(Math.cos(a) * R * .3, Math.sin(a) * R * .3); x.lineTo(Math.cos(a) * R * .87, Math.sin(a) * R * .87); x.stroke(); }
  x.fillStyle = '#1d1f21'; x.beginPath(); x.arc(0, 0, R * .3, 0, 7); x.fill();
  return c;
}
/** Window light falling across the table, as a multiply layer plus a soft highlight. */
export function daylight(x, w, h) { // painted tiny and scaled up, so it is soft without canvas filters (older Safari has none)
  const m = cv(w / 22, h / 22), q = m.getContext('2d'), mw = m.width, mh = m.height; q.fillStyle = '#b3a7b4'; q.fillRect(0, 0, mw, mh); q.fillStyle = '#fffdf6';
  for (let i = 0; i < 4; i++) { const a = mw * (-.1 + i * .29); q.beginPath(); q.moveTo(a, 0); q.lineTo(a + mw * .225, 0); q.lineTo(a + mw * .225 + mh * .62, mh); q.lineTo(a + mh * .62, mh); q.fill(); }
  const g = q.createRadialGradient(mw * .2, -mh * .1, 0, mw * .3, mh * .1, mw * 1.05); g.addColorStop(0, 'rgba(255,248,226,.5)'); g.addColorStop(.6, 'rgba(255,248,226,.08)'); g.addColorStop(1, 'rgba(60,30,40,.3)'); q.fillStyle = g; q.fillRect(0, 0, mw, mh);
  const b = cv(w / 5, h / 5), p = b.getContext('2d'); p.imageSmoothingQuality = 'high'; p.drawImage(m, 0, 0, b.width, b.height);
  x.save(); x.globalCompositeOperation = 'multiply'; x.imageSmoothingQuality = 'high'; x.drawImage(b, 0, 0, w, h); x.restore();
}
