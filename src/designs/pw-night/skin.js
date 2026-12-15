// Poster War: Night. Printed posters lit by one lamp in a dim room: two dark fields, the team on turn rises to its full colour.
import './skin.css';
import { esc, clamp } from '../../core/engine.js';
import { setType, oneLine, htmlLines, forget } from './type.js';
import { FIELD, DARK, SOFT, setPalette, pair, faceSVG, stripSVG, sticker, shortArtist, shortTitle, tear, pts } from './art.js';
import { pickPalette } from '../pw-palettes.js';
import { snd } from './sound.js';

const CUT = 64; // the one width of the one headline cut
let G = null, U = 1, W = 1180, H = 820, rig, prg, pos = 0, vel = 0, goal = 0, flood = 0, lastTick = 0, lastRig = '', lastV = -2, rv, tape, palIdx = -1;
const $ = (s, r = G.root) => r.querySelector(s), later = (ms, f) => { const run = G.run; setTimeout(() => { if (run === G.run) f(); }, ms); };
const still = matchMedia('(prefers-reduced-motion:reduce)');
const RING = 122, CIRC = 2 * Math.PI * RING;
function nextPalette() {
  const { idx, p } = pickPalette(palIdx); palIdx = idx; setPalette(p);
  const st = document.documentElement.style;
  st.setProperty('--red', p.night[0].on); st.setProperty('--blue', p.night[1].on);
  st.setProperty('--off0', p.night[0].off); st.setProperty('--off1', p.night[1].off);
  st.setProperty('--t0', p.nightTok[0]); st.setProperty('--t1', p.nightTok[1]);
  if (rig) buildScene();
  if (G) { const tp = $('#menu .top .tb'); if (tp) { const ps = tp.querySelectorAll('path'); if (ps.length >= 2) { ps[0].setAttribute('fill', p.night[1].on); ps[1].setAttribute('fill', p.night[0].on); } } }
}

// ---------- the two fields: a few long facets, nothing else ----------
const M = 110; // how far (in u) a field reaches over the border line
const EDGE = [[[0, -22], [.38, 20], [.74, -24], [1, 14]], [[0, -42], [.34, -86], [.7, -36], [1, -72]]]; // the far field reaches under the near one: no gap shows
function field(t) {
  const m = M * U, fh = H / 2 + 150 * U + m, shape = `M${EDGE[t].map(p => `${(p[0] * W).toFixed(1)} ${(p[1] * U).toFixed(1)}`).join('L')}L${W} ${fh - m}L0 ${fh - m}z`;
  return `<div class="f f${t}" style="width:${W}px;height:${fh}px;top:${t ? H / 2 - fh + m : H / 2 - m}px"><svg viewBox="0 ${-m} ${W} ${fh}" width="${W}" height="${fh}"><path d="${shape}" fill="${FIELD[t].off}"/><path class="on" d="${shape}" fill="${FIELD[t].on}"/></svg></div>`;
}
function buildScene() {
  rig.innerHTML = field(1) + field(0);
  rig.parentNode.querySelectorAll('.mid').forEach(e => e.remove());
  rig.insertAdjacentHTML('afterend', `<div class="mid"><i class="disc"></i><svg class="rg" viewBox="-130 -130 260 260"><circle class="trk" r="${RING}"/><circle class="prg" r="${RING}" transform="rotate(-90)"/></svg></div>`);
  prg = $('.prg'); lastRig = ''; lastV = -2;
}
// the leader's colour moves into the other half; the first cards of a lead move it most
const lead = () => { if (!G.teams.length) return 0; const d = G.teams[0].cards.length - G.teams[1].cards.length; return -Math.sign(d) * 58 * (1 - Math.pow(.68, Math.abs(d))) * U; };

