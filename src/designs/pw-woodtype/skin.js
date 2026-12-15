// Poster War: Wood Type. Two split-fountain fields, one stepped edge that the score pushes back and forth; everything else is type on card.
import './skin.css';
import { esc, clamp } from '../../core/engine.js';
import { setType, oneLine, htmlLines, forget } from './type.js';
import { INK, FIELD, PAPER, setPalette, faceSVG, stripSVG, setScale, shortTitle, shortArtist, tear, inkTile } from './art.js';
import { pickPalette } from '../pw-palettes.js';
import { snd } from './sound.js';

let G = null, U = 1, W = 1180, H = 820, rig, rv, pos = 0, vel = 0, goal = 0, flood = 0, lastTick = 0, lastRig = '', lvlOf = null, lvl = null, lastLvl = -1, palIdx = -1;
const VEIL = ['#F2C6B8', '#C3D0F2'];
const $ = (s, r = G.root) => r.querySelector(s), later = (ms, f) => { const run = G.run; setTimeout(() => { if (run === G.run) f(); }, ms); };
const still = matchMedia('(prefers-reduced-motion:reduce)');
function nextPalette() {
  const { idx, p } = pickPalette(palIdx); palIdx = idx; setPalette(p); VEIL[0] = p.woodVeil[0]; VEIL[1] = p.woodVeil[1];
  const st = document.documentElement.style;
  st.setProperty('--red', p.swiss[0]); st.setProperty('--blue', p.swiss[1]);
  st.setProperty('--g0a', p.wood[0][0]); st.setProperty('--g0b', p.wood[0][1]);
  st.setProperty('--g1a', p.wood[1][0]); st.setProperty('--g1b', p.wood[1][1]);
  if (rig) buildScene();
  if (G) {
    for (const [id, gr] of [['#mg0', p.wood[0]], ['#mg1', p.wood[1]]]) {
      const s = $(id + ' stop', $('#menu')); if (s) { const ss = $(id, $('#menu')).querySelectorAll('stop'); ss[0]?.setAttribute('stop-color', gr[0]); ss[1]?.setAttribute('stop-color', gr[1]); }
    }
  }
}

// ---------- the two fields: a flat split-fountain blend each, one step in the edge, a thin paper gap ----------
function buildScene() {
  const m = 220, h = H + 2 * m, e = 9 * U, g = 5 * U, mid = H / 2, sx = Math.round(W * .62), grad = (t, a, b) => `<linearGradient id="gf${t}" x1="${a}" y1="${a}" x2="${b}" y2="${b}"><stop offset="0" stop-color="${FIELD[t][0]}"/><stop offset="1" stop-color="${FIELD[t][1]}"/></linearGradient>`;
  const p0 = `M0 ${mid + e + g}H${sx}V${mid - e + g}H${W}V${H + m}H0z`, p1 = `M0 ${-m}H${W}V${mid - e - g}H${sx}V${mid + e - g}H0z`;
  rig.innerHTML = `<svg viewBox="0 ${-m} ${W} ${h}" width="${W}" height="${h}" style="top:${-m}px"><defs>${grad(0, 0, 1)}${grad(1, 1, 0)}</defs>${[p0, p1].map((p, t) => `<path d="${p}" fill="url(#gf${t})"/><path class="veil v${t}" d="${p}" fill="${VEIL[t]}"/>`).join('')}</svg>`;
  lastRig = '';
}
// the leader's field moves into the other half; the first cards of a lead move it most
const lead = () => { if (!G.teams.length) return 0; const d = G.teams[0].cards.length - G.teams[1].cards.length; return -Math.sign(d) * 58 * (1 - Math.pow(.68, Math.abs(d))) * U; };

