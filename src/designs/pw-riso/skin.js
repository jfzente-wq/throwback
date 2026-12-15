// Poster War, two inks: paper, a red-orange field below, a blue field above. Where they overlap is the dark overprint band, and that band is the border.
import './skin.css';
import { esc, clamp } from '../../core/engine.js';
import { setType, oneLine, htmlLines, forget } from './type.js';
import { INK, MIX, PAPER, setPalette, faceSVG, stripSVG, sticker, shortTitle, shortArtist, tear } from './art.js';
import { pickPalette } from '../pw-palettes.js';
import { snd } from './sound.js';

let G = null, U = 1, W = 1180, H = 820, rv, tape, pos = 0, vel = 0, goal = 0, flood = 0, grow = 0, lastTick = 0, lastRig = '', rg = null, lastRing = -1, fieldEls = null, palIdx = -1;
const $ = (s, r = G.root) => r.querySelector(s), later = (ms, f) => { const run = G.run; setTimeout(() => { if (run === G.run) f(); }, ms); };
const still = matchMedia('(prefers-reduced-motion:reduce)');
const HB = 50, EX = 120, MAXG = 16; // half height of the overprint band at rest, reach of the drawn fields, most the band grows (all in u)
function nextPalette() {
  const { idx, p } = pickPalette(palIdx); palIdx = idx; setPalette(p);
  const st = document.documentElement.style;
  st.setProperty('--red', p.ink[0]); st.setProperty('--blue', p.ink[1]); st.setProperty('--mix', p.mix);
  st.setProperty('--fr-dim', p.pale[0]); st.setProperty('--fb-dim', p.pale[1]);
  if (G) { const tp = $('#menu .top .tb'); if (tp) { const ps = tp.querySelectorAll('path'); if (ps.length >= 3) { ps[0].setAttribute('fill', p.ink[1]); ps[1].setAttribute('fill', p.ink[0]); ps[2].setAttribute('fill', p.mix); } } }
}

// ---------- the two fields and the band between them: three flat rectangles, moved only with transforms ----------
function buildScene(scene) {
  scene.querySelector('.rig')?.remove();
  const c = H / 2, hb = HB * U, ex = EX * U, e = document.createElement('div'); e.className = 'rig';
  e.innerHTML = `<i class="fb" style="top:${c + hb + ex - 2 * H}px;height:${2 * H}px"></i><i class="fr" style="top:${c - hb - ex}px;height:${2 * H}px"></i><i class="bd" style="top:${c - hb - ex}px;height:${2 * hb + 2 * ex}px"></i>`;
  scene.prepend(e); fieldEls = [...e.children]; lastRig = '';
}
function placeFields(gR, gB) {
  const hb = HB * U, ex = EX * U, k = `${pos.toFixed(1)}|${gR.toFixed(1)}|${gB.toFixed(1)}`; if (k === lastRig) return; lastRig = k;
  const [fb, fr, bd] = fieldEls; // fb: blue, its lower edge is the band's lower edge; fr: red, its upper edge is the band's upper edge
  fb.style.transform = `translate3d(0,${(-ex + pos + gB).toFixed(1)}px,0)`; fr.style.transform = `translate3d(0,${(ex + pos - gR).toFixed(1)}px,0)`;
  bd.style.transform = `translate3d(0,${(ex - gR + pos).toFixed(1)}px,0) scaleY(${((2 * hb + gR + gB) / (2 * hb + 2 * ex)).toFixed(4)})`;
}
// the leader's ink moves into the other half; the first cards of a lead move it most
const lead = () => { if (!G.teams.length) return 0; const d = G.teams[0].cards.length - G.teams[1].cards.length; return -Math.sign(d) * 22 * (1 - Math.pow(.68, Math.abs(d))) * U; };