// ---------- type that is set, not flowed ----------
const setLine = (e, l) => { e.style.fontSize = l.fs.toFixed(1) + 'px'; e.style.fontStretch = l.wd.toFixed(1) + '%'; };
function headline(seat) {
  const h = $('[data-f="hint"]', seat).textContent, st = seat.dataset.state, act = st === 'rival' && G.active?.st === 'window', calm = st === 'idle' || st === 'stealing' || (st === 'rival' && !act), key = [h, calm, W, H].join('|'), box = $('.head', seat);
  seat.classList.toggle('act', act);
  if (box.dataset.k !== key) { box.dataset.k = key; box.innerHTML = htmlLines(setType(h, 450 * U, (calm ? 28 : 56) * U, { lines: 2, lo: CUT, hi: CUT, max: (calm ? 27 : 54) * U })); }
  const nm = $('[data-f="name"]', seat), nk = nm.textContent + W; if (nm.dataset.k !== nk) { nm.dataset.k = nk; setLine(nm, oneLine(nm.textContent.toUpperCase(), 300 * U, 36 * U, CUT, CUT)); }
}
const heads = () => { if (G.teams.length) G.seats.forEach(headline); };
function menuType(root) {
  if (!root.firstChild) return;
  root.querySelectorAll('[data-input]').forEach(i => { const v = (i.value || i.placeholder).toUpperCase(), hat = /[À-ž]/.test(v); setLine(i, oneLine(v, (W - 170 * U) * .985, (hat ? 150 : 200) * U, CUT, CUT)); i.style.paddingTop = hat ? 20 * U + 'px' : ''; });
  root.querySelectorAll('.yn').forEach(e => setLine(e, oneLine(e.textContent, 330 * U, 104 * U, CUT, CUT)));
  const go = $('.deal span', root); setLine(go, oneLine(go.textContent.toUpperCase(), 250 * U, 96 * U, CUT, CUT));
}

// ---------- reveal and verdicts ----------
const BACK = `<svg class="art" viewBox="0 0 100 140" aria-hidden="true"><path d="M0 0h100v140H0z" fill="#2B1A1E"/><path d="M4 4h92v132H4z" fill="none" stroke="${SOFT}" stroke-opacity=".4" stroke-width="1"/></svg>
  <div class="dsc"><svg class="gl" viewBox="0 0 100 100"><g class="q"><path d="M22 36C22 12 78 10 78 37C78 56 58 54 58 69H40C40 47 58 49 58 37C58 27 41 27 41 36zM40 75h18v18H40z"/></g><path class="gp" d="M30 18L86 50L30 82z"/><path class="ga" d="M22 20h20v60H22zM58 20h20v60H58z"/></svg></div>`;
const jag = (seed, up) => { const p = tear(seed, 100, 9, 5, -9).map(q => `${q[0]}% ${(50 + q[1]).toFixed(1)}%`); return `polygon(${up ? '0 0,100% 0,' + p.reverse().join(',') : p.join(',') + ',100% 100%,0 100%'})`; };
function tornCard(card, song, team) {
  const r = team ? 180 : 0, L = G.L, b = L.bin; card.classList.add('gone');
  for (const up of [1, 0]) {
    const e = document.createElement('div'); e.className = 'torn abs'; e.innerHTML = `<div style="clip-path:${jag(song.t, up)}">${faceSVG(song)}</div>`; G.play.append(e);
    const x = card._x - L.cw / 2, y = card._y - L.ch / 2, s = (up ? -1 : 1) * (r ? -1 : 1), tx = b.x - L.cw / 2, ty = b.y - L.ch / 2;
    e.animate([{ transform: `translate(${x}px,${y}px) rotate(${r}deg)` }, { transform: `translate(${x - s * 14}px,${y + s * 22}px) rotate(${r + s * 8}deg)`, offset: .3, easing: 'cubic-bezier(.5,0,.8,.6)' }, { transform: `translate(${tx + s * 6}px,${ty + s * 8}px) rotate(${r + s * 60}deg) scale(.55)` }], { duration: still.matches ? 10 : 820, fill: 'forwards', easing: 'cubic-bezier(.2,1,.4,1)' });
    later(1650, () => e.remove());
  }
}
// after the verdict: the winning team's field floods over the dark, then the table is back
function closeReveal(w) {
  if (rv.hidden) return; const fl = $('.fl', rv), out = () => { rv.animate([{ opacity: 1 }, { opacity: 0 }], { duration: still.matches ? 10 : 240, fill: 'forwards' }); later(260, () => { rv.hidden = true; rv.innerHTML = ''; }); };
  if (w == null || still.matches) return out();
  fl.style.background = FIELD[w].on; fl.hidden = false; fl.animate([{ transform: `translateY(${w ? '-' : ''}100%)` }, { transform: 'none' }], { duration: 380, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'forwards' }); later(420, out);
}