// ---------- type that is set, not flowed ----------
const setLine = (e, l) => { e.style.fontSize = l.fs.toFixed(1) + 'px'; e.style.fontStretch = l.wd.toFixed(1) + '%'; };
// one width (100); one line if it is big enough, else two lines balanced by the largest common size
function headLines(h) {
  const ws = h.toUpperCase().trim().split(/\s+/), Wd = 360 * U, one = oneLine(ws.join(' '), Wd, 52 * U, 100, 100); if (ws.length < 2 || one.fs >= 36 * U) return [one];
  let best = null; for (let i = 1; i < ws.length; i++) { const a = oneLine(ws.slice(0, i).join(' '), Wd, 34 * U, 100, 100), b = oneLine(ws.slice(i).join(' '), Wd, 34 * U, 100, 100), fs = Math.min(a.fs, b.fs), sc = fs * 1000 - Math.abs(a.s.length - b.s.length); if (!best || sc > best.sc) best = { sc, fs, ls: [a, b] }; }
  return best.ls.map(l => ({ ...l, fs: best.fs }));
}
function headline(seat) {
  const h = $('[data-f="hint"]', seat).textContent, st = seat.dataset.state, calm = st === 'idle' || st === 'stealing' || st === 'window' || (st === 'rival' && G.active?.st !== 'window'), key = [h, calm, W, H].join('|'), box = $('.head', seat);
  if (box.dataset.k !== key) {
    box.dataset.k = key; box.innerHTML = calm ? '' : htmlLines(headLines(h));
    if (!still.matches && !calm) box.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 140 });
  }
  const nm = $('[data-f="name"]', seat), nk = nm.textContent + W; if (nm.dataset.k !== nk) { nm.dataset.k = nk; setLine(nm, oneLine(nm.textContent.toUpperCase(), 300 * U, 38 * U, 100, 100)); }
}
const heads = () => { if (G.teams.length) G.seats.forEach(headline); };
function menuType(root) {
  if (!root.firstChild) return;
  root.querySelectorAll('[data-input]').forEach(i => { const v = (i.value || i.placeholder).toUpperCase(), hat = /[À-ž]/.test(v); setLine(i, oneLine(v, (W - 170 * U) * .985, (hat ? 162 : i.dataset.input === 'n0' ? 214 : 200) * U)); i.style.paddingTop = hat ? 24 * U + 'px' : ''; });
  root.querySelectorAll('.yn').forEach(e => setLine(e, oneLine(e.textContent, 366 * U, 150 * U, 50, 130)));
  const go = $('.deal span', root); setLine(go, oneLine(go.textContent.toUpperCase(), 290 * U, 150 * U, 50, 130));
}

// ---------- reveal and verdicts ----------
const BACK = `<svg class="art" viewBox="0 0 100 140" aria-hidden="true"><path d="M0 0h100v140H0z" fill="${PAPER}"/><path d="M5 5h90v130H5z" fill="none" stroke="#1D1A17" stroke-opacity=".2" stroke-width=".6"/></svg>
  <div class="dsc"><i class="trk"></i><i class="lvl"></i><svg class="gl" viewBox="0 0 100 100"><g class="q"><path d="M22 36C22 12 78 10 78 37C78 56 58 54 58 69H40C40 47 58 49 58 37C58 27 41 27 41 36zM40 75h18v18H40z"/></g><path class="gp" d="M30 18L86 50L30 82z"/><path class="ga" d="M22 20h20v60H22zM58 20h20v60H58z"/></svg></div>`;
const jag = (seed, up) => { const p = tear(seed, 100, 9, 5, -9).map(q => `${q[0]}% ${(50 + q[1]).toFixed(1)}%`); return `polygon(${up ? '0 0,100% 0,' + p.reverse().join(',') : p.join(',') + ',100% 100%,0 100%'})`; };
function tornCard(card, song, team) {
  const r = team ? 180 : 0, L = G.L, b = L.bin; card.classList.add('gone');
  for (const up of [1, 0]) {
    const e = document.createElement('div'); e.className = 'torn abs'; e.innerHTML = `<div style="clip-path:${jag(song.t, up)}">${faceSVG(song)}</div>`; G.play.append(e);
    const x = card._x - L.cw / 2, y = card._y - L.ch / 2, s = (up ? -1 : 1) * (r ? -1 : 1), tx = b.x - L.cw / 2, ty = b.y - L.ch / 2;
    e.animate([{ transform: `translate(${x}px,${y}px) rotate(${r}deg)` }, { transform: `translate(${x - s * 16}px,${y + s * 26}px) rotate(${r + s * 10}deg)`, offset: .3, easing: 'cubic-bezier(.5,0,.8,.6)' }, { transform: `translate(${tx + s * 6}px,${ty + s * 8}px) rotate(${r + s * 70}deg) scale(.55)` }], { duration: still.matches ? 10 : 820, fill: 'forwards', easing: 'cubic-bezier(.2,1,.4,1)' });
    later(1650, () => e.remove());
  }
}
function closeReveal() {
  if (rv.hidden) return;
  rv.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, fill: 'forwards' }); later(210, () => { rv.hidden = true; rv.innerHTML = ''; rv.getAnimations().forEach(a => a.cancel()); });
}

