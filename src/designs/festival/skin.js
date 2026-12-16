// Festival: an open-air festival seen from above, two crowds who live with the game. See ../CONTRACT.md
import './skin.css';
import { tr } from '../../core/lang.js';
import { esc, sfx } from '../../core/engine.js';
import { winJingle } from '../../core/jingle.js';
import { Crowd, TEAM } from './crowd.js';
import { ground, beams, fence, gate, star } from './ground.js';

let u = 1, crowd = null, E = {}, view = '', hoverAt = 0, sky = -1, fire = null;
const ROW = { bar: 72, gap: 6 }; // units: controls strip, space under the cards
const STAR = `<polygon points="${star(0, 0, 11, 5)}"/>`, BOLT = '<path d="M3 -12L-8 2H-1L-3 12L8 -2H1Z"/>';
const ring = c => `<svg class="ring ${c}" viewBox="0 0 100 100"><circle class="r0" cx="50" cy="50" r="46"/><circle class="r1" cx="50" cy="50" r="46" pathLength="1"/></svg>`;
const own = (g, t, x, y) => { const o = (g.L.W - 1180 * u) / 2; return t ? [(g.L.W - x - o) / u, (g.L.H - y) / u] : [(x - o) / u, y / u]; };
const year = n => `<b class="yr">${n}</b>`;

// ---------- sounds: a small festival PA ----------
const S = {
  press: () => { sfx.tone(210, .07, { type: 'triangle', vol: .22, slide: 150 }); sfx.noise(.03, { freq: 1400, vol: .1 }); },
  draw: () => { sfx.noise(.16, { freq: 900, slide: 2600, vol: .16, q: .8 }); sfx.tone(440, .08, { type: 'triangle', vol: .12, when: .06 }); },
  place: () => { sfx.noise(.05, { freq: 420, vol: .35, filter: 'lowpass' }); sfx.tone(330, .09, { type: 'triangle', vol: .16 }); sfx.tone(494, .1, { type: 'triangle', vol: .14, when: .06 }); },
  hands: (n, v = .12, w = 0) => { for (let i = 0; i < n; i++) sfx.noise(.03, { freq: 1300 + Math.random() * 900, q: 1.5, vol: v * (.5 + Math.random() * .5), when: w + i * .055 + Math.random() * .04 }); },
  cheer: (v = .3, d = 1.3) => { sfx.noise(d, { freq: 900, slide: 1500, q: .7, vol: v, attack: .12 }); for (let i = 0; i < 6; i++) sfx.tone(430 + Math.random() * 260, .4 + Math.random() * .4, { type: 'triangle', vol: .035, when: i * .07, slide: 700 + Math.random() * 400, attack: .06 }); S.hands(14, .1, .15); },
  aww: () => { for (let i = 0; i < 5; i++) sfx.tone(330 + i * 24, .75, { type: 'triangle', vol: .06, slide: 180 + i * 14, attack: .08, when: i * .02 }); sfx.noise(.7, { freq: 700, slide: 300, q: 1, vol: .12, attack: .1 }); },
  laugh: (w = .1) => { for (let k = 0; k < 3; k++) for (let i = 0; i < 5; i++) sfx.tone(520 - i * 34 + k * 90, .09, { type: 'triangle', vol: .07, when: w + k * .05 + i * .13, slide: 400 + k * 80 }); },
  brass: (notes, w = 0, d = .16, v = .09) => notes.forEach((n, i) => { for (const m of [1, 1.005, 2]) sfx.tone(n * m, d * (i === notes.length - 1 ? 3 : 1), { type: 'sawtooth', vol: m === 2 ? v * .3 : v * .6, when: w + i * d, attack: .012 }); }),
  roll: d => { const n = Math.floor(d / .042); for (let i = 0; i < n; i++) sfx.noise(.05, { freq: 260, q: .7, vol: .06 + .2 * i / n, when: i * .042, filter: 'lowpass' }); },
  boom: () => { sfx.tone(120, .4, { vol: .5, slide: 42 }); sfx.noise(.5, { freq: 5200, q: .5, vol: .16, filter: 'highpass' }); },
};

