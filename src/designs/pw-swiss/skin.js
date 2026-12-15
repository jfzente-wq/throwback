// Poster War, Swiss: two flat fields of colour and one straight diagonal that the score tilts and slides.
import './skin.css';
import { esc, clamp } from '../../core/engine.js';
import { fit, forget } from './type.js';
import { INK, setPalette, faceSVG, stripSVG, shortTitle, shortArtist, BACK, sticker } from './art.js';
import { pickPalette } from '../pw-palettes.js';
import { snd } from './sound.js';

let G = null, U = 1, W = 1180, H = 820, rig, rv, rr = null, tape, pie = null, pos = 0, vel = 0, ang = 3, av = 0, goal = 0, agoal = 3, lastRig = '', lastP = -1, lastTick = 0, palIdx = -1;
const $ = (s, r = G.root) => r.querySelector(s), later = (ms, f) => { const run = G.run; setTimeout(() => { if (run === G.run) f(); }, ms); };
const still = matchMedia('(prefers-reduced-motion:reduce)');
function nextPalette() {
  const { idx, p } = pickPalette(palIdx); palIdx = idx; setPalette(p);
  const st = document.documentElement.style;
  st.setProperty('--red', p.swiss[0]); st.setProperty('--blue', p.swiss[1]); st.setProperty('--yel', p.swissAcc);
  st.setProperty('--fr-dim', p.swissDim[0]); st.setProperty('--fb-dim', p.swissDim[1]);
  st.backgroundColor = p.swiss[0]; const tm = document.querySelector('meta[name="theme-color"]'); if (tm) tm.content = p.swiss[0];
  if (rig) buildScene();
  if (G) { const tp = $('#menu .top .tb'); if (tp) { const ps = tp.querySelectorAll('path'); if (ps.length >= 2) { ps[0].setAttribute('fill', p.swiss[1]); ps[1].setAttribute('fill', p.swiss[0]); } } }
}

// ---------- the two fields: red below the line, blue above, one straight edge ----------
const fieldHTML = () => `<div class="fb" style="left:${-W}px;width:${3 * W}px;top:${H / 2 - 2 * H}px;height:${2 * H}px"></div>`;
function buildScene() { rig.innerHTML = fieldHTML(); lastRig = ''; }
// the leader's colour gives ground to the other half; the tilt steepens with the lead
function aim() {
  if (!G?.teams.length) return;
  const d = G.teams[0].cards.length - G.teams[1].cards.length, n = Math.abs(d);
  // the slide is limited so the line never reaches the seats' text and buttons
  agoal = 3 + Math.min(n, 6) * .33; const t = Math.tan(agoal * Math.PI / 180), lim = Math.max(0, H / 2 - 332 * U - (W / 2 - 28 * U) * t);
  goal = -Math.sign(d) * Math.min(48 * U * (1 - Math.pow(.68, n)), lim);
  if (still.matches) { pos = goal; ang = agoal; vel = av = 0; }
}

// ---------- type fitted once, never per frame ----------
function menuType(root) {
  if (!root?.firstChild) return;
  root.querySelectorAll('[data-input]').forEach(i => { const v = i.value || i.placeholder; i.style.fontSize = fit(v, W - 180 * U, (i.dataset.input === 'n0' ? 150 : 136) * U, 800, -.035).toFixed(1) + 'px'; });
}

// ---------- reveal and verdicts ----------
const jag = (up) => up ? 'polygon(0 0,100% 0,100% 38%,0 62%)' : 'polygon(0 62%,100% 38%,100% 100%,0 100%)';
function cutCard(card, song, team) { // the wrong card is cut in two along one straight diagonal and falls apart
  const r = team ? 180 : 0, L = G.L, b = L.bin; card.classList.add('gone');
  for (const up of [1, 0]) {
    const e = document.createElement('div'); e.className = 'torn abs'; e.innerHTML = `<div style="clip-path:${jag(up)}">${faceSVG(song)}</div>`; G.play.append(e);
    const x = card._x - L.cw / 2, y = card._y - L.ch / 2, s = (up ? -1 : 1) * (r ? -1 : 1), tx = b.x - L.cw / 2, ty = b.y - L.ch / 2;
    if (still.matches) { later(700, () => e.remove()); continue; }
    e.animate([{ transform: `translate(${x}px,${y}px) rotate(${r}deg)` }, { transform: `translate(${x - s * 14}px,${y + s * 22}px) rotate(${r + s * 6}deg)`, offset: .35 }, { transform: `translate(${tx + s * 4}px,${ty + s * 6}px) rotate(${r + s * 40}deg) scale(.5)` }], { duration: 760, fill: 'forwards', easing: 'cubic-bezier(.3,0,.2,1)' });
    later(1500, () => e.remove());
  }
}
function closeReveal() {
  if (rv.hidden) return; const y = $('.ry', rv);
  if (!still.matches) { y?.animate([{ transform: 'none' }, { transform: 'translateX(-105%)' }], { duration: 200, easing: 'cubic-bezier(.5,0,.8,.4)', fill: 'forwards' }); rv.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 180, delay: 40, fill: 'forwards' }); }
  later(still.matches ? 0 : 230, () => { rv.hidden = true; rv.innerHTML = ''; rr = null; rv.getAnimations().forEach(a => a.cancel()); });
}