// ---------- type that is set, not flowed ----------
const setLine = (e, l) => { e.style.fontSize = l.fs.toFixed(1) + 'px'; e.style.fontStretch = l.wd.toFixed(1) + '%'; };
function headline(seat) {
  const st = seat.dataset.state, quiet = st === 'rival' && G.active?.st !== 'window', h = quiet ? $('[data-f="sub"]', seat).textContent : $('[data-f="hint"]', seat).textContent, calm = quiet || st === 'idle' || st === 'stealing' || st === 'window', key = [h, calm, W, H].join('|'), box = $('.head', seat);
  if (box.dataset.k !== key) {
    box.dataset.k = key; box.innerHTML = calm ? `<span class="calm">${esc(h)}</span>` : htmlLines(setType(h, 450 * U, 56 * U, { lines: 2, lo: 100, hi: 100, max: 74 * U, even: true }));
    if (!still.matches && !calm) box.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 140 });
  }
  const nm = $('[data-f="name"]', seat), nk = nm.textContent + W; if (nm.dataset.k !== nk) { nm.dataset.k = nk; setLine(nm, oneLine(nm.textContent.toUpperCase(), 300 * U, 40 * U, 100, 100)); }
}
const heads = () => { if (G.teams.length) G.seats.forEach(headline); };
function menuType(root) {
  if (!root.firstChild) return;
  root.querySelectorAll('[data-input]').forEach(i => { const v = (i.value || i.placeholder).toUpperCase(), hat = /[À-ž]/.test(v); setLine(i, oneLine(v, (W - 170 * U) * .985, (hat ? 162 : i.dataset.input === 'n0' ? 214 : 200) * U)); i.style.paddingTop = hat ? 24 * U + 'px' : ''; });
  root.querySelectorAll('.yn').forEach(e => setLine(e, oneLine(e.textContent, 366 * U, 150 * U, 50, 130)));
  const go = $('.deal span', root); setLine(go, oneLine(go.textContent.toUpperCase(), 290 * U, 130 * U, 50, 130));
}

// ---------- card backs, reveal, verdicts ----------
const backMarkup = () => `<svg class="art" viewBox="0 0 100 140" aria-hidden="true"><path d="M0 0h100v140H0z" fill="${PAPER}"/><path d="M4 4h92v132H4z" fill="${MIX}"/><svg class="gl" viewBox="0 0 100 100" x="0" y="20" width="100" height="100"><path class="gp" d="M36 22L78 50L36 78z"/><path class="ga" d="M32 22h14v56H32zM54 22h14v56H54z"/></svg></svg>`;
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
function closeSheet() {
  if (rv.hidden) return; rv.animate([{ opacity: 1 }, { opacity: 0 }], { duration: still.matches ? 10 : 200, fill: 'forwards' }); later(205, () => { rv.hidden = true; rv.innerHTML = ''; });
}

