// Split-flap display: every character is two halves and a falling flap. One canvas for both teams' boards, glyph tiles are
// drawn once into an atlas, and only cells that are turning are repainted.
const ORDER = ' ABCDEFGHIJKLMNOPQRSTUVWXYZÁÉÍÓÖŐÚÜŰ0123456789.,!?&\'/-';
const FONT = '"Archivo Narrow","Arial Narrow",Arial,sans-serif';
const COLS = 20;
// geometry of one team's half in design units, its own view: y = 0 is the spine between the two boards
export const GEO = { w: 666, h: 108, x: 12, y: 11, pitch: 22.6, cw: 21, ch: 42, row: 44, bx: 478, bp: 44.4, bw: 42.4, bh: 86 };

const still = () => matchMedia('(prefers-reduced-motion:reduce)').matches;

export class Board {
  constructor(canvas, onLand) {
    this.cv = canvas; this.ctx = canvas.getContext('2d'); this.onLand = onLand; this.live = new Set(); this.atlas = [new Map(), new Map()]; this.k = 0;
    this.cells = [0, 1].map(t => {
      const l = []; for (let r = 0; r < 2; r++) for (let c = 0; c < COLS; c++) l.push({ t, big: 0, x: GEO.x + c * GEO.pitch, y: GEO.y + r * GEO.row, w: GEO.cw, h: GEO.ch, c, cur: ' ', next: ' ', goal: ' ', q: [], at: 0, d: 62, on: false });
      for (let c = 0; c < 4; c++) l.push({ t, big: 1, x: GEO.bx + c * GEO.bp, y: GEO.y, w: GEO.bw, h: GEO.bh, c, cur: ' ', next: ' ', goal: ' ', q: [], at: 0, d: 80, on: false });
      return l;
    });
    Promise.all([document.fonts.load(`700 30px ${FONT}`, 'AZ09'), document.fonts.load(`700 30px ${FONT}`, 'ŐŰ')]).catch(() => {}).then(() => { this.atlas = [new Map(), new Map()]; this.paint(); });
  }
  /** u = css px per design unit */
  size(u) {
    const d = Math.min(2, devicePixelRatio || 1), k = u * d; if (Math.abs(k - this.k) < 1e-6) return;
    this.k = k; this.cv.width = Math.round(GEO.w * k); this.cv.height = Math.round(GEO.h * 2 * k); this.atlas = [new Map(), new Map()]; this.paint();
  }
  tile(big, ch) {
    const m = this.atlas[big]; let t = m.get(ch); if (t) return t;
    const k = this.k, w = big ? GEO.bw : GEO.cw, h = big ? GEO.bh : GEO.ch; t = document.createElement('canvas'); t.width = Math.ceil(w * k); t.height = Math.ceil(h * k);
    const c = t.getContext('2d'); c.scale(t.width / w, t.height / h);
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#3a3f45'); g.addColorStop(.08, '#2b2f34'); g.addColorStop(.5, '#202327'); g.addColorStop(.5, '#292d32'); g.addColorStop(1, '#1c1f23');
    c.fillStyle = g; c.beginPath(); c.roundRect ? c.roundRect(0, 0, w, h, big ? 4 : 2.6) : c.rect(0, 0, w, h); c.fill();
    if (ch !== ' ') {
      const fs = h * (big ? .96 : .9); c.font = `700 ${fs}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.fillStyle = big ? '#ffd33d' : '#f7f3e6';
      const mw = c.measureText(ch).width, room = w - (big ? 5 : 1.6), sx = Math.min(1, room / mw); c.translate(w / 2, h / 2 + fs * .355); c.scale(sx, 1); c.fillText(ch, 0, 0); c.setTransform(t.width / w, 0, 0, t.height / h, 0, 0);
    }
    m.set(ch, t); return t;
  }
  draw(o, now) {
    const { ctx, k } = this, A = this.tile(o.big, o.cur), w = A.width, h = A.height, hh = h / 2;
    if (o.t) ctx.setTransform(-1, 0, 0, -1, this.cv.width, GEO.h * k); else ctx.setTransform(1, 0, 0, 1, 0, GEO.h * k);
    const X = Math.round(o.x * k), Y = Math.round(o.y * k);
    ctx.clearRect(X - 1, Y - 1, w + 2, h + 2);
    const p = o.on && now >= o.at ? Math.min(1, (now - o.at) / o.d) : 0;
    if (!p) ctx.drawImage(A, X, Y);
    else {
      const B = this.tile(o.big, o.next), a = Math.pow(p, 1.5) * Math.PI, s = Math.cos(a);
      ctx.drawImage(B, 0, 0, w, hh, X, Y, w, hh); ctx.drawImage(A, 0, hh, w, hh, X, Y + hh, w, hh);
      if (s > 0) { // front of the flap: old upper half folding down
        ctx.fillStyle = `rgba(0,0,0,${.45 * s})`; ctx.fillRect(X, Y, w, hh);
        ctx.drawImage(A, 0, 0, w, hh, X, Y + hh * (1 - s), w, hh * s); ctx.fillStyle = `rgba(255,255,255,${.16 * (1 - s)})`; ctx.fillRect(X, Y + hh * (1 - s), w, hh * s);
      } else { // back of the flap: new lower half landing
        ctx.fillStyle = `rgba(0,0,0,${.5 * -s})`; ctx.fillRect(X, Y + hh, w, hh);
        ctx.drawImage(B, 0, hh, w, hh, X, Y + hh, w, hh * -s); ctx.fillStyle = `rgba(0,0,0,${.4 * (1 + s)})`; ctx.fillRect(X, Y + hh, w, hh * -s);
      }
    }
    ctx.fillStyle = '#08090b'; ctx.fillRect(X, Y + hh - k * .5, w, k);
    const n = (o.big ? 3 : 1.7) * k, nh = (o.big ? 12 : 7) * k; ctx.fillRect(X, Y + hh - nh / 2, n, nh); ctx.fillRect(X + w - n, Y + hh - nh / 2, n, nh);
  }
  paint() { if (!this.k) return; const n = performance.now(); this.ctx.setTransform(1, 0, 0, 1, 0, 0); this.ctx.clearRect(0, 0, this.cv.width, this.cv.height); for (const l of this.cells) for (const o of l) this.draw(o, n); }
  /** Turns one cell to `ch`, passing the characters before it in the drum order. */
  turn(o, ch, { steps = 3, delay = 0, d } = {}) {
    if (o.goal === ch) return; o.goal = ch;
    if (still()) { o.cur = o.next = ch; o.on = false; o.q = []; this.live.delete(o); this.draw(o, 0); return; }
    const i = ORDER.indexOf(ch), q = []; for (let n = steps - 1; n > 0; n--) q.push(o.big ? (ch === ' ' ? String(Math.floor(Math.random() * 10)) : i < 0 ? ch : ORDER[36 + ((i - 36 - n) % 10 + 10) % 10]) : ORDER[((i < 0 ? 5 : i) - n + ORDER.length) % ORDER.length]);
    q.push(ch); o.q = q; if (d) o.d = d; else o.d = o.big ? 78 : 60;
    if (!o.on) { o.on = true; o.next = o.q.shift(); o.at = performance.now() + delay; this.live.add(o); }
  }
  /** Whole board of one team: two lines and the big year flaps (null = leave alone). */
  set(t, a, b, big, { steps = 3, stagger = 11, d } = {}) {
    const l = this.cells[t], put = (r, s) => { if (s == null) return; s = [...s].slice(0, COLS); for (let c = 0; c < COLS; c++) this.turn(l[r * COLS + c], s[c] || ' ', { steps: steps + (c * 7 + r * 3) % 2, delay: c * stagger + r * 40 + (c * 13 % 5) * 5, d }); };
    put(0, a); put(1, b); if (big != null) for (let c = 0; c < 4; c++) this.turn(l[40 + c], big[c] || ' ', { steps, delay: c * 30 });
  }
  digit(c, ch, opt) { for (const t of [0, 1]) this.turn(this.cells[t][40 + c], ch, opt); }
  tick() {
    if (!this.live.size) return; const now = performance.now();
    for (const o of this.live) {
      if (now < o.at) continue;
      if (now - o.at >= o.d) { o.cur = o.next; this.onLand?.(o); if (o.q.length) { o.next = o.q.shift(); o.at = now; } else { o.on = false; this.live.delete(o); } }
      this.draw(o, now);
    }
  }
}

const strip = s => s.replace(/\s*[([].*?[)\]]/g, '').replace(/\s+-\s+.*$/, '').replace(/\s+(feat|ft)\.?\s.*$/i, '').trim() || s;
/** Upper case and at most 20 characters, cut at a word. */
export function fit(s) {
  let x = s.toLocaleUpperCase('hu').replace(/[’‘`]/g, '\''); if (x.length > COLS) x = strip(x); if (x.length <= COLS) return x;
  const cut = x.lastIndexOf(' ', COLS); return cut > 9 ? x.slice(0, cut).replace(/[\s,&-]+$/, '') : x.slice(0, COLS - 1) + '.';
}
