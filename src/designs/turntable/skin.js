// Turntable: a twin-arm record player built into a walnut table, seen from straight above.
// A record has no upside down, so the middle of the table reads the same for both teams.
import './skin.css';
import { tr } from '../../core/lang.js';
import { sfx, esc, clamp, wait } from '../../core/engine.js';
import { winJingle } from '../../core/jingle.js';
import { sleeve, look } from './art.js';
import { wood, grain, alu, vinyl, platter, daylight, cv } from './tex.js';

const doc = document.documentElement, $$ = (r, s) => [...r.querySelectorAll(s)];
const REST = 3, ARM = 226, PIV = { x: 205, y: -88 }; // tonearm geometry in units, relative to the spindle
const armAngle = (r, far) => { const d = Math.hypot(PIV.x, PIV.y), c = Math.atan2(PIV.x, -PIV.y) * 57.2958, a = Math.acos(clamp((d * d + ARM * ARM - r * r) / (2 * d * ARM), -1, 1)) * 57.2958; return c + (far ? a : -a); };
const OUTER = armAngle(124), INNER = armAngle(66);

// ---------- drawings ----------
const armSVG = (col, shadow) => { const c = (a, b) => shadow ? '#0a0606' : a || b; return `<svg viewBox="-40 -70 80 330" aria-hidden="true"><defs><linearGradient id="tb${col.slice(1)}${shadow ? 's' : ''}" x1="0" x2="1"><stop offset="0" stop-color="${c('#f7f8f8')}"/><stop offset=".35" stop-color="${c('#d2d5d6')}"/><stop offset="1" stop-color="${c('#6f7476')}"/></linearGradient><linearGradient id="dk${col.slice(1)}${shadow ? 's' : ''}" x1="0" x2="1"><stop offset="0" stop-color="${c('#5a5e62')}"/><stop offset=".3" stop-color="${c('#34373a')}"/><stop offset="1" stop-color="${c('#121315')}"/></linearGradient></defs>
  <rect x="-4" y="-40" width="8" height="40" fill="url(#tb${col.slice(1)}${shadow ? 's' : ''})"/><rect x="-16" y="-58" width="32" height="27" rx="4" fill="url(#dk${col.slice(1)}${shadow ? 's' : ''})"/><rect x="-16" y="-38" width="32" height="5" fill="${c(col)}"/>
  <path d="M0 0V150C0 172 -4 180 -9 192" fill="none" stroke="${c('#5f6467')}" stroke-width="8.5"/><path d="M-.8 0V150C-.8 172 -4.8 180 -9.6 192" fill="none" stroke="${c('#e9ecec')}" stroke-width="5"/><path d="M-1.8 0V150C-1.8 171 -5.5 180 -10.5 191" fill="none" stroke="${c('#ffffff')}" stroke-width="1.6"/>
  <rect x="-13" y="-15" width="26" height="30" rx="5" fill="url(#tb${col.slice(1)}${shadow ? 's' : ''})"/><circle r="8" fill="${c('#3a3d40')}"/><circle r="3.5" cx="-1" cy="-1" fill="${c('#a9aeb0')}"/>
  <g transform="translate(-9 191) rotate(21)"><rect x="-6" y="-7" width="12" height="9" rx="2" fill="${c('#8c9193')}"/><path d="M-9.5 2H9.5L8 36Q0 40 -8 36Z" fill="${c(col === '#c9cdce' ? '#232528' : col)}"/><path d="M-9.5 2H-5L-5 37L-8 36Z" fill="${c('#ffffff')}" opacity="${shadow ? 1 : .28}"/><path d="M9 12Q19 13 20 23" fill="none" stroke="${c('#c9cdce')}" stroke-width="3" stroke-linecap="round"/><circle cx="-2.6" cy="13" r="1.8" fill="${c('#d5d8d9')}"/><circle cx="3.4" cy="13" r="1.8" fill="${c('#d5d8d9')}"/></g></svg>`; };