export default {
  id: 'pw-night', name: 'Poster War: Night', verdictMs: 1800,
  layout(w, h) {
    W = w; H = h; U = Math.min(w / 1180, h / 820); document.documentElement.style.setProperty('--u', U + 'px');
    const cw = 123 * U, ch = 172.2 * U, y = ch / 2 + 12 * U, tray = ch + 35 * U, tw = 44 * U, r = { x0: 16 * U, x1: w - 16 * U, h: ch + 24 * U };
    return {
      cw, ch, tw, spine: cw * .35, gap: cw * .07, rows: [{ y: h - y, ...r }, { y, ...r }], deck: { x: w / 2, y: h / 2, r: 90 },
      bin: { x: w - 78 * U, y: h / 2, w: 112 * U, h: 106 * U }, bank: { x: 78 * U, y: h / 2, r: 50 * U },
      trays: [{ x: w - 42 * U, y: h - tray, w: 520 * U, align: 'end' }, { x: 42 * U, y: tray, w: 520 * U, align: 'end' }],
      loose: [{ x: w / 2, y: h / 2 + 113 * U }, { x: w / 2, y: h / 2 - 113 * U }],
      bankPos: (i, n) => ({ x: (78 + (n > 1 ? (i / (n - 1) - .5) * Math.min(58, n * 12) : 0)) * U, y: h / 2 }),
    };
  },
  backHTML: () => BACK, faceHTML: s => faceSVG(s) + stripSVG(s), tokenHTML: () => sticker,
  deckHTML: () => `<i class="under"></i><i class="under"></i><div class="bk">${BACK}</div>`,
  binHTML: () => '<b>Bin</b><svg viewBox="0 0 100 100"><path d="M24 24L76 76M76 24L24 76"/></svg><b>Bin</b>', bankHTML: () => '<b>Bank</b><b>Bank</b>',
  gapHTML: '<i></i>', markHTML: '<div class="strip"><span>Stolen?</span></div>',
  seatHTML: () => `<div class="left"><div class="head" aria-hidden="true"></div><span class="vh" data-f="hint"></span><div class="sub" data-f="sub"></div></div>
    <div class="who"><b data-f="name"></b><span><b data-f="score"></b>/<b data-f="target"></b></span></div>
    <div class="btns"><div class="cnt" data-f="count"></div><button class="b sk" type="button" data-act="skip">Skip</button><button class="b pl" type="button" data-act="play"><svg viewBox="0 0 40 40"><path class="gp" d="M9 4L35 20L9 36z"/><path class="ga" d="M7 4h10v32H7zM23 4h10v32H23z"/></svg><span data-f="playLabel"></span></button><button class="b fl" type="button" data-act="flip">Flip</button>
      <button class="b ps" type="button" data-act="pass">Let it flip</button><button class="b st" type="button" data-act="steal" data-f="stealLabel"></button></div>`,
  menuHTML: () => `<div class="mn"><div class="top"><svg class="tb" preserveAspectRatio="none" viewBox="0 0 1180 360"><path d="M0 0H1180V360H0z" fill="${FIELD[1].on}"/><path d="M0 0H1180V166L780 194L330 152L0 182z" fill="${FIELD[0].on}"/></svg>
      <label><input data-input="n0" maxlength="16" spellcheck="false" autocomplete="off" aria-label="Team on this side" placeholder="Team 1"></label><label><input data-input="n1" maxlength="16" spellcheck="false" autocomplete="off" aria-label="Team on the far side" placeholder="Team 2"></label><i class="vs">vs</i><em>This side</em><em>Far side</em></div>
    <div class="low"><section class="gen"><div data-cats></div></section>
      <section class="yrs"><div class="yn y-a" data-f="y0"></div><div class="yn y-b" data-f="y1"></div><div data-years></div><p data-f="status"></p></section>
      <section class="go"><h3>Difficulty</h3><div class="op" data-opts="diff"></div><h3>Cards to win</h3><div class="op big" data-opts="target"></div><button type="button" class="deal" data-act="deal"><span data-f="go"></span></button><div class="two"><button type="button" class="mb" data-act="resume">Resume</button><button type="button" class="mb" data-act="more">More</button></div></section>
      <section class="more" data-more hidden><div><h3>Clip length</h3><div class="op" data-opts="clip"></div></div><div><h3>Clip starts</h3><div class="op" data-opts="start"></div></div><div><h3>Tokens each</h3><div class="op" data-opts="tokens"></div></div><div><h3>Steal price</h3><div class="op" data-opts="price"></div></div><div><h3>Steal window</h3><div class="op" data-opts="window"></div></div><div><h3>Controls</h3><div class="op" data-opts="controls"></div></div><div><h3>Sounds</h3><div class="op" data-opts="sound"></div></div><div class="lk"><h3>Look</h3><div class="op" data-looks></div></div><div class="lk"><h3>Legacy</h3><div class="op" data-legacy></div></div>
        <div class="row"><button type="button" class="mb" data-act="tidal" data-f="tidalBtn"></button><button type="button" class="mb" data-act="fullscreen">Full screen</button><button type="button" class="mb" data-act="dev">Developer</button><p><span data-f="account"></span></p></div></section></div></div>`,
  menuSync(root, m) { const n = root.querySelectorAll('[data-cat]:not([hidden])').length; $('[data-cats]', root).dataset.size = n > 13 ? 's' : n > 7 ? 'm' : 'l'; menuType(root); $('[data-act="dev"]', root).setAttribute('aria-pressed', m.set.dev); },
  winHTML(i) {
    const w = i.winner, btn = '<button class="b" type="button" data-act="tomenu">Menu</button><button class="b fl" type="button" data-act="again">Rematch</button>', hl = (t, h, o = {}) => htmlLines(setType(t, W * .62, h, { lo: CUT, hi: CUT, ...o }));
    if (w < 0) return [0, 1].map(t => `<div class="wd" data-team="${t}">${hl('Draw', 150 * U, { lines: 1 })}<p>${esc(i.teams[t].name)}: ${i.teams[t].cards} cards. ${esc(i.note)}</p>${t ? '' : `<div class="wb">${btn}</div>`}</div>`).join('');
    const T = i.teams[w], O = i.teams[1 - w], list = T.songs.slice(0, 15), n = list.length > 10 ? 3 : 2;
    return `<div class="ws" data-team="${w}"><div class="wt">${htmlLines(setType(T.name, W - 48 * U, 200 * U, { lines: 2, lo: CUT, hi: CUT }))}</div><div class="wl" style="grid-template-columns:repeat(${n},1fr);grid-template-rows:repeat(${Math.ceil(list.length / n)},auto)">${list.map(s => `<p><b>${s.y}</b><span>${esc(s.a.split(' & ')[0])} <i>${esc(shortTitle(s.t))}</i></span></p>`).join('')}</div>
      <div class="wf"><div class="wh"><b>Wins</b><span>${T.cards} of ${i.target} cards${i.note ? '. ' + esc(i.note) : ''}</span></div><div class="wb">${btn}</div></div></div><div class="wo" data-team="${1 - w}"><b>${esc(O.name)}</b><span>${O.cards} of ${i.target} cards</span></div>`;
  },
  menuButtonHTML: 'Menu',
  mount(scene, g) {
    G = g; rig = document.createElement('div'); rig.className = 'rig'; scene.append(rig); nextPalette();
    rv = document.createElement('div'); rv.id = 'rv'; rv.hidden = true; tape = document.createElement('div'); tape.id = 'tape'; tape.hidden = true; tape.innerHTML = '<div><b>Stolen</b><b class="u">Stolen</b></div>'; g.root.append(rv, tape);
    document.fonts?.load('900 40px Anybody', 'Aőű 1').then(() => document.fonts.ready).then(() => {
      forget(); g.root.querySelectorAll('.head,[data-f="name"]').forEach(e => { e.dataset.k = ''; }); heads(); menuType($('#menu'));
      for (const s of [...g.teams.flatMap(t => t.cards), ...g.bin]) $('.fc', s.el).innerHTML = faceSVG(s) + stripSVG(s);
    }).catch(() => {});
  },
  onResize() { buildScene(); heads(); menuType($('#menu')); goal = lead(); },
  frame({ dt }) {
    const target = flood || goal, n = Math.max(1, Math.round(dt / .008)), h = dt / n; for (let i = 0; i < n; i++) { vel += ((target - pos) * 190 - vel * 13) * h; pos += vel * h; }
    if (!flood) pos = clamp(pos, -96 * U, 96 * U);
    const s = `translate3d(0,${pos.toFixed(1)}px,0)`; if (s !== lastRig) rig.style.transform = lastRig = s;
    // the one bright ring: the clip while it plays, the steal time while the window is open
    const a = G.active, v = a?.st === 'window' ? clamp((G.windowLeft || 0) / (G.set.window || 5), 0, 1) : a && G.progress > 0 && G.progress < 1 ? G.progress : -1, q = Math.round(v * 400) / 400;
    if (q !== lastV) { lastV = q; prg.style.opacity = q < 0 ? 0 : 1; if (q >= 0) prg.style.strokeDashoffset = (CIRC * (1 - q)).toFixed(1); }
    if (a?.st === 'window' && G.arming == null) { const c = Math.ceil(G.windowLeft || 0); if (c !== lastTick && c > 0) { lastTick = c; snd.tick(c <= 2); } }
  },
  async reveal({ card, song, team, wait }) {
    const run = G.run, [A] = pair(song.y), l = oneLine(String(song.y), W * .92, H * .3 / .68, 50, 105), nl = oneLine((shortArtist(song.a) + '  -  ' + shortTitle(song.t)).toUpperCase(), W * .8, 30 * U, CUT, CUT), r = e => e ? ` transform="rotate(180 ${W / 2} ${H / 2})"` : '';
    const both = f => f(0) + f(1), year = e => `<text x="${W / 2}" y="${(H * .75 + l.fs * .34).toFixed(1)}" text-anchor="middle" font-size="${l.fs.toFixed(1)}" style="font-stretch:${l.wd.toFixed(1)}%"${r(e)}>${esc(song.y)}</text>`, name = e => `<text x="${W / 2}" y="${(H * .95).toFixed(1)}" text-anchor="middle" font-size="${nl.fs.toFixed(1)}" style="font-stretch:${nl.wd.toFixed(1)}%"${r(e)}>${esc(nl.s)}</text>`;
    rv.getAnimations().forEach(x => x.cancel());
    rv.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="${DARK}"/><g fill="${SOFT}">${both(name)}</g><g class="yy" fill="${A}" visibility="hidden">${both(year)}</g></svg><i class="fl" hidden></i>`;
    rv.hidden = false; if (!still.matches) rv.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 150 }); snd.flash(); card.classList.add('flip'); await wait(1350); if (run !== G.run) return;
    const y = $('.yy', rv); y.setAttribute('visibility', 'visible'); snd.year(); if (!still.matches) y.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200 }); await wait(1400);
  },
  on: {
    refresh(_, g) { if (!G || !g.teams.length) return; heads(); goal = lead(); for (const k of g.tokens) k.el.classList.toggle('taped', !!g.steal?.toks.includes(k)); g.root.dataset.st = g.active?.st || 'none'; },
    press: () => snd.press(), draw: () => snd.draw(), grab: () => snd.grab(), place: () => snd.place(), token: () => snd.token(), arm: () => snd.arm(),
    window() { lastTick = 0; },
    steal(d) {
      snd.steal(); if (still.matches) return; tape.hidden = false; const b = tape.firstChild; b.style.background = FIELD[d.by].on;
      const at = 'translate(-50%,-50%)';
      b.animate([{ transform: at + ' translateX(-110%)' }, { transform: at, offset: .24, easing: 'ease-out' }, { transform: at, offset: .74 }, { transform: at + ' translateX(110%)' }], { duration: 760, easing: 'cubic-bezier(.2,.9,.3,1)' }).onfinish = () => { tape.hidden = true; };
    },
    skip({ card }) { card.classList.add('binned'); snd.skip(); },
    verdict(v) {
      snd[v.kind](); const w = v.kind === 'correct' ? v.team : v.kind === 'stolen' ? v.by : null;
      later(w == null ? 700 : 760, () => closeReveal(w));
      if (v.kind === 'wrong') later(1000, () => tornCard(v.card, v.song, v.team)); else vel = (w ? 1 : -1) * 900 * U;
    },
    settled({ winner, card }) {
      if (winner == null) { card.classList.add('binned', 'gone'); later(540, () => card.classList.remove('gone')); return; }
      vel += (winner ? 1 : -1) * 400 * U; snd.place();
    },
    win(i) { snd.win(); flood = i.winner < 0 ? 0 : (i.winner ? 1 : -1) * (H / 2 + 120 * U); i.root.dataset.winner = i.winner; if (!still.matches) i.root.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 420 }); },
    reset(_, g) { flood = 0; pos = vel = 0; rv.hidden = true; tape.hidden = true; g.play.querySelectorAll('.torn').forEach(e => e.remove()); nextPalette(); },
    start: () => snd.draw(), menu: () => menuType($('#menu')),
  },
};