export default {
  id: 'pw-swiss', name: 'Poster War: Swiss', verdictMs: 1800,
  layout(w, h) {
    W = w; H = h; U = Math.min(w / 1180, h / 820); const st = document.documentElement.style; st.fontSize = 10 * U + 'px'; st.setProperty('--dk', 124 * U + 'px');
    const cw = 123 * U, ch = 172.2 * U, y = ch / 2 + 12 * U, tray = ch + 35 * U, r = { x0: 16 * U, x1: w - 16 * U, h: ch + 24 * U };
    return {
      cw, ch, tw: 44 * U, spine: cw * .5, gap: cw * .07, rows: [{ y: h - y, ...r }, { y, ...r }], deck: { x: w / 2, y: h / 2, r: 0 },
      bin: { x: w - 70 * U, y: h / 2, w: 100 * U, h: 124 * U }, bank: { x: 70 * U, y: h / 2, r: 56 * U },
      trays: [{ x: w - 42 * U, y: h - tray, w: 520 * U, align: 'end' }, { x: 42 * U, y: tray, w: 520 * U, align: 'end' }],
      loose: [{ x: w / 2, y: h / 2 + 138 * U }, { x: w / 2, y: h / 2 - 138 * U }],
      bankPos: (i, n) => ({ x: (70 + (n > 1 ? (i / (n - 1) - .5) * Math.min(48, n * 10) : 0)) * U, y: h / 2 }),
    };
  },
  backHTML: () => BACK, faceHTML: s => faceSVG(s) + stripSVG(s), tokenHTML: () => sticker,
  deckHTML: () => '<div class="pie"></div><div class="hole"><div class="dk"><b class="qm">?</b><svg class="dir" viewBox="0 0 40 34"><path d="M20 34L0 0H40z"/></svg></div></div>',
  binHTML: () => '<b class="lb u">Bin</b><svg viewBox="0 0 100 80" aria-hidden="true"><path d="M30 20L70 60M70 20L30 60"/></svg><b class="lb">Bin</b>', bankHTML: () => '<b class="lb u">Bank</b><b class="lb">Bank</b>',
  gapHTML: '<i></i>', markHTML: '<div class="strip"><span>Stolen?</span></div>',
  seatHTML: () => `<div class="left"><div data-f="hint"></div><div class="sub" data-f="sub"></div><div class="who"><i></i><b data-f="name"></b><span><b data-f="score"></b>/<b data-f="target"></b></span></div></div>
    <div class="btns"><div class="cnt" data-f="count"></div><button class="b sk" type="button" data-act="skip">Skip</button><button class="b pl" type="button" data-act="play"><span data-f="playLabel"></span></button><button class="b fl main" type="button" data-act="flip">Flip</button>
      <button class="b ps" type="button" data-act="pass">Let it flip</button><button class="b st" type="button" data-act="steal" data-f="stealLabel"></button></div>`,
  menuHTML: () => `<div class="mn"><div class="top"><svg class="tb" preserveAspectRatio="none" viewBox="0 0 1180 384"><path d="M0 0H1180V384H0z" fill="${INK[1]}"/><path d="M0 0H1180V148L0 232z" fill="${INK[0]}"/></svg>
      <label><input data-input="n0" maxlength="16" spellcheck="false" autocomplete="off" aria-label="Team on this side" placeholder="Team 1"></label><label><input data-input="n1" maxlength="16" spellcheck="false" autocomplete="off" aria-label="Team on the far side" placeholder="Team 2"></label><em>This side</em><em>Far side</em></div>
    <div class="low"><section class="gen"><div data-cats></div></section>
      <section class="yrs"><div class="yn y-a" data-f="y0"></div><div class="yn y-b" data-f="y1"></div><div data-years></div><p data-f="status"></p></section>
      <section class="go"><h3>Difficulty</h3><div class="op" data-opts="diff"></div><h3>Cards to win</h3><div class="op big" data-opts="target"></div><button type="button" class="deal" data-act="deal"><span data-f="go"></span></button><div class="two"><button type="button" class="mb" data-act="resume">Resume</button><button type="button" class="mb" data-act="more">More</button></div></section>
      <section class="more" data-more hidden><div><h3>Clip length</h3><div class="op" data-opts="clip"></div></div><div><h3>Clip starts</h3><div class="op" data-opts="start"></div></div><div><h3>Tokens each</h3><div class="op" data-opts="tokens"></div></div><div><h3>Steal price</h3><div class="op" data-opts="price"></div></div><div><h3>Steal window</h3><div class="op" data-opts="window"></div></div><div><h3>Controls</h3><div class="op" data-opts="controls"></div></div><div><h3>Sounds</h3><div class="op" data-opts="sound"></div></div><div class="lk"><h3>Look</h3><div class="op" data-looks></div></div><div class="lk"><h3>Legacy</h3><div class="op" data-legacy></div></div>
        <div class="row"><button type="button" class="mb" data-act="tidal" data-f="tidalBtn"></button><button type="button" class="mb" data-act="fullscreen">Full screen</button><button type="button" class="mb" data-act="dev">Developer</button><p><span data-f="account"></span></p></div></section></div></div>`,
  menuSync(root, m) { const n = root.querySelectorAll('[data-cat]:not([hidden])').length; $('[data-cats]', root).dataset.size = n > 13 ? 's' : n > 7 ? 'm' : 'l'; menuType(root); $('[data-act="dev"]', root).setAttribute('aria-pressed', m.set.dev); },
  winHTML(i) {
    const w = i.winner, btn = '<button class="b" type="button" data-act="tomenu">Menu</button><button class="b main" type="button" data-act="again">Rematch</button>';
    if (w < 0) return [0, 1].map(t => `<div class="wd" data-team="${t}"><b class="big" style="font-size:${fit('Draw', W - 60 * U, 230 * U).toFixed(1)}px">Draw</b><p>${esc(i.teams[t].name)}: ${i.teams[t].cards} cards. ${esc(i.note)}</p>${t ? '' : `<div class="wb">${btn}</div>`}</div>`).join('');
    const T = i.teams[w], O = i.teams[1 - w], list = T.songs.slice(0, 15), n = list.length > 10 ? 3 : 2;
    return `<div class="ws" data-team="${w}"><div class="wt" style="font-size:${fit(T.name, W - 56 * U, 190 * U, 800, -.04).toFixed(1)}px">${esc(T.name)}</div><div class="wl" style="grid-template-columns:repeat(${n},1fr);grid-template-rows:repeat(${Math.ceil(list.length / n)},auto)">${list.map(s => `<p><b>${s.y}</b><span>${esc(shortArtist(s.a))} <i>${esc(shortTitle(s.t))}</i></span></p>`).join('')}</div>
      <div class="wf"><div class="wh"><b>Wins</b><span>${T.cards} of ${i.target} cards${i.note ? '. ' + esc(i.note) : ''}</span></div><div class="wb">${btn}</div></div></div><div class="wo" data-team="${1 - w}"><b>${esc(O.name)}</b><span>${O.cards} of ${i.target} cards</span></div>`;
  },
  menuButtonHTML: 'Menu',
  mount(scene, g) {
    G = g; rig = document.createElement('div'); rig.className = 'rig'; scene.append(rig); nextPalette();
    rv = document.createElement('div'); rv.id = 'rv'; rv.hidden = true; tape = document.createElement('div'); tape.id = 'tape'; tape.hidden = true; tape.innerHTML = '<div><b>Stolen?</b><b class="u">Stolen?</b></div>'; g.root.append(rv, tape);
    g.root.addEventListener('input', () => menuType($('#menu')));
    document.fonts?.load('800 40px "Inter Tight"', 'Aő1').then(() => document.fonts.ready).then(() => {
      forget(); menuType($('#menu'));
      for (const s of [...g.teams.flatMap(t => t.cards), ...g.bin]) $('.fc', s.el).innerHTML = faceSVG(s) + stripSVG(s);
    }).catch(() => {});
  },
  onResize() { buildScene(); menuType($('#menu')); aim(); },
  frame({ dt }) {
    const n = Math.max(1, Math.round(dt / .008)), h = dt / n;
    if (!still.matches) for (let i = 0; i < n; i++) { vel += ((goal - pos) * 120 - vel * 16) * h; pos += vel * h; av += ((agoal - ang) * 120 - av * 16) * h; ang += av * h; }
    const s = `translate3d(0,${pos.toFixed(1)}px,0) rotate(${ang.toFixed(2)}deg)`; if (s !== lastRig) { rig.style.transform = lastRig = s; if (rr) rr.style.transform = s; }
    pie ||= $('#deck .pie'); const a = G.active, win = a?.st === 'window';
    const p = Math.round((win ? clamp((G.windowLeft || 0) / (G.set.window || 5), 0, 1) : a ? G.progress || 0 : 0) * 300) / 300; if (p !== lastP) { lastP = p; pie?.style.setProperty('--p', p); }
    if (win && G.arming == null) { const c = Math.ceil(G.windowLeft || 0); if (c !== lastTick && c > 0) { lastTick = c; snd.tick(c <= 2); } }
  },
  async reveal({ card, song, team, wait }) {
    const run = G.run, y = String(song.y), fs = fit(y, W - 56 * U, 450 * U, 800, -.03), cap = fs * .73;
    const half = t => `<div class="rh" data-team="${t}"><div class="ra"><b>${esc(shortArtist(song.a))}</b><span>${esc(shortTitle(song.t))}</span></div><div class="ry" style="font-size:${fs.toFixed(1)}px;bottom:${(-cap * .1).toFixed(1)}px;visibility:hidden">${y}</div></div>`;
    rv.innerHTML = `<div class="rr" style="transform:${lastRig}">${fieldHTML()}</div>${half(0)}${half(1)}`; rr = $('.rr', rv); rv.hidden = false; rv.getAnimations().forEach(a => a.cancel());
    if (!still.matches) rv.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 140 });
    snd.flash(); await wait(still.matches ? 900 : 1350); if (run !== G.run) return;
    card.classList.add('flip'); rv.querySelectorAll('.ry').forEach(e => { e.style.visibility = ''; if (!still.matches) e.animate([{ transform: 'translateX(105%)' }, { transform: 'none' }], { duration: 360, easing: 'cubic-bezier(.15,.9,.2,1)' }); });
    snd.year(); await wait(still.matches ? 1400 : 1900);
  },
  on: {
    refresh(_, g) { if (!G || !g.teams.length) return; aim(); g.root.dataset.st = g.active?.st || 'none'; g.seats.forEach(s => { const h = $('[data-f="hint"]', s); h.dataset.n = h.textContent.length > 24 ? 'l' : ''; }); },
    press: () => snd.press(), draw: () => snd.draw(), grab: () => snd.grab(), hover: () => snd.hover(), place: () => snd.place(), token: () => snd.token(), arm: () => snd.arm(),
    window() { lastTick = 0; },
    steal(d) {
      snd.steal(); if (still.matches) return; tape.hidden = false; const b = tape.firstChild, at = 'translate(-50%,-50%) rotate(-8deg)';
      b.animate([{ transform: at + ' translateX(-110%)' }, { transform: at, offset: .25 }, { transform: at, offset: .7 }, { transform: at + ' translateX(110%)' }], { duration: 760, easing: 'cubic-bezier(.2,.8,.3,1)' }).onfinish = () => { tape.hidden = true; };
    },
    skip({ card }) { card.classList.add('binned'); snd.skip(); },
    verdict(v) {
      closeReveal(); snd[v.kind]();
      if (v.kind === 'wrong') later(420, () => cutCard(v.card, v.song, v.team));
    },
    settled({ winner, card }) {
      if (winner == null) { card.classList.add('binned', 'gone'); later(540, () => card.classList.remove('gone')); return; }
      snd.place();
    },
    win(i) { snd.win(); i.root.dataset.winner = i.winner; if (!still.matches) i.root.animate([{ transform: `translateY(${i.winner === 1 ? '-' : ''}104%)` }, { transform: 'none' }], { duration: 380, easing: 'cubic-bezier(.2,.9,.2,1)' }); },
    reset(_, g) { pos = vel = av = 0; rv.hidden = true; rr = null; tape.hidden = true; g.play.querySelectorAll('.torn').forEach(e => e.remove()); nextPalette(); },
    start: () => snd.draw(), menu: () => menuType($('#menu')),
  },
};