const ADAPTER = `<svg viewBox="-50 -50 100 100" aria-hidden="true"><g class="ash" transform="translate(3 4)"><use href="#adp"/></g><use href="#adp" class="aside" transform="translate(1.2 1.8)"/><use href="#adp" class="aface"/><path d="M-39-14A41.500 41.500 0 0 1 14-39" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="3.6" stroke-linecap="round"/><circle r="9.500" fill="none" stroke="#000" stroke-opacity=".25" stroke-width="2"/></svg>`;
const DEFS = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs><path id="adp" fill-rule="evenodd" d="M0-47A47 47 0 1 0 0 47A47 47 0 1 0 0-47ZM0-33A33 33 0 0 1 22-24.600C15-19 12-17 12-13A17.700 17.700 0 0 0-2-17.600C-8-21-9-28 0-33ZM28.600 16.500A33 33 0 0 1 10.300 31.400C9 22.500 8.700 19 5.300 17A17.700 17.700 0 0 0 16.200 7C23.200 3.600 29.700 6.200 28.600 16.500ZM-28.600 16.500A33 33 0 0 1-32.300-6.700C-24-3.400-20.700-1.800-17.300-4A17.700 17.700 0 0 0-14.200 10.500C-14.900 18.300-20.300 22.700-28.600 16.500ZM0-5.500A5.500 5.500 0 1 0 0 5.500A5.500 5.500 0 1 0 0-5.500Z"/></defs></svg>`;
const hole = inner => `<div class="hole"><i class="lbl"></i><i class="ring"></i>${inner}</div>`;
const paper = `<i class="fold"></i>`;

// ---------- scenery state ----------
let el = {}, tex = {}, U = 1, G = null;
const s = { omega: 0, rot: 0, want: 0, arm: REST, arm2: REST, lift: 1, lift2: 1, rec: false, recX: 0, brake: 0, vu: [0, 0], flash: 0, scratch: 0 };
const setU = (e, k, v) => e.style.setProperty(k, v);

function paint(g) { // everything that never moves goes into one canvas
  const { W, H } = g.L, dpr = Math.min(2, devicePixelRatio || 1), c = el.canvas; c.width = Math.round(W * dpr); c.height = Math.round(H * dpr);
  const x = c.getContext('2d'); x.scale(dpr, dpr); x.imageSmoothingQuality = 'high'; x.drawImage(tex.wood, 0, 0, W, H); grain(x, W, H, dpr);
  const rr = (a, b, w, h, r) => { x.beginPath(); x.roundRect(a, b, w, h, r); };
  const well = (a, b, w, h, r, fill) => { // routed recess: the upper left edge throws the shadow, the lower right edge catches the light
    x.save(); rr(a, b, w, h, r); x.fillStyle = fill; x.fill(); x.clip(); x.shadowColor = 'rgba(12,4,0,.85)'; x.shadowBlur = 16 * U * dpr; x.shadowOffsetX = 5 * U * dpr; x.shadowOffsetY = 7 * U * dpr; x.fillStyle = '#000'; x.beginPath(); x.rect(a - 60, b - 60, w + 120, h + 120); x.roundRect(a, b, w, h, r); x.fill('evenodd'); x.restore();
    x.save(); x.lineWidth = 1.4; const l = x.createLinearGradient(a, b, a + w * .2, b + h); l.addColorStop(0, 'rgba(20,6,0,.7)'); l.addColorStop(.6, 'rgba(255,220,170,.12)'); l.addColorStop(1, 'rgba(255,224,180,.55)'); x.strokeStyle = l; rr(a, b, w, h, r); x.stroke(); x.restore(); };
  for (const r of g.L.rows) well(r.x0 - 10 * U, r.y - r.h / 2, r.x1 - r.x0 + 20 * U, r.h, 9 * U, 'rgba(26,10,4,.5)');
  for (const t of g.L.trayBox) well(t.x, t.y, t.w, t.h, t.h / 2, 'rgba(26,10,4,.55)');
  // plinth: a brushed plate let into the wood
  const cx = W / 2, cy = H / 2, pw = 540 * U, ph = 324 * U, px = cx - pw / 2, py = cy - ph / 2;
  x.save(); rr(px - 3 * U, py - 3 * U, pw + 6 * U, ph + 6 * U, 17 * U); x.fillStyle = '#120804'; x.fill(); x.restore();
  x.save(); rr(px, py, pw, ph, 14 * U); x.clip(); x.drawImage(tex.alu, px, py, pw, ph); const sh = x.createLinearGradient(px, py, px + pw, py + ph); sh.addColorStop(0, 'rgba(255,255,255,.62)'); sh.addColorStop(.28, 'rgba(255,255,255,.05)'); sh.addColorStop(.5, 'rgba(255,255,255,.3)'); sh.addColorStop(.72, 'rgba(70,74,80,.16)'); sh.addColorStop(1, 'rgba(50,54,60,.4)'); x.fillStyle = sh; x.fillRect(px, py, pw, ph); x.restore();
  x.save(); x.lineWidth = 2 * U; const ed = x.createLinearGradient(px, py, px + pw, py + ph); ed.addColorStop(0, 'rgba(255,255,255,.95)'); ed.addColorStop(.5, 'rgba(255,255,255,.2)'); ed.addColorStop(1, 'rgba(40,42,46,.65)'); x.strokeStyle = ed; rr(px + U, py + U, pw - 2 * U, ph - 2 * U, 13 * U); x.stroke(); x.restore();
  const disc = (a, b, r, fill, sx = 0, sy = 0, bl = 0, col = 'rgba(15,8,6,.6)') => { x.save(); if (bl) { x.shadowColor = col; x.shadowBlur = bl * U * dpr; x.shadowOffsetX = sx * U * dpr; x.shadowOffsetY = sy * U * dpr; } x.fillStyle = fill; x.beginPath(); x.arc(a, b, r, 0, 7); x.fill(); x.restore(); };
  const metal = (a, b, r, hi = '#fbfbfa', lo = '#787c7f') => { const q = x.createLinearGradient(a - r, b - r, a + r, b + r); q.addColorStop(0, hi); q.addColorStop(1, lo); return q; };
  disc(cx, cy, 153 * U, '#2a2b2d'); disc(cx, cy, 146 * U, '#222', 9, 13, 22, 'rgba(15,8,6,.75)');
  for (const k of [1, -1]) { // two tonearm stations, point symmetric; the second one is marked red
    const a = cx + k * PIV.x * U, b = cy + k * PIV.y * U; disc(a, b, 33 * U, metal(a, b, 33 * U), 4, 6, 9); disc(a, b, 30 * U, metal(a, b, 30 * U, '#b9bcbe', '#e8eaea')); disc(a, b, 22 * U, k > 0 ? '#2c2e31' : '#c2281c'); disc(a, b, 19 * U, metal(a, b, 19 * U, '#e9ebeb', '#8d9193'));
    const ra = cx + k * 197 * U, rb = cy + k * 62 * U; x.save(); x.shadowColor = 'rgba(15,8,6,.6)'; x.shadowBlur = 6 * U * dpr; x.shadowOffsetX = 3 * U * dpr; x.shadowOffsetY = 4 * U * dpr; rr(ra - 15 * U, rb - 5 * U, 30 * U, 10 * U, 4 * U); x.fillStyle = '#2b2d30'; x.fill(); x.restore();
    for (const [u, v] of [[250, 142], [-250, 142]]) { const p = cx + k * u * U, q = cy + k * v * U; disc(p, q, 6 * U, metal(p, q, 6 * U, '#85898c', '#f3f4f4')); disc(p, q, 4.600 * U, metal(p, q, 5 * U)); x.save(); x.translate(p, q); x.rotate(u * .01 + k); x.fillStyle = '#3a3d40'; x.fillRect(-3.600 * U, -.700 * U, 7.200 * U, 1.400 * U); x.restore(); }
  }
  daylight(x, W, H);
}

const at = (x, y, sc = 1, r = 0) => `translate(${x}px,${y}px) scale(${sc}) rotate(${r}deg)`;
function recIn(card, g) { // the record slides out of the sleeve and lands on the platter
  if (s.rec) return; s.rec = true; el.rec.hidden = false; el.rec.classList.remove('yr'); const x = (card?._x ?? g.L.deck.x) - g.L.W / 2, y = (card?._y ?? g.L.deck.y) - g.L.H / 2;
  el.rec.getAnimations().forEach(a => a.cancel());
  el.rec.animate([{ transform: at(x, y, .44, -60) }, { transform: at(x * .62, y * .62 - 10, .78, -25), offset: .55 }, { transform: at(0, 0, 1.04, 0), offset: .88 }, { transform: at(0, 0, 1, 0) }], { duration: 560, easing: 'cubic-bezier(.35,.1,.3,1)' });
  sfx.noise(.26, { freq: 2400, slide: 900, q: .8, vol: .13 }); sfx.noise(.07, { freq: 260, filter: 'lowpass', vol: .5, when: .5 });
}
function recOut(x, y, g, ms = 430) {
  if (!s.rec) return; s.rec = false; const a = el.rec.animate([{ transform: at(0, 0, 1) }, { transform: at(0, 0, 1.05), offset: .14 }, { transform: at(x - g.L.W / 2, y - g.L.H / 2, .42, 70) }], { duration: ms, easing: 'cubic-bezier(.5,0,.3,1)', fill: 'forwards' });
  a.onfinish = () => { a.cancel(); if (!s.rec) el.rec.hidden = true; };
}

// ---------- sounds ----------
const keyClick = (d = 0) => { sfx.noise(.022, { freq: 3400, q: 1.2, vol: .28, when: d }); sfx.tone(150, .05, { type: 'triangle', vol: .24, when: d + .012, slide: 80 }); };
const ep = (f, when, vol = .2, d = .9) => { sfx.tone(f, d, { type: 'sine', vol, when, attack: .006 }); sfx.tone(f * 2, d * .5, { type: 'sine', vol: vol * .32, when }); sfx.tone(f * 7, .09, { type: 'sine', vol: vol * .12, when }); };
const slap = (when = 0, vol = .35) => { sfx.noise(.05, { freq: 1500, q: .7, vol, when }); sfx.noise(.09, { freq: 240, filter: 'lowpass', vol: vol * 1.2, when }); };

const key = (act, cls, label) => `<button type="button" class="key ${cls}" data-act="${act}"><span>${label}</span></button>`;

export default {
  id: 'turntable', name: 'Turntable', verdictMs: 2300,
  layout(W, H) {
    const u = U = Math.min(W / 1160, H / 820); doc.style.setProperty('--u', u + 'px'); doc.style.setProperty('--un', u);
    const cw = 127 * u, ch = 136 * u, tw = 42 * u, h = ch + 16 * u, edge = 12 * u, y = edge + h / 2, deckX = W / 2 - (270 + 12 + 66) * u, half = 150 * u, ty = 198 * u;
    return {
      cw, ch, tw, gap: 11 * u, spine: cw * .34, rows: [{ y: H - y, x0: 22 * u, x1: W - 22 * u, h, grab: 124 * u }, { y, x0: 22 * u, x1: W - 22 * u, h, grab: 124 * u }],
      deck: { x: deckX, y: H / 2 }, loose: [{ x: deckX, y: H - 250 * u }, { x: deckX, y: 250 * u }],
      bin: { x: W - 92 * u, y: H / 2, w: 146 * u, h: 148 * u }, bank: { x: W - 232 * u, y: H / 2, r: 58 * u }, trays: [{ x: 16 * u, y: H - ty, w: half }, { x: 16 * u, y: ty, w: half }],
      trayBox: [{ x: 14 * u, y: H - ty - 27 * u, w: half, h: 54 * u }, { x: 14 * u, y: ty - 27 * u, w: half, h: 54 * u }],
      trayPos(t, i, n) { const sp = half - 14 * u - tw, d = Math.min(tw * 1.1, sp / Math.max(1, n - 1)), a = 21 * u + tw / 2 + i * d; return { x: t ? 14 * u + half - (a - 14 * u) : a, y: t ? ty : H - ty, r: t ? 180 : 0 }; },
      bankPos(i, n) { const a = i * 2.4 + .7, r = n < 2 ? 0 : Math.sqrt((i + .3) / n) * 38 * u; return { x: W - 232 * u + Math.cos(a) * r, y: H / 2 + Math.sin(a) * r, r: (i * 67) % 120 }; },
    };
  },
  backHTML: () => paper + hole('<i class="pp"></i>'),
  faceHTML: sleeve,
  tokenHTML: () => ADAPTER,
  deckHTML: () => `<i class="sl s1"></i><i class="sl s2"></i><i class="sl s3"></i><div class="bk top">${paper}${hole('<span class="dn"><b data-f="deck"></b><b data-f="deck" class="up"></b></span>')}</div>`,
  binHTML: () => `<i class="box"></i><span class="bl">Bin</span><span class="bl up">Bin</span>`,
  bankHTML: () => `<span class="bl">Bank</span><span class="bl up">Bank</span>`,
  markHTML: '<i class="cl"></i>', gapHTML: '<i class="cl"></i>', menuButtonHTML: '<span>Menu</span>',
  seatHTML: t => `<i class="strip"></i>
    <div class="who"><b class="nm" data-f="name"></b><span class="sc"><b data-f="score"></b><small>of <i data-f="target"></i></small></span></div>
    <div class="glass"><div class="vu"><svg viewBox="0 0 120 72" aria-hidden="true"><path class="arc" d="M16 44A62 62 0 0 1 104 44"/><path class="hot" d="M82 29A62 62 0 0 1 104 44"/>${[-42, -28, -14, 0, 14, 28, 42].map(a => `<path class="tk" d="M0-65V-${a % 28 ? 59 : 56}" transform="translate(60 88) rotate(${a})"/>`).join('')}<text x="86" y="65">VU</text></svg><i class="ndl"></i></div>
      <div class="cnt"><b data-f="count"></b></div><div class="yw"><b>?</b></div>
      <div class="msg"><b data-f="hint"></b><span data-f="sub"></span></div><div class="song"><b></b><span></span></div><i class="bar"></i></div>
    <div class="panel"><i class="grille"></i><div class="keys">${key('draw', 'go', 'Draw')}${key('play', 'al k-play', '<i class="ic"></i><em data-f="playLabel"></em>')}${key('skip', 'al', 'Skip')}${key('flip', 'go lever', 'Flip')}${key('steal', 'red', '<em data-f="stealLabel"></em>')}${key('pass', 'al k-pass', 'Let it flip')}</div></div>`,

  mount(scene, g) {
    G = g; scene.innerHTML = `${DEFS}<canvas></canvas><i class="veil" data-side="0"></i><i class="veil" data-side="1"></i><i class="lit" data-side="0"></i><i class="lit" data-side="1"></i>
      <div class="unit"><i class="pl"></i><i class="spd"></i><i class="sh1"></i>
        <div class="rec" hidden><div class="spin"><i class="vin"></i><i class="lab"><svg viewBox="-50 -50 100 100" aria-hidden="true"><path d="M-49 0A49 49 0 0 1 49 0Z" class="l1"/><path d="M-49 0A49 49 0 0 0 49 0Z" class="l2"/><circle r="30" class="l3"/><path d="M0-41V-34M0 34V41M-41 0H-34M34 0H41" class="l4"/></svg></i></div><i class="sheen"></i><div class="yl"><b></b></div></div>
        <i class="pin"></i><i class="lamp"></i>
        <div class="arm a2 sha">${armSVG('#d3281b', true)}</div><div class="arm a2">${armSVG('#d3281b')}</div><div class="arm a1 sha">${armSVG('#c9cdce', true)}</div><div class="arm a1">${armSVG('#c9cdce')}</div></div>`;
    const q = k => scene.querySelector(k); el = { canvas: q('canvas'), pl: q('.pl'), rec: q('.rec'), spin: q('.spin'), sheen: q('.sheen'), yl: q('.yl'), yb: q('.yl b'), a1: q('.a1:not(.sha)'), a1s: q('.a1.sha'), a2: q('.a2:not(.sha)'), a2s: q('.a2.sha'), lamp: q('.lamp'), ndl: $$(g.root, '.ndl'), bars: $$(g.root, '.bar') };
    const dpr = Math.min(2, devicePixelRatio || 1), big = Math.max(innerWidth, 1180);
    tex.wood = wood(big, big * .72); tex.alu = alu(540, 324);
    const url = (k, c, type) => c.toBlob(b => setU(doc, k, `url(${URL.createObjectURL(b)})`), type, .86); url('--alu', alu(256, 160, 212, 12)); url('--vinyl', vinyl(131 * U * dpr)); url('--platter', platter(148 * U * dpr));
    const wc = cv(big, big * .72), wx = wc.getContext('2d'); wx.imageSmoothingQuality = 'high'; wx.drawImage(tex.wood, 0, 0, wc.width, wc.height); grain(wx, wc.width, wc.height, 1); daylight(wx, wc.width, wc.height); url('--wood', wc, 'image/jpeg');
    paint(g);
  },
  onResize: paint,
  afterLayout(g) { for (const b of g.bin) b.el.classList.add('binned'); },

  frame({ dt, playing, progress, level, g }) {
    const a = g.active, now = s.now = (s.now || 0) + dt, st = a?.st;
    // platter speed: 33 1/3 while a clip plays, a lazy idle otherwise
    const want = playing && st !== 'revealed' ? 200 : a && (a.au === 'paused' || st === 'revealed') ? 0 : g.phase === 'play' ? 16 : 0;
    s.omega += (want - s.omega) * Math.min(1, dt * (s.brake ? 16 : want > s.omega ? 3.2 : 4.5)); s.rot = (s.rot + s.omega * dt) % 360;
    el.pl.style.transform = `rotate(${s.rot.toFixed(2)}deg)`; el.spin.style.transform = `rotate(${(s.rot + 40).toFixed(2)}deg)`;
    el.sheen.style.transform = `rotate(${(Math.sin(now * 1.3) * 2.5 + level * 7).toFixed(2)}deg)`; el.sheen.style.opacity = (.62 + level * .38).toFixed(3);
    if (a && a !== s.a) { s.a = a; s.ring = a.el.querySelector('.ring'); } if (a) setU(s.ring, '--progress', progress.toFixed(3)); if (st === 'window') for (const b of el.bars) b.style.transform = `scaleX(${clamp((g.windowLeft ?? 1) / (g.set.window || 1), 0, 1).toFixed(3)})`;
    el.lamp.style.opacity = (g.phase === 'play' ? .55 + level * .45 : .2).toFixed(2);
    // main arm follows the clip; it lifts for a pause and goes home at the end
    const on = a && a.team != null && (a.au === 'playing' || a.au === 'paused') && st !== 'revealed', to = on ? OUTER + (INNER - OUTER) * progress : REST;
    s.arm += (to - s.arm) * Math.min(1, dt * 7); if (s.scratch > 0) s.scratch -= dt;
    const down = playing && Math.abs(to - s.arm) < 1.5; s.lift += ((down ? 0 : on || Math.abs(to - s.arm) > 1 ? 1 : .25) - s.lift) * Math.min(1, dt * 10);
    const jerk = s.scratch > 0 ? Math.sin(s.scratch * 60) * 9 + 34 * Math.min(1, s.scratch * 4) : 0; arm(el.a1, el.a1s, PIV.x, PIV.y, s.arm + jerk + (down ? Math.sin(now * 3.49) * .25 : 0), s.lift);
    // the red arm swings to the side of the team that is stealing
    const by = g.steal?.by ?? g.arming, to2 = by == null || st === 'revealed' ? REST : armAngle(112, by === 0); s.arm2 += (to2 - s.arm2) * Math.min(1, dt * 6); const rest2 = to2 === REST && Math.abs(s.arm2 - REST) < 1; s.lift2 += ((g.steal || rest2 ? .1 : 1) - s.lift2) * Math.min(1, dt * 8);
    arm(el.a2, el.a2s, -PIV.x, -PIV.y, 180 + s.arm2, s.lift2);
    for (let t = 0; t < 2; t++) { const v = playing && a.team === t ? level : 0; s.vu[t] += (v - s.vu[t]) * Math.min(1, dt * 11); el.ndl[t].style.transform = `rotate(${(-43 + s.vu[t] * 80).toFixed(1)}deg)`; }
  },

  async reveal({ card, song, g }) {
    const k = look(song), seats = g.seats; s.brake = 1; sfx.tone(430, .2, { type: 'sawtooth', vol: .1, slide: 38 }); sfx.noise(.2, { freq: 1500, slide: 120, q: 2, vol: .16 });
    for (const e of seats) { e.querySelector('.yw b').textContent = '?'; const [b, c] = e.querySelector('.song').children; b.textContent = song.t; c.textContent = song.a; setU(b, '--fs', song.t.length > 40 ? 16 : song.t.length > 25 ? 20 : 27); e.classList.add('rv'); }
    card.classList.add('rv'); await wait(180);
    slap(0, .3); card.classList.add('flip'); await wait(260);
    await wait(900); // silence
    el.yb.textContent = song.y; setU(el.yl, '--bg', k.bg); setU(el.yl, '--ink', k.ink); setU(el.yl, '--a', k.A); el.yl.style.rotate = card.style.rotate || '0deg'; el.rec.classList.add('yr');
    card.classList.add('out'); for (const e of seats) { e.querySelector('.yw b').textContent = song.y; e.classList.add('yr'); }
    sfx.noise(.05, { freq: 900, q: .6, vol: .55 }); sfx.tone(92, .2, { type: 'triangle', vol: .7, slide: 48 }); for (const n of [220, 277, 330, 415]) ep(n, .03, .09, 1.1);
    await wait(800); s.brake = 0;
  },

  on: {
    refresh(_, g) { for (const e of g.seats) { const n = e.querySelector('.msg b').textContent.length; setU(e, '--fs', n > 30 ? 22 : n > 24 ? 25 : 30); } },
    reset() { s.rec = false; s.brake = s.scratch = 0; el.rec.getAnimations().forEach(a => a.cancel()); el.rec.hidden = true; clearSeats(); },
    start() { for (let i = 0; i < 4; i++) slap(i * .09, .16); },
    press({ act }) { keyClick(); if (act === 'flip') { sfx.tone(210, .12, { type: 'triangle', vol: .3, slide: 90, when: .03 }); } },
    draw() { sfx.noise(.16, { freq: 1900, slide: 3600, q: .9, vol: .2 }); },
    take({ card }, g) { recIn(card, g); },
    grab() { sfx.noise(.07, { freq: 2600, q: 1, vol: .12 }); },
    hover() { sfx.noise(.018, { freq: 1800, q: 2, vol: .12 }); },
    place() { slap(0, .3); },
    play() { sfx.noise(.05, { freq: 420, filter: 'lowpass', vol: .42, when: .28 }); for (let i = 0; i < 5; i++) sfx.noise(.008, { freq: 5200, q: 3, vol: .1, when: .32 + i * .05 + Math.random() * .03 }); },
    pause() { sfx.noise(.04, { freq: 600, filter: 'lowpass', vol: .35 }); sfx.tone(190, .34, { type: 'triangle', vol: .12, slide: 45 }); },
    clipEnd() { sfx.noise(.05, { freq: 500, filter: 'lowpass', vol: .32 }); keyClick(.22); },
    window({ seconds }, g) { const run = g.run; clearInterval(s.tick); let n = seconds; const go = () => { if (run !== g.run || g.active?.st !== 'window') return clearInterval(s.tick); if (g.arming == null) sfx.tone(n-- <= 2 ? 1250 : 940, .045, { type: 'triangle', vol: .17 }); }; go(); s.tick = setInterval(go, 1000); },
    arm() { sfx.tone(160, .3, { type: 'triangle', vol: .2, slide: 320 }); },
    steal() { clearInterval(s.tick); keyClick(); keyClick(.11); sfx.tone(330, .16, { type: 'sawtooth', vol: .07, when: .16, slide: 220 }); sfx.noise(.06, { freq: 380, filter: 'lowpass', vol: .45, when: .2 }); },
    unsteal() { keyClick(); },
    verdict({ kind, team, card }, g) {
      if (kind === 'correct') { [262, 330, 392, 494, 659].forEach((f, i) => ep(f, i * .075, .16)); setTimeout(() => recOut(card._x, card._y, g, 520), 950); setTimeout(() => slap(0, .22), 1400); }
      else if (kind === 'stolen') { [392, 466, 587].forEach((f, i) => ep(f, i * .1, .15)); ep(880, .34, .14, .6); keyClick(.02); }
      else { s.scratch = .55; el.rec.animate([{ translate: '0' }, { translate: '7px -4px' }, { translate: '-6px 4px' }, { translate: '4px 2px' }, { translate: '0' }], { duration: 330 }); sfx.noise(.13, { freq: 900, slide: 3800, q: 3.500, vol: .42 }); sfx.noise(.2, { freq: 3200, slide: 420, q: 3.500, vol: .4, when: .13 }); sfx.tone(196, .5, { type: 'triangle', vol: .2, when: .42, slide: 110 }); }
    },
    settled({ winner, card }, g) { clearSeats(); if (card) setTimeout(() => card.classList.remove('rv', 'out'), 60); if (!s.rec) return; if (winner == null) { recOut(g.L.bin.x, g.L.bin.y, g); sfx.noise(.16, { freq: 170, filter: 'lowpass', vol: .7, when: .36 }); slap(.36, .3); } else { const r = g.L.rows[winner]; setTimeout(() => recOut(card._x, card._y ?? r.y, g, 470), 30); slap(.42, .26); } },
    skip(_, g) { recOut(g.L.bin.x, g.L.bin.y, g); slap(.3, .3); },
    token() { keyClick(); },
    tokenGrab() { sfx.noise(.02, { freq: 3800, q: 2, vol: .16 }); },
    win() { winJingle((f, w, d, v) => ep(f, w, .16 * v, d * 1.5), (w, v) => slap(w, .13 * v)); },
  },

  winHTML({ winner, note, teams, target }) {
    const draw = winner < 0, T = draw ? null : teams[winner], all = draw ? null : T.songs, cut = draw ? 0 : Math.ceil(all.length / 2), halves = draw ? teams.map(t => t.songs) : [all.slice(0, cut), all.slice(cut)];
    const fan = (list, t) => list.map((o, i) => { const d = i - (list.length - 1) / 2, st = Math.min(134, 1010 / list.length); return `<div class="wc" style="--x:${(d * st).toFixed(1)};--y:${(d * d * 1.5).toFixed(1)};--r:${(d * 2.3).toFixed(1)};--i:${i + t * .5}">${sleeve(o)}</div>`; }).join('');
    const head = draw ? tr('A draw') : tr('{o} wins', { o: esc(T.name) }), score = draw ? tr('{n} cards each', { n: teams[0].cards }) : tr('{n} cards to {m}', { n: T.cards, m: teams[1 - winner].cards }), gold = draw ? tr('A draw') : esc(T.name), gs = gold.length > 11 ? 23 : gold.length > 7 ? 30 : 40;
    return [0, 1].map(t => `<div class="side" data-team="${t}"><div class="fan">${fan(halves[t], t)}</div><div class="wl"><b>${head}</b><span>${score}</span>${note ? `<small>${esc(note)}</small>` : ''}</div><div class="wr">${key('again', 'go', 'Rematch')}${key('tomenu', 'al', 'Menu')}</div></div>`).join('')
      + `<div class="gold"><i class="gd"></i><i class="gs"></i><div class="gl" style="--gs:${gs}"><b class="up">${gold}</b><em>${draw ? teams[0].cards : T.cards}</em><b>${gold}</b></div></div>`;
  },

  catHTML: c => `<span>${esc(c.label)}</span>`,
  menuHTML: () => {
    const sel = (k, t) => `<div class="sel" data-k="${k}"><h3>${t}</h3><i class="knob"><i></i></i><div data-opts="${k}"></div></div>`, sw = (k, t) => `<div class="sw"><h3>${t}</h3><div data-opts="${k}"></div></div>`;
    return `<div class="amp">
      <div class="tuner"><h1>Throwback</h1><p class="rd"><b data-f="y0"></b><i></i><b data-f="y1"></b></p><p class="stt"><b data-f="catLabel"></b><span data-f="status"></span></p><div class="dial"><div class="ticks"></div><div data-years></div></div></div>
      <div class="crate"><div class="tabs" data-cats></div><i class="front"></i></div>
      <div class="more" data-more hidden>${sw('clip', 'Clip length')}${sw('start', 'Clip starts')}${sw('tokens', 'Tokens at the start')}${sw('price', 'Tokens for a steal')}${sw('window', 'Time to steal')}${sw('controls', 'Controls')}${sw('sound', 'Sound effects')}<div class="sw lk"><h3>Look</h3><div data-looks></div></div><div class="sw lk"><h3>Legacy</h3><div data-legacy></div></div><div class="sys"><p data-f="account"></p><button type="button" class="key al" data-act="tidal"><span data-f="tidalBtn"></span></button><button type="button" class="key al" data-act="fullscreen"><span>Full screen</span></button><button type="button" class="key al" data-act="dev"><span>Developer</span></button></div></div>
      <div class="ctl"><div class="names"><h3>Teams</h3><label data-team="0">${ADAPTER}<input data-input="n0" maxlength="16" aria-label="Team on this side" autocomplete="off" spellcheck="false"></label><label data-team="1">${ADAPTER}<input data-input="n1" maxlength="16" aria-label="Team on the far side" autocomplete="off" spellcheck="false"></label></div>
        ${sel('diff', 'Difficulty')}${sel('target', 'Cards to win')}
        <div class="deal"><button type="button" class="key go" data-act="deal"><span data-f="go"></span></button><div class="two"><button type="button" class="key al" data-act="resume"><span>Resume</span></button><button type="button" class="key al" data-act="more"><span>Settings</span></button></div></div></div></div>`;
  },
  menuSync(root, m) {
    $$(root, '.sel').forEach(e => { const b = $$(e, '[data-set]'), i = b.findIndex(x => x.getAttribute('aria-pressed') === 'true'); setU(e, '--kn', (b.length === 4 ? [-72, -28, 28, 72][i] : (i - 1) * 62) + 'deg'); });
    const [a, b] = m.span, sig = a + '-' + b, tk = root.querySelector('.ticks'); if (tk.dataset.sig !== sig) { tk.dataset.sig = sig; let o = ''; const step = b - a > 34 ? 10 : 5; for (let y = a; y <= b; y++) { const p = (y - a) / Math.max(1, b - a), n = y % step === 0 && p > .02 && p < .98; o += `<i class="${n ? 'n' : y % 5 === 0 ? 'h' : ''}" style="left:${(p * 100).toFixed(2)}%">${n ? `<b>${y}</b>` : ''}</i>`; } tk.innerHTML = o; }
  },
};
function arm(e, sh, x, y, r, lift) { const k = (1 + lift * .035).toFixed(3), a = `rotate(${r.toFixed(2)}deg) scale(${k})`; e.style.transform = `translate(${(x * U).toFixed(1)}px,${(y * U).toFixed(1)}px) ${a}`; sh.style.transform = `translate(${((x + 4 + lift * 9) * U).toFixed(1)}px,${((y + 6 + lift * 13) * U).toFixed(1)}px) ${a}`; }
function clearSeats() { G?.seats.forEach(e => e.classList.remove('rv', 'yr')); }