// ---------- the world reacts ----------
function setView(g) {
  const v = E.menu.hidden ? 'play' : 'menu'; if (v === view) return; view = v; crowd.view = v; g.root.classList.toggle('in-menu', v === 'menu');
  if (v === 'menu') { crowd.look = [null, null]; crowd.mood(0, 'stand', { rnd: .5, speed: 0 }); crowd.mood(1, 'stand', { rnd: .5, speed: 0 }); } else moods(g);
}
function moods(g) {
  if (view !== 'play' || !g.teams.length) return; const a = g.active;
  for (const t of [0, 1]) for (const ch of crowd.ch[t]) ch.away = !!g.steal && g.steal.by === t && (ch.i === 0 || ch.i === 3) ? 1 : 0;
  if (g.phase === 'over') return;
  if (!a) { crowd.mood(g.turn, 'stand'); crowd.mood(1 - g.turn, 'sit', { rnd: .5 }); return; }
  if (a.st === 'revealed') { if (!a.result) { crowd.mood(0, 'hush', { speed: 0, rnd: .06 }); crowd.mood(1, 'hush', { speed: 0, rnd: .06 }); } return; }
  const t = a.team ?? g.turn, e = 1 - t, tense = a.st === 'window' || g.steal;
  crowd.mood(t, tense ? 'nervous' : a.drag ? 'lean' : a.au === 'playing' ? 'groove' : 'stand', { speed: .0005 });
  const rs = g.seats[e].dataset.state; crowd.mood(e, rs === 'rival' || rs === 'arming' || rs === 'stealing' ? 'scheme' : 'watch');
}
function resize(g) {
  const { W, H, rowTop } = g.L; E.ground.innerHTML = ground(W, H, u, rowTop) + beams(W, H, u, rowTop); E.gate.innerHTML = gate(W, H, u); E.beams = E.ground.querySelector('.beams');
  E.fences.innerHTML = [0, 1].map(t => fence(W, u, t, TEAM[t])).join(''); crowd.resize(W, H, u, rowTop - 14 * u);
}
const sneaks = () => [0, 1].forEach(t => document.documentElement.style.setProperty('--sneak' + t, `url(${crowd.sneak(t)})`));