export default {
  id: 'pw-riso', name: 'Poster War: Two Inks', verdictMs: 1800,
  layout(w, h) {
    W = w; H = h; U = Math.min(w / 1180, h / 820); document.documentElement.style.setProperty('--u', U + 'px');
    const cw = 123 * U, ch = 172.2 * U, y = ch / 2 + 12 * U, tray = ch + 35 * U, tw = 44 * U, r = { x0: 16 * U, x1: w - 16 * U, h: ch + 24 * U };
    return {
      cw, ch, tw, spine: cw * .44, gap: cw * .07, rows: [{ y: h - y, ...r }, { y, ...r }], deck: { x: w / 2, y: h / 2, r: 90 },
      bin: { x: w - 78 * U, y: h / 2, w: 96 * U, h: 92 * U }, bank: { x: 78 * U, y: h / 2, r: 50 * U },
      trays: [{ x: w - 42 * U, y: h - tray, w: 520 * U, align: 'end' }, { x: 42 * U, y: tray, w: 520 * U, align: 'end' }],
      loose: [{ x: w / 2, y: h / 2 + 146 * U }, { x: w / 2, y: h / 2 - 146 * U }],
      bankPos: (i, n) => ({ x: (78 + (n > 1 ? (i / (n - 1) - .5) * Math.min(32, n * 7) : 0)) * U, y: h / 2 }),
    };
  },
  backHTML: () => backMarkup(), faceHTML: s => faceSVG(s) + stripSVG(s), tokenHTML: () => sticker,
  deckHTML: () => `<svg class="dk" viewBox="-65 -65 130 130" aria-hidden="true"><circle r="58" fill="${PAPER}"/><circle r="47" fill="none" stroke="#E8DFCC" stroke-width="9"/><circle class="rg" r="47" fill="none" stroke-width="9" transform="rotate(-90)" stroke-dasharray="295.3" stroke-dashoffset="295.3"/><path class="pt" d="M-9 -58H9L0 -69z"/></svg>`,
  binHTML: () => '<b>Bin</b><svg viewBox="0 0 100 100"><path d="M18 30L30 18L50 38L70 18L82 30L62 50L82 70L70 82L50 62L30 82L18 70L38 50z"/></svg><b>Bin</b>', bankHTML: () => '<b>Bank</b><b>Bank</b>',
  gapHTML: '<i></i>', markHTML: '<div class="strip"><span>Stolen?</span></div>',
  seatHTML: () => `<div class="left"><div class="head" aria-hidden="true"></div><span class="vh" data-f="hint"></span><div class="sub" data-f="sub"></div></div>
    <div class="who"><b data-f="name"></b><span><b data-f="score"></b>/<b data-f="target"></b></span></div>
    <div class="btns"><div class="cnt" data-f="count"></div><button class="b sk" type="button" data-act="skip">Skip</button><button class="b pl" type="button" data-act="play"><svg viewBox="0 0 40 40"><path class="gp" d="M9 4L35 20L9 36z"/><path class="ga" d="M7 4h10v32H7zM23 4h10v32H23z"/></svg><span data-f="playLabel"></span></button><button class="b fl" type="button" data-act="flip">Flip</button>
      <button class="b ps" type="button" data-act="pass">Let it flip</button><button class="b st" type="button" data-act="steal" data-f="stealLabel"></button></div>`,
  menuHTML: () => `<div class="mn"><div class="top"><svg class="tb" preserveAspectRatio="none" viewBox="0 0 1180 384"><path d="M0 0H1180V384H0z" fill="${INK[1]}"/><path d="M0 0H1180V196H0z" fill="${INK[0]}"/><path d="M0 178H1180V196H0z" fill="${MIX}"/></svg>
      <label><input data-input="n0" maxlength="16" spellcheck="false" autocomplete="off" aria-label="Team on this side" placeholder="Team 1"></label><label><input data-input="n1" maxlength="16" spellcheck="false" autocomplete="off" aria-label="Team on the far side" placeholder="Team 2"></label><em>This side</em><em>Far side</em></div>
    <div class="low"><section class="gen"><div data-cats></div></section>
      <section class="yrs"><div class="yn y-a" data-f="y0"></div><div class="yn y-b" data-f="y1"></div><div data-years></div><p data-f="status"></p></section>
      <section class="go"><h3>Difficulty</h3><div class="op" data-opts="diff"></div><h3>Cards to win</h3><div class="op big" data-opts="target"></div><button type="button" class="deal" data-act="deal"><span data-f="go"></span></button><div class="two"><button type="button" class="mb" data-act="resume">Resume</button><button type="button" class="mb" data-act="more">More</button></div></section>
      <section class="more" data-more hidden><div><h3>Clip length</h3><div class="op" data-opts="clip"></div></div><div><h3>Clip starts</h3><div class="op" data-opts="start"></div></div><div><h3>Tokens each</h3><div class="op" data-opts="tokens"></div></div><div><h3>Steal price</h3><div class="op" data-opts="price"></div></div><div><h3>Steal window</h3><div class="op" data-opts="window"></div></div><div><h3>Controls</h3><div class="op" data-opts="controls"></div></div><div><h3>Sounds</h3><div class="op" data-opts="sound"></div></div><div class="lk"><h3>Look</h3><div class="op" data-looks></div></div><div class="lk"><h3>Legacy</h3><div class="op" data-legacy></div></div>
        <div class="row"><button type="button" class="mb" data-act="tidal" data-f="tidalBtn"></button><button type="button" class="mb" data-act="fullscreen">Full screen</button><button type="button" class="mb" data-act="dev">Developer</button><p><span data-f="account"></span></p></div></section></div></div>`,
  menuSync(root, m) { const n = root.querySelectorAll('[data-cat]:not([hidden])').length; $('[data-cats]', root).dataset.size = n > 13 ? 's' : n > 7 ? 'm' : 'l'; menuType(root); $('[data-act="dev"]', root).setAttribute('aria-pressed', m.set.dev); },
  winHTML(i) {
    const w = i.winner, btn = '<button class="b" type="button" data-act="tomenu">Menu</button><button class="b fl" type="button" data-act="again">Rematch</button>';
    if (w < 0) return [0, 1].map(t => `<div class="wd" data-team="${t}">${htmlLines(setType('Draw', W * .62, 190 * U, { lines: 1 }))}<p>${esc(i.teams[t].name)}: ${i.teams[t].cards} cards. ${esc(i.note)}</p>${t ? '' : `<div class="wb">${btn}</div>`}</div>`).join('');
    const T = i.teams[w], O = i.teams[1 - w], list = T.songs.slice(0, 15), n = list.length > 10 ? 3 : 2;
    return `<div class="ws" data-team="${w}"><div class="wt">${htmlLines(setType(T.name, W - 48 * U, 270 * U, { lines: 2, lo: 50, hi: 150 }))}</div><div class="wl" style="grid-template-columns:repeat(${n},1fr);grid-template-rows:repeat(${Math.ceil(list.length / n)},auto)">${list.map(s => `<p><b>${s.y}</b><span>${esc(s.a.split(' & ')[0])} <i>${esc(shortTitle(s.t))}</i></span></p>`).join('')}</div>
      <div class="wf"><div class="wh"><b>Wins</b><span>${T.cards} of ${i.target} cards${i.note ? '. ' + esc(i.note) : ''}</span></div><div class="wb">${btn}</div></div></div><div class="wo" data-team="${1 - w}"><b>${esc(O.name)}</b><span>${O.cards} of ${i.target} cards</span></div>`;
  },
  menuButtonHTML: 'Menu',
  mount(scene, g) {
    G = g; nextPalette(); buildScene(scene);
    rv = document.createElement('div'); rv.id = 'rv'; rv.hidden = true; tape = document.createElement('div'); tape.id = 'tape'; tape.hidden = true; tape.innerHTML = '<div><b>Stolen</b><b class="u">Stolen</b></div>'; g.root.append(rv, tape);
    document.fonts?.load('900 40px Anybody', 'Aő1').then(() => document.fonts.ready).then(() => {
      forget(); g.root.querySelectorAll('.head,[data-f="name"]').forEach(e => { e.dataset.k = ''; }); heads(); menuType($('#menu'));
      for (const s of [...g.teams.flatMap(t => t.cards), ...g.bin]) $('.fc', s.el).innerHTML = faceSVG(s) + stripSVG(s);
    }).catch(() => {});
  },
  onResize() { buildScene(G.root.querySelector('#scene')); heads(); menuType($('#menu')); goal = lead(); },
  frame({ dt }) {
    const win = G.active?.st === 'window', tgt = flood || goal, n = Math.max(1, Math.round(dt / .008)), h = dt / n;
    for (let i = 0; i < n; i++) { vel += ((tgt - pos) * 190 - vel * 13) * h; pos += vel * h; }
    if (!flood) pos = clamp(pos, -22 * U, 22 * U);
    // under pressure: while the steal window runs, the rival's ink creeps into the placing team's field
    const want = win ? (1 - (G.windowLeft || 0) / (G.set.window || 5)) * MAXG * U : 0; grow += (want - grow) * Math.min(1, dt * (win ? 6 : 9)); if (Math.abs(want - grow) < .1) grow = want;
    placeFields(win && G.turn === 0 ? grow : 0, win && G.turn === 1 ? grow : 0);
    if (!rg) rg = $('#deck .rg'); const p = G.active ? Math.round((G.progress || 0) * 300) / 300 : 0;
    if (rg && p !== lastRing) { lastRing = p; rg.style.strokeDashoffset = (295.3 * (1 - p)).toFixed(1); }
    if (win && G.arming == null) { const c = Math.ceil(G.windowLeft || 0); if (c !== lastTick && c > 0) { lastTick = c; snd.tick(c <= 2); } }
  },
  async reveal({ card, song, wait }) {
    const run = G.run, yl = oneLine(String(song.y), W * .92, H * .30 / .68, 50, 150), cx = W / 2, yb = H * .93, ar = oneLine(shortArtist(song.a).toUpperCase(), W * .6, 27 * U, 50, 110), ti = oneLine(shortTitle(song.t).toUpperCase(), W * .8, 40 * U, 50, 110);
    const tx = (x, y, fill, extra = '') => `<text x="${x}" y="${y}" text-anchor="middle" fill="${fill}" font-size="${yl.fs}" style="font-stretch:${yl.wd}%"${extra}>${song.y}</text>`, ly = yb - H * .02, line = (s, f, y) => `<text x="${cx}" y="${y}" text-anchor="middle" fill="${MIX}" font-size="${f.fs}" style="font-stretch:${f.wd}%">${esc(s)}</text>`;
    // red prints first, blue second (1.5 px off); once both are down the overlap is redrawn in the dark overprint colour
    const half = r => `<g${r ? ` transform="rotate(180 ${cx} ${H / 2})"` : ''}>${line(shortArtist(song.a).toUpperCase(), ar, H * .515 + ar.fs * .68)}${line(shortTitle(song.t).toUpperCase(), ti, H * .515 + ar.fs * 1.5 + ti.fs * .68)}
      <clipPath id="cp${r}">${tx(cx - 1, ly, '#000')}</clipPath><g class="yr" style="visibility:hidden">${tx(cx - 1, ly, INK[0])}</g><g class="yr" style="visibility:hidden">${tx(cx + 1, ly - 1.4, INK[1])}</g><g class="mx" style="visibility:hidden" clip-path="url(#cp${r})">${tx(cx + 1, ly - 1.4, MIX)}</g></g>`;
    rv.innerHTML = `<svg class="yy" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><path d="M0 0h${W}v${H}H0z" fill="${PAPER}"/>${half(0)}${half(1)}</svg>`;
    rv.hidden = false; rv.animate([{ opacity: 0 }, { opacity: 1 }], { duration: still.matches ? 10 : 110 }); snd.flash(); await wait(1350); if (run !== G.run) return;
    card.classList.add('flip'); const ys = [...rv.querySelectorAll('.yr')]; // [red, blue] per half: red slides in first, blue second, both lock into register
    const land = (e, from, d) => { e.style.visibility = ''; if (!still.matches) e.animate([{ transform: `translate(${from[0]}px,${from[1]}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: d, easing: 'cubic-bezier(.2,.9,.3,1)' }); };
    snd.slam(); ys.filter((_, i) => i % 2 === 0).forEach(e => land(e, [-70 * U, -26 * U], 260)); await wait(240); if (run !== G.run) return;
    ys.filter((_, i) => i % 2).forEach(e => land(e, [64 * U, 30 * U], 260)); await wait(280); if (run !== G.run) return; rv.querySelectorAll(".mx").forEach(e => { e.style.visibility = ""; }); snd.year(); await wait(1900);
  },
  on: {
    refresh(_, g) { if (!G || !g.teams.length) return; heads(); goal = lead(); for (const k of g.tokens) k.el.classList.toggle('taped', !!g.steal?.toks.includes(k)); g.root.dataset.st = g.active?.st || 'none'; },
    press: () => snd.press(), draw: () => snd.draw(), grab: () => snd.grab(), place: () => snd.place(), token: () => snd.token(), arm: () => snd.arm(),
    window() { lastTick = 0; },
    steal(d) {
      snd.steal(); if (still.matches) return; tape.hidden = false; const b = tape.firstChild; b.style.background = INK[d.by];
      const at = 'translate(-50%,-50%) rotate(-9deg)';
      b.animate([{ transform: at + ' translateX(-110%)' }, { transform: at, offset: .22 }, { transform: at + ' translateX(-1%)', offset: .72 }, { transform: at + ' translateX(110%)' }], { duration: 700, easing: 'cubic-bezier(.2,.9,.3,1)' }).onfinish = () => { tape.hidden = true; };
    },
    skip({ card }) { card.classList.add('binned'); snd.skip(); },
    verdict(v) {
      closeSheet(); snd[v.kind]();
      if (v.kind === 'wrong') later(520, () => tornCard(v.card, v.song, v.team));
      else { const w = v.kind === 'correct' ? v.team : v.by; vel = (w ? 1 : -1) * 1300 * U; }
    },
    settled({ winner, card }, g) {
      if (winner == null) { card.classList.add('binned', 'gone'); later(540, () => card.classList.remove('gone')); return; }
      if (winner === g.turn && card.classList.contains('good') && !still.matches) card.animate([{ scale: 1 }, { scale: 1.45 }, { scale: 1 }], { duration: 520, easing: 'ease-in-out' }); // stolen: the thief is also the next team up
      vel += (winner ? 1 : -1) * 600 * U; snd.place();
    },
    win(i) { snd.win(); flood = i.winner < 0 ? 0 : (i.winner ? 1 : -1) * (H / 2 + (HB + 130) * U); i.root.dataset.winner = i.winner; if (!still.matches) i.root.animate([{ transform: `translateY(${i.winner === 1 ? '-' : ''}104%)` }, { transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.2,.9,.2,1)' }); },
    reset(_, g) { flood = 0; pos = vel = 0; rv.hidden = true; tape.hidden = true; g.play.querySelectorAll('.torn').forEach(e => e.remove()); nextPalette(); },
    start: () => snd.draw(), menu: () => menuType($('#menu')),
  },
};