export default {
  id: 'pw-woodtype', name: 'Poster War: Wood Type', verdictMs: 1800,
  layout(w, h) {
    W = w; H = h; U = Math.min(w / 1180, h / 820); setScale(U); document.documentElement.style.setProperty('--u', U + 'px');
    const cw = 123 * U, ch = 172.2 * U, y = ch / 2 + 12 * U, tray = ch + 35 * U, tw = 44 * U, r = { x0: 16 * U, x1: w - 16 * U, h: ch + 24 * U };
    return {
      cw, ch, tw, spine: cw * .35, gap: cw * .07, rows: [{ y: h - y, ...r }, { y, ...r }], deck: { x: w / 2, y: h / 2, r: 90 },
      bin: { x: w - 60 * U, y: h / 2 + 56 * U, w: 64 * U, h: 64 * U }, bank: { x: 60 * U, y: h / 2 + 56 * U, r: 38 * U },
      trays: [{ x: w - 42 * U, y: h - tray, w: 520 * U, align: 'end' }, { x: 42 * U, y: tray, w: 520 * U, align: 'end' }],
      loose: [{ x: w / 2, y: h / 2 + 113 * U }, { x: w / 2, y: h / 2 - 113 * U }],
      bankPos: (i, n) => ({ x: (60 + (n > 1 ? (i / (n - 1) - .5) * Math.min(26, n * 6) : 0)) * U, y: h / 2 + 56 * U }),
    };
  },
  backHTML: () => BACK, faceHTML: s => faceSVG(s) + stripSVG(s),
  tokenHTML: () => `<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="46" class="own"/><circle cx="50" cy="50" r="36" fill="none" stroke="${PAPER}" stroke-width="3"/></svg>`,
  deckHTML: () => `<i class="under"></i><i class="under"></i><div class="bk">${BACK}</div>`,
  binHTML: () => '<b>Bin</b><svg viewBox="0 0 100 100"><path d="M22 22L78 78M78 22L22 78" stroke-width="9" fill="none"/></svg><b>Bin</b>', bankHTML: () => '<b>Bank</b><b>Bank</b>',
  gapHTML: '<i></i>', markHTML: '<div class="strip"><span>Stolen?</span></div>',
  seatHTML: () => `<div class="left"><div class="head" aria-hidden="true"></div><span class="vh" data-f="hint"></span><div class="sub" data-f="sub"></div></div>
    <div class="who"><b data-f="name"></b><span><b data-f="score"></b>/<b data-f="target"></b></span></div>
    <div class="btns"><div class="cnt" data-f="count"></div><button class="b sk" type="button" data-act="skip">Skip</button><button class="b pl" type="button" data-act="play"><svg viewBox="0 0 40 40"><path class="gp" d="M9 4L35 20L9 36z"/><path class="ga" d="M7 4h10v32H7zM23 4h10v32H23z"/></svg><span data-f="playLabel"></span></button><button class="b fl" type="button" data-act="flip">Flip</button>
      <button class="b ps" type="button" data-act="pass">Let it flip</button><button class="b st" type="button" data-act="steal" data-f="stealLabel"></button></div>`,
  menuHTML: () => `<div class="mn"><div class="top"><svg class="tb" preserveAspectRatio="none" viewBox="0 0 1180 384"><defs><linearGradient id="mg0" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${FIELD[0][0]}"/><stop offset="1" stop-color="${FIELD[0][1]}"/></linearGradient><linearGradient id="mg1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${FIELD[1][0]}"/><stop offset="1" stop-color="${FIELD[1][1]}"/></linearGradient></defs>
      <path d="M0 0H1180V177H730V195H0z" fill="url(#mg0)"/><path d="M0 203H730V185H1180V384H0z" fill="url(#mg1)"/></svg>
      <label><input data-input="n0" maxlength="16" spellcheck="false" autocomplete="off" aria-label="Team on this side" placeholder="Team 1"></label><label><input data-input="n1" maxlength="16" spellcheck="false" autocomplete="off" aria-label="Team on the far side" placeholder="Team 2"></label><em>This side</em><em>Far side</em></div>
    <div class="low"><section class="gen"><div data-cats></div></section>
      <section class="yrs"><div class="yn y-a" data-f="y0"></div><div class="yn y-b" data-f="y1"></div><div data-years></div><p data-f="status"></p></section>
      <section class="go"><h3>Difficulty</h3><div class="op" data-opts="diff"></div><h3>Cards to win</h3><div class="op big" data-opts="target"></div><button type="button" class="deal" data-act="deal"><span data-f="go"></span></button><div class="two"><button type="button" class="mb" data-act="resume">Resume</button><button type="button" class="mb" data-act="more">More</button></div></section>
      <section class="more" data-more hidden><div class="lk"><h3>Look</h3><div class="op" data-looks></div></div><div class="lk"><h3>Legacy</h3><div class="op" data-legacy></div></div><div><h3>Clip length</h3><div class="op" data-opts="clip"></div></div><div><h3>Clip starts</h3><div class="op" data-opts="start"></div></div><div><h3>Tokens each</h3><div class="op" data-opts="tokens"></div></div><div><h3>Steal price</h3><div class="op" data-opts="price"></div></div><div><h3>Steal window</h3><div class="op" data-opts="window"></div></div><div><h3>Controls</h3><div class="op" data-opts="controls"></div></div><div><h3>Sounds</h3><div class="op" data-opts="sound"></div></div>
        <div class="row"><button type="button" class="mb" data-act="tidal" data-f="tidalBtn"></button><button type="button" class="mb" data-act="fullscreen">Full screen</button><button type="button" class="mb" data-act="dev">Developer</button><p><span data-f="account"></span></p></div></section></div></div>`,
  menuSync(root, m) { const n = root.querySelectorAll('[data-cat]:not([hidden])').length; $('[data-cats]', root).dataset.size = n > 13 ? 's' : n > 7 ? 'm' : 'l'; menuType(root); $('[data-act="dev"]', root).setAttribute('aria-pressed', m.set.dev); },
  winHTML(i) {
    const w = i.winner, btn = '<button class="b" type="button" data-act="tomenu">Menu</button><button class="b fl" type="button" data-act="again">Rematch</button>';
    if (w < 0) return [0, 1].map(t => `<div class="wd" data-team="${t}">${htmlLines(setType('Draw', W * .62, 190 * U, { lines: 1 }))}<p>${esc(i.teams[t].name)}: ${i.teams[t].cards} cards. ${esc(i.note)}</p>${t ? '' : `<div class="wb">${btn}</div>`}</div>`).join('');
    const T = i.teams[w], O = i.teams[1 - w], list = T.songs.slice(0, 15), n = list.length > 10 ? 3 : 2;
    return `<div class="ws" data-team="${w}"><div class="wt">${htmlLines(setType(T.name, W - 48 * U, 270 * U, { lines: 2, lo: 50, hi: 150 }))}</div><div class="wl" style="grid-template-columns:repeat(${n},1fr);grid-template-rows:repeat(${Math.ceil(list.length / n)},auto)">${list.map(s => `<p><b>${s.y}</b><span>${esc(shortArtist(s.a).split(' & ')[0])} <i>${esc(shortTitle(s.t))}</i></span></p>`).join('')}</div>
      <div class="wf"><div class="wh"><b>Wins</b><span>${T.cards} of ${i.target} cards${i.note ? '. ' + esc(i.note) : ''}</span></div><div class="wb">${btn}</div></div></div><div class="wo" data-team="${1 - w}"><b>${esc(O.name)}</b><span>${O.cards} of ${i.target} cards</span></div>`;
  },
  menuButtonHTML: 'Menu',
  mount(scene, g) {
    G = g; rig = document.createElement('div'); rig.className = 'rig'; scene.append(rig); nextPalette();
    rv = document.createElement('div'); rv.id = 'rv'; rv.hidden = true; g.root.append(rv);
    document.fonts?.load('900 40px Anybody', 'Aő1').then(() => document.fonts.ready).then(() => {
      forget(); g.root.querySelectorAll('.head,[data-f="name"]').forEach(e => { e.dataset.k = ''; }); heads(); menuType($('#menu'));
      for (const s of [...g.teams.flatMap(t => t.cards), ...g.bin]) $('.fc', s.el).innerHTML = faceSVG(s) + stripSVG(s);
    }).catch(() => {});
  },
  onResize() { buildScene(); heads(); menuType($('#menu')); goal = lead(); },
  frame({ dt }) {
    const target = flood || goal, n = Math.max(1, Math.round(dt / .008)), h = dt / n; for (let i = 0; i < n; i++) { vel += ((target - pos) * 190 - vel * 13) * h; pos += vel * h; }
    if (!flood) pos = clamp(pos, -96 * U, 96 * U);
    const s = `translate3d(0,${pos.toFixed(1)}px,0)`; if (s !== lastRig) rig.style.transform = lastRig = s;
    const a = G.active; if (a) { if (a !== lvlOf) { lvlOf = a; lvl = a.el.querySelector('.lvl'); lastLvl = -1; } const p = Math.round(G.progress * 500) / 500; if (p !== lastLvl && lvl) { lastLvl = p; lvl.style.transform = `scaleX(${p})`; } }
    if (G.active?.st === 'window' && G.arming == null) { const c = Math.ceil(G.windowLeft || 0); if (c !== lastTick && c > 0) { lastTick = c; snd.tick(c <= 2); } }
  },
  async reveal({ card, song, team, wait }) {
    const run = G.run, fs = H * .32 / .68, y = oneLine(String(song.y), W * .95, fs, 50, 150), a = oneLine(shortArtist(song.a).toUpperCase(), W * .9, H * .05, 50, 150), t = oneLine(shortTitle(song.t).toUpperCase(), W * .9, H * .03, 100, 100);
    const year = r => `<text x="${W / 2}" y="${H * .75 + y.fs * .34}" text-anchor="middle" font-size="${y.fs.toFixed(1)}" style="font-stretch:${y.wd.toFixed(1)}%"${r ? ` transform="rotate(180 ${W / 2} ${H / 2})"` : ''}>${song.y}</text>`;
    const by = H * .515 + a.fs * .68, ty = by + 12 * U + t.fs * .68, lines = r => `<g${r ? ` transform="rotate(180 ${W / 2} ${H / 2})"` : ''}><text x="${W / 2}" y="${by.toFixed(1)}" text-anchor="middle" font-size="${a.fs.toFixed(1)}" style="font-stretch:${a.wd.toFixed(1)}%">${esc(a.s)}</text><text x="${W / 2}" y="${ty.toFixed(1)}" text-anchor="middle" font-size="${t.fs.toFixed(1)}" style="font-stretch:100%">${esc(t.s)}</text></g>`;
    rv.innerHTML = `<div class="ink" style="background:linear-gradient(160deg,${FIELD[team][0]},${FIELD[team][1]})"></div><svg class="mm" viewBox="0 0 ${W} ${H}" style="visibility:hidden" fill="${PAPER}">${lines(0)}${lines(1)}</svg><svg class="yy" viewBox="0 0 ${W} ${H}" style="visibility:hidden"><defs>${inkTile('yk', PAPER)}</defs><g fill="url(#yk)">${year(0)}${year(1)}</g></svg>`;
    rv.hidden = false; rv.style.opacity = ''; rv.getAnimations().forEach(x => x.cancel()); $('.ink', rv).animate([{ opacity: 0 }, { opacity: 1 }], { duration: 140 }); await wait(150); if (run !== G.run) return;
    card.classList.add('flip'); const m = $('.mm', rv), yy = $('.yy', rv); m.style.visibility = ''; if (!still.matches) m.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160 }); await wait(1350); if (run !== G.run) return;
    yy.style.visibility = ''; snd.year(); if (!still.matches) yy.animate([{ scale: 1.12, opacity: 0 }, { scale: .985, opacity: 1, offset: .6 }, { scale: 1 }], { duration: 240, easing: 'cubic-bezier(.3,0,.3,1)' }); await wait(1900);
  },
  on: {
    refresh(_, g) { if (!G || !g.teams.length) return; heads(); goal = lead(); for (const k of g.tokens) k.el.classList.toggle('taped', !!g.steal?.toks.includes(k)); g.root.dataset.st = g.active?.st || 'none'; },
    press: () => snd.press(), draw: () => snd.draw(), grab: () => snd.grab(), place: () => snd.place(), token: () => snd.token(), arm: () => snd.arm(),
    window() { lastTick = 0; },
    steal() { snd.steal(); },
    skip({ card }) { card.classList.add('binned'); snd.skip(); },
    verdict(v) {
      closeReveal(); snd[v.kind]();
      if (v.kind === 'wrong') later(420, () => tornCard(v.card, v.song, v.team));
      else { const w = v.kind === 'correct' ? v.team : v.by; vel = (w ? 1 : -1) * 1100 * U; }
    },
    settled({ winner, card }, g) {
      if (winner == null) { card.classList.add('binned', 'gone'); later(540, () => card.classList.remove('gone')); return; }
      if (winner === g.turn && card.classList.contains('good') && !still.matches) { const z = card.style.zIndex; card.style.zIndex = 140; card.animate([{ scale: 1 }, { scale: 1.22 }, { scale: 1 }], { duration: 480, easing: 'ease-in-out' }); later(500, () => { card.style.zIndex = z; }); }
      vel += (winner ? 1 : -1) * 500 * U; snd.place();
    },
    win(i) { snd.win(); flood = i.winner < 0 ? 0 : (i.winner ? 1 : -1) * (H / 2 + 120 * U); i.root.dataset.winner = i.winner; if (!still.matches) i.root.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 400 }); },
    reset(_, g) { flood = 0; pos = vel = 0; rv.hidden = true; g.play.querySelectorAll('.torn').forEach(e => e.remove()); nextPalette(); },
    start: () => snd.draw(), menu: () => menuType($('#menu')),
  },
};