export default {
  id: 'festival', name: 'Festival', verdictMs: 2300, menuButtonHTML: '<span>Menu</span>',
  layout(W, H) {
    u = Math.min(W / 1180, H / 820); document.documentElement.style.fontSize = u * 10 + 'px';
    const cw = 100 * u, ch = 138 * u, y = H - (ROW.bar + ROW.gap) * u - ch / 2, X = W / 2, Y = H / 2, side = X - 590 * u;
    return { cw, ch, tw: 42 * u, gap: 9 * u, spine: 48 * u, rowTop: y - ch / 2, rows: [{ y, x0: 16 * u, x1: W - 16 * u, h: ch + 12 * u }, { y: H - y, x0: 16 * u, x1: W - 16 * u, h: ch + 12 * u }],
      deck: { x: X, y: Y }, bank: { x: X - 388 * u, y: Y, r: 55 * u }, bin: { x: X + 388 * u, y: Y, w: 124 * u, h: 146 * u }, loose: [{ x: X + 212 * u, y: Y }, { x: X - 212 * u, y: Y }],
      trays: [{ x: side + 42 * u, y: H - 37 * u, w: 196 * u }, { x: W - side - 42 * u, y: 37 * u, w: 196 * u }] };
  },

  // ---------- cards and things on the table ----------
  backHTML: () => `<div class="pass"><i class="slot"></i><div class="pr">${ring('cr')}<svg class="ic" viewBox="-20 -20 40 40"><path class="i-play" d="M-7 -12L13 0L-7 12Z"/><path class="i-pause" d="M-10 -11h7v22h-7zM3 -11h7v22h-7z"/></svg></div><span>Stage pass</span></div>`,
  faceHTML: s => `<div class="flag"><i class="hem"></i>${year(s.y)}<div class="tx"><b>${esc(s.a)}</b><span>${esc(s.t)}</span></div><i class="pat"></i></div><i class="clip"></i><i class="clip c2"></i>`,
  tokenHTML: () => `<svg viewBox="-24 -24 48 48"><circle class="t-s" cy="2.5" r="21"/><circle class="t-b" r="21"/><circle class="t-r" r="16.5"/><g class="t-0">${STAR}</g><g class="t-1">${BOLT}</g><circle class="t-n" r="6"/></svg>`,
  deckHTML: () => `<div class="pass p3"></div><div class="pass p2"></div><div class="pass top"><b data-f="deck"></b><svg viewBox="-20 -20 40 40"><polygon points="${star(0, 0, 19, 12, 12)}"/><path class="nt" d="M-4 -10L8 -13V5M-4 -10V8"/><circle class="nh" cx="-7.500" cy="8" r="4"/><circle class="nh" cx="4.500" cy="5" r="4"/></svg><b class="up" data-f="deck"></b></div>`,
  binHTML: () => '<div class="crate"><i></i></div><b>Bin</b><b class="up">Bin</b>',
  bankHTML: () => '<div class="stall"></div>',
  zoneHTML: () => '<i class="rope"></i>', gapHTML: '<i class="pin"><svg viewBox="-12 -12 24 24"><path d="M0 8L-9 -3H-3.500V-9H3.500V-3H9Z"/></svg></i><i class="ln"></i>',
  markHTML: '<i class="bar l"></i><i class="who"></i><i class="bar r"></i>',

  seatHTML: t => `<div class="ban"><i class="pole"></i><i class="pole p2"></i><div class="cloth"><b class="nm" data-f="name"></b><span class="sc"><b data-f="score"></b><small>/<span data-f="target"></span></small></span></div></div>
    <div class="say"><b data-f="hint"></b><span data-f="sub"></span></div>
    <div class="acts"><button type="button" class="sg wood" data-act="skip">Skip</button><button type="button" class="sg blue" data-act="play" data-f="playLabel"></button><button type="button" class="sg main" data-act="flip">Flip</button>
      <button type="button" class="sg wood pass-b" data-act="pass">Let it flip <span class="cd" data-f="count"></span></button><button type="button" class="sg main st" data-act="steal" data-f="stealLabel"></button></div>`,

  winHTML(i) {
    const w = i.winner, side = t => `<div class="wh" data-team="${t}"><div class="wp"><b class="c${t}">${i.teams[t].cards}</b><h1>${w < 0 ? tr('It is a draw') : tr(/s$/i.test(i.teams[w].name) ? '{o} win!' : '{o} wins!', { o: esc(i.teams[w].name) })}</h1><b class="c${1 - t}">${i.teams[1 - t].cards}</b></div>
      ${w === t ? ['', ' f2'].map(c => `<div class="wf${c}"><i><svg viewBox="-12 -12 24 24">${t ? BOLT : STAR}</svg></i></div>`).join('') : ''}<div class="wb"><button type="button" class="sg wood" data-act="tomenu">Menu</button><button type="button" class="sg main" data-act="again">Rematch</button></div></div>`;
    return side(0) + side(1);
  },

  // ---------- menu: the entrance gate ----------
  menuHTML: () => `<div class="mg"><i class="post"></i><i class="post r"></i>
    <header class="sign"><h1>Throwback</h1></header>
    <label class="mn n0"><input data-input="n0" maxlength="16" aria-label="First team" autocomplete="off" spellcheck="false"></label><label class="mn n1"><input data-input="n1" maxlength="16" aria-label="Second team" autocomplete="off" spellcheck="false"></label>
    <section class="board"><div class="front">
      <div class="lineup" data-cats></div>
      <div class="yrs"><div class="yl"><b data-f="y0"></b><span data-f="status"></span><b data-f="y1"></b></div><div data-years></div></div>
      <div class="two"><div><h2>Songs</h2><div class="opts" data-opts="diff"></div></div><div><h2>Cards to win</h2><div class="opts" data-opts="target"></div></div></div></div>
      <div class="more" data-more hidden><div class="grid">
        <div><h2>Clip length</h2><div class="opts" data-opts="clip"></div></div><div><h2>Clip starts</h2><div class="opts" data-opts="start"></div></div>
        <div><h2>Tokens each</h2><div class="opts" data-opts="tokens"></div></div><div><h2>Price of a steal</h2><div class="opts" data-opts="price"></div></div>
        <div><h2>Time to steal</h2><div class="opts" data-opts="window"></div></div><div><h2>Controls</h2><div class="opts" data-opts="controls"></div></div>
        <div><h2>Sound effects</h2><div class="opts" data-opts="sound"></div></div><div class="lk"><h2>Look</h2><div class="opts" data-looks></div></div><div class="lk"><h2>Legacy</h2><div class="opts" data-legacy></div></div></div>
        <div class="xt"><button type="button" data-act="tidal" data-f="tidalBtn"></button><button type="button" data-act="fullscreen">Full screen</button><button type="button" data-act="dev">Developer</button></div><p data-f="account"></p></div></section>
    <footer><button type="button" class="sg wood" data-act="more">Settings</button><button type="button" class="sg main" data-act="deal" data-f="go"></button><button type="button" class="sg blue" data-act="resume">Resume</button></footer></div>`,

  menuSync(root, m) { root.querySelector('.lineup').classList.toggle('few', m.cats.length < 10); root.querySelector('.lineup').classList.toggle('many', root.querySelectorAll('[data-cat]:not([hidden])').length > 18); root.querySelector('[data-act=dev]').setAttribute('aria-pressed', !!m.set.dev); },
  mount(scene, g) {
    scene.innerHTML = `<div id="gate"></div><div id="ground"></div><div id="stage"><i class="sp s0"></i><i class="sp s1"></i><i class="sp s2"></i><i class="sp s3"></i>${ring('sr')}</div><canvas id="crowd"></canvas><i class="shade" data-team="0"></i><i class="shade" data-team="1"></i><div id="fences"></div>`;
    const hl = document.createElement('div'); hl.id = 'hl'; hl.innerHTML = [0, 1].map(t => `<div class="hs" data-team="${t}"><div class="hb"><div class="ht"><b></b><span></span></div><div class="hy"><i></i><em></em></div></div></div>`).join(''); g.root.append(hl);
    const q = s => scene.querySelector(s); E = { gate: q('#gate'), ground: q('#ground'), fences: q('#fences'), sp: [...scene.querySelectorAll('.sp')], sr: q('.sr .r1'), menu: g.root.querySelector('#menu'), hl };
    crowd = new Crowd(q('#crowd')); resize(g); sneaks();
  },
  onResize(g) { resize(g); },

  frame({ dt, playing, progress, level, beat, g }) {
    setView(g); const a = g.active;
    if (a?.el !== E.cardEl) { E.cardEl = a?.el; E.cr = a?.el.querySelector('.cr .r1'); }
    const off = (1 - progress).toFixed(4), st = a?.st === 'window' ? (1 - g.windowLeft / g.set.window).toFixed(4) : off;
    if (off !== E.off) { E.off = off; if (E.cr) E.cr.style.strokeDashoffset = off; } if (st !== E.so) { E.so = st; E.sr.style.strokeDashoffset = st; }
    if (view === 'play') {
      const el = a && a.st !== 'revealed' && a.team != null ? a.el : null; for (const t of [0, 1]) crowd.look[t] = el ? own(g, t, el._x, el._y) : null;
      for (let i = 0; i < 4; i++) E.sp[i].style.scale = playing ? (1 + beat * .13).toFixed(3) : '1';
      E.beams.style.opacity = ((.12 + Math.max(0, sky) * .13) * (playing ? .75 + beat * .5 : .8)).toFixed(3);
    }
    crowd.step(dt, beat, level, playing); crowd.draw(dt);
  },

  async reveal({ card, song, g, wait }) {
    const run = g.run, hl = E.hl; card.classList.add('noyear'); S.roll(1.05); g.root.classList.add('rev'); await wait(220); if (run !== g.run) return;
    hl.style.setProperty('--tl', Math.max(song.a.length, song.t.length * .9) > 26 ? .78 : 1);
    hl.querySelectorAll('.hs').forEach(e => { e.querySelector('b').textContent = song.a; e.querySelector('span').textContent = song.t; e.querySelector('em').textContent = song.y; });
    hl.className = 'on'; card.classList.add('flip'); sfx.noise(.25, { freq: 500, slide: 1800, vol: .2, q: .6 }); await wait(1350); if (run !== g.run) return;
    hl.className = 'on yr'; hl.dataset.dec = Math.floor(song.y / 10) * 10; card.classList.remove('noyear'); S.boom(); await wait(800);
  },

  on: {
    press({ act }) { S.press(); if (act === 'deal') { crowd.mood(0, 'cheer', { speed: 0 }); crowd.mood(1, 'cheer', { speed: 0 }); } else if (view === 'menu') for (const t of [0, 1]) { crowd.mood(t, 'cheer', { speed: 0, rnd: .2, pick: ch => (Math.random() < .4 ? 'cheer' : 'stand') }); clearTimeout(E.mt); E.mt = setTimeout(() => view === 'menu' && [0, 1].forEach(k => crowd.mood(k, 'stand')), 900); } },
    refresh(d, g) {
      setView(g); if (!g.teams.length) return; const a = g.active, n = Math.max(...g.teams.map(t => t.cards.length)) / g.target, k = g.phase === 'over' ? 4 : n < .3 ? 0 : n < .5 ? 1 : n < .7 ? 2 : n < .9 ? 3 : 4;
      if (k !== sky) { sky = k; g.root.dataset.sky = k; } g.root.classList.toggle('win-open', a?.st === 'window'); g.root.classList.toggle('drawn', !!a); g.root.classList.toggle('scheming', g.seats.some(s => ['rival', 'arming', 'stealing'].includes(s.dataset.state)));
      const by = g.steal?.by ?? g.arming ?? (a?.team != null ? 1 - a.team : 1); g.root.style.setProperty('--sneak', `var(--sneak${by})`); g.root.dataset.by = by;
      if (g.arming == null) clearInterval(E.tk); moods(g);
    },
    draw: S.draw, take: () => sfx.tone(392, .08, { type: 'triangle', vol: .14 }), grab: (d, g) => { sfx.noise(.05, { freq: 1800, vol: .08 }); moods(g); },
    hover(h) { const n = performance.now(); if (n - hoverAt > 90) { hoverAt = n; sfx.tone(h.kind === 'tok' ? 260 : 520, .035, { type: 'triangle', vol: .07 }); } },
    place: S.place, window() { let n = 0; clearInterval(E.tk); const f = () => { if (!E.menu.hidden) return; sfx.tone(n++ % 2 ? 740 : 880, .06, { type: 'square', vol: .06 }); }; f(); E.tk = setInterval(f, 1000); },
    arm: () => S.brass([196, 185], 0, .1, .08), unsteal: S.press, steal() { clearInterval(E.tk); S.brass([233, 220, 208], 0, .11, .1); S.hands(5, .1, .1); },
    skip: S.aww, token: () => { sfx.tone(1180, .07, { type: 'triangle', vol: .13 }); sfx.tone(1560, .09, { type: 'triangle', vol: .1, when: .05 }); },
    reveal() { clearInterval(E.tk); },
    verdict({ kind, team, by, paid, card }, g) {
      E.hl.classList.add('ver');
      const e = 1 - team, [x] = own(g, team, card._x, card._y), o = { x, speed: .0009, rnd: .12 };
      if (kind === 'correct') { crowd.mood(team, 'cheer', o); crowd.mood(e, paid ? 'lament' : 'polite', { rnd: .3, pick: c => (paid || c.a.st % 2 ? 'lament' : 'polite') }); crowd.confetti(team); S.brass([392, 494, 587, 784], 0, .1); S.cheer(); }
      else if (kind === 'stolen') { crowd.mood(by, 'cheer', { pick: c => (c.i % 2 ? 'laugh' : 'cheer') }); crowd.mood(team, 'lament', o); crowd.confetti(by, 50); S.brass([330, 311, 294, 262], 0, .13); S.laugh(.35); }
      else { crowd.mood(team, 'lament', o); crowd.mood(e, paid ? 'lament' : 'laugh', { pick: c => (paid ? 'lament' : c.a.st === 3 ? 'polite' : 'laugh') }); S.aww(); if (!paid) S.laugh(.5); }
    },
    settled(d, g) { E.hl.className = 'off'; g.root.classList.remove('rev'); S.hands(3, .08); },
    win({ winner }, g) {
      E.hl.className = ''; for (const t of [0, 1]) crowd.mood(t, winner < 0 || t === winner ? 'wild' : 'polite', { rnd: .4 }); if (winner >= 0) crowd.confetti(winner, 90);
      winJingle((f, w, d, v) => { for (const k of [1, 1.005]) sfx.tone(f * k, d, { type: 'sawtooth', vol: .055 * v, when: w, attack: .012 }); }, (w, v) => S.hands(3, .12 * v, w)); S.cheer(.35, 2.4); setTimeout(() => g.phase === 'over' && E.menu.hidden && S.cheer(.35, 2.4), 5200); clearInterval(fire); let n = 0; const c = winner < 0 ? null : TEAM[winner];
      const go = () => { if (g.phase !== 'over' || !E.menu.hidden) return clearInterval(fire); const L = g.L; crowd.shell(L.W / 2 + (n % 2 ? 1 : -1) * (330 + Math.random() * 190) * u, L.H / 2 + (Math.random() - .5) * 130 * u, c ? (n % 3 ? c.m : c.l) : TEAM[n % 2].m); if (n < 14) { sfx.tone(90, .25, { vol: .22, slide: 40 }); sfx.noise(.5, { freq: 3000, q: .4, vol: .07, when: .05 }); } if (n % 7 === 6 && winner >= 0) crowd.confetti(winner, 40); n++; };
      go(); fire = setInterval(go, 620);
    },
    reset(d, g) { clearInterval(fire); clearInterval(E.tk); E.hl.className = ''; g.root.classList.remove('rev'); crowd.parts = []; crowd.shells = []; },
    start() { S.cheer(.18, .9); },
  },
};
