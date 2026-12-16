// Poster War, two inks: paper, a red-orange field below, a blue field above. Where they overlap is the dark overprint band, and that band is the border.
import './skin.css';
import { tr } from '../../core/lang.js';
import { esc, clamp } from '../../core/engine.js';
import { setType, oneLine, htmlLines, forget } from './type.js';
import { INK, MIX, PAPER, setPalette, faceSVG, stripSVG, sticker, shortTitle, shortArtist, tear } from './art.js';
import { pickPalette } from '../pw-palettes.js';
import { pwBandLayout, createBand, createTornPile } from '../pw-band.js';
import { snd } from './sound.js';

let G = null, U = 1, W = 1180, H = 820, rv, tape, bandUI = null, bandGeom = null, pos = 0, vel = 0, goal = 0, flood = 0, grow = 0, lastTick = 0, lastRig = '', fieldEls = null, palIdx = -1;
const pile = createTornPile(4);
const $ = (s, r = G.root) => r.querySelector(s), later = (ms, f) => { const run = G.run; setTimeout(() => { if (run === G.run) f(); }, ms); };
const still = matchMedia('(prefers-reduced-motion:reduce)');
const HB = 64, EX = 120, MAXG = 16; // half height of the overprint band at rest, reach of the drawn fields, most the band grows (all in u)
function nextPalette() {
  const { idx, p } = pickPalette(palIdx); palIdx = idx; setPalette(p);
  const st = document.documentElement.style;
  st.setProperty('--red', p.ink[0]); st.setProperty('--blue', p.ink[1]); st.setProperty('--mix', p.mix);
  st.setProperty('--table-bg', p.mix);
  st.setProperty('--fr-dim', p.pale[0]); st.setProperty('--fb-dim', p.pale[1]);
  G?.syncBg?.(p.mix);
  if (G) {
    const dk = $('#deck .bk'); if (dk) dk.innerHTML = backMarkup();
    const tp = $('#menu .top .tb'); if (tp) { const ps = tp.querySelectorAll('path'); if (ps.length >= 3) { ps[0].setAttribute('fill', p.ink[1]); ps[1].setAttribute('fill', p.ink[0]); ps[2].setAttribute('fill', p.mix); } }
  }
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
  const st = seat.dataset.state, quiet = st === 'rival' && G.active?.st !== 'window' && seat.dataset.alarm !== 'now', h = quiet ? $('[data-f="sub"]', seat).textContent : $('[data-f="hint"]', seat).textContent, calm = quiet || st === 'idle' || st === 'stealing' || st === 'window', key = [h, calm, W, H].join('|'), box = $('.head', seat);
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
const backMarkup = () => `<svg class="art" viewBox="0 0 100 140" aria-hidden="true"><path d="M0 0h100v140H0z" fill="${PAPER}"/><path d="M4 4h92v132H4z" fill="${MIX}"/></svg><svg class="gl" viewBox="0 0 100 100" aria-hidden="true"><g class="q"><path d="M26 36C26 14 74 12 74 37C74 54 57 52 57 66H42C42 46 57 48 57 37C57 28 43 28 43 36zM42 72h15v15H42z"/></g><path class="gp" d="M36 22L78 50L36 78z"/><path class="ga" d="M32 22h14v56H32zM54 22h14v56H54z"/></svg>`;
const jag = (seed, up) => { const p = tear(seed, 100, 9, 5, -9).map(q => `${q[0]}% ${(50 + q[1]).toFixed(1)}%`); return `polygon(${up ? '0 0,100% 0,' + p.reverse().join(',') : p.join(',') + ',100% 100%,0 100%'})`; };
function tornCard(card, song, team) {
  pile.tearIntoBin(G, card, song, team, s => [jag(s.t, 1), jag(s.t, 0)], faceSVG, still.matches);
}
function closeSheet() {
  if (rv.hidden) return; rv.animate([{ opacity: 1 }, { opacity: 0 }], { duration: still.matches ? 10 : 200, fill: 'forwards' }); later(205, () => { rv.hidden = true; rv.innerHTML = ''; });
}

export default {
  id: 'pw-riso', name: 'Poster War: Two Inks', verdictMs: 1800,
  layout(w, h, safe) {
    W = w; H = h;
    const res = pwBandLayout(w, h, safe, { spine: .44 });
    U = res.U; bandGeom = res.band;
    document.documentElement.style.setProperty('--u', U + 'px');
    return res.layout;
  },
  afterLayout(g) { if (bandUI && bandGeom) bandUI.layout(bandGeom); pile.relayout(g); },
  backHTML: () => backMarkup(), faceHTML: s => faceSVG(s) + stripSVG(s), tokenHTML: () => sticker,
  deckHTML: () => `<i class="under u2"></i><i class="under u1"></i><div class="bk">${backMarkup()}</div>`,
  binHTML: () => '<b class="u">Bin</b><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 4L16 16M16 4L4 16"/></svg><b>Bin</b>', bankHTML: () => '<b class="u">Bank</b><b>Bank</b>',
  gapHTML: '<i></i>', markHTML: '<div class="strip"><span>Stolen?</span></div>',
  seatHTML: () => `<div class="left"><div class="head" aria-hidden="true"></div><span class="vh" data-f="hint"></span><div class="sub" data-f="sub"></div></div>
    <div class="who"><b data-f="name"></b><span><b data-f="score"></b>/<b data-f="target"></b></span></div>
    <div class="btns"><div class="cnt" data-f="count"></div><button class="b sk" type="button" data-act="skip">Skip</button><button class="b pl" type="button" data-act="play"><svg viewBox="0 0 40 40"><path class="gp" d="M9 4L35 20L9 36z"/><path class="ga" d="M7 4h10v32H7zM23 4h10v32H23z"/></svg><span data-f="playLabel"></span></button><button class="b fl" type="button" data-act="flip">Flip</button>
      <button class="b ps" type="button" data-act="pass">Let it flip</button><button class="b st" type="button" data-act="steal" data-f="stealLabel"></button></div>`,
  menuHTML: () => `<div class="mn"><div class="top"><svg class="tb" preserveAspectRatio="none" viewBox="0 0 1180 384"><path d="M0 0H1180V384H0z" fill="${INK[1]}"/><path d="M0 0H1180V196H0z" fill="${INK[0]}"/><path d="M0 178H1180V196H0z" fill="${MIX}"/></svg>
      <label><input data-input="n0" maxlength="16" spellcheck="false" autocomplete="off" aria-label="Team on this side" placeholder="Team 1"></label><label><input data-input="n1" maxlength="16" spellcheck="false" autocomplete="off" aria-label="Team on the far side" placeholder="Team 2"></label><em>This side</em><em>Far side</em></div>
    <div class="low"><section class="gen"><div data-cats></div></section>
      <section class="yrs"><div class="yn y-a" data-f="y0"></div><div class="yn y-b" data-f="y1"></div><div data-years></div><p data-f="status"></p></section>
      <section class="go"><h3>Difficulty</h3><div class="op" data-opts="diff"></div><h3>Cards to win</h3><div class="op big" data-opts="target"></div><button type="button" class="deal" data-act="deal"><span data-f="go"></span></button><div class="two"><button type="button" class="mb" data-act="resume">Resume</button><button type="button" class="mb" data-act="more">Settings</button></div></section>
      <section class="more" data-more hidden><div><h3>Clip length</h3><div class="op" data-opts="clip"></div></div><div><h3>Clip starts</h3><div class="op" data-opts="start"></div></div><div><h3>Tokens each</h3><div class="op" data-opts="tokens"></div></div><div><h3>Steal price</h3><div class="op" data-opts="price"></div></div><div><h3>Steal window</h3><div class="op" data-opts="window"></div></div><div><h3>Controls</h3><div class="op" data-opts="controls"></div></div><div><h3>Sounds</h3><div class="op" data-opts="sound"></div></div><div class="lk"><h3>Look</h3><div class="op" data-looks></div></div><div class="lk"><h3>Legacy</h3><div class="op" data-legacy></div></div>
        <div class="row"><button type="button" class="mb" data-act="tidal" data-f="tidalBtn"></button><button type="button" class="mb" data-act="fullscreen">Full screen</button><button type="button" class="mb" data-act="dev">Developer</button><p><span data-f="account"></span></p></div></section></div></div>`,
  menuSync(root, m) { const n = root.querySelectorAll('[data-cat]:not([hidden])').length; $('[data-cats]', root).dataset.size = n > 13 ? 's' : n > 7 ? 'm' : 'l'; menuType(root); $('[data-act="dev"]', root).setAttribute('aria-pressed', m.set.dev); },
  winHTML(i) {
    const w = i.winner, btn = '<button class="b" type="button" data-act="tomenu">Menu</button><button class="b fl" type="button" data-act="again">Rematch</button>';
    if (w < 0) return [0, 1].map(t => `<div class="wd" data-team="${t}">${htmlLines(setType(tr('A draw'), W * .62, 190 * U, { lines: 1 }))}<p>${esc(i.teams[t].name)}: ${tr('{n} cards.', { n: i.teams[t].cards })} ${esc(i.note)}</p>${t ? '' : `<div class="wb">${btn}</div>`}</div>`).join('');
    const T = i.teams[w], O = i.teams[1 - w], list = T.songs.slice(0, 15), n = list.length > 10 ? 3 : 2;
    return `<div class="ws" data-team="${w}"><div class="wt">${htmlLines(setType(T.name, W - 48 * U, 270 * U, { lines: 2, lo: 50, hi: 150 }))}</div><div class="wl" style="grid-template-columns:repeat(${n},1fr);grid-template-rows:repeat(${Math.ceil(list.length / n)},auto)">${list.map(s => `<p data-song><b>${s.y}</b><span>${esc(s.a.split(' & ')[0])} <i>${esc(shortTitle(s.t))}</i></span></p>`).join('')}</div>
      <div class="wf"><div class="wh"><b>Wins</b><span>${tr('{n} of {m} cards', { n: T.cards, m: i.target })}${i.note ? '. ' + esc(i.note) : ''}</span></div><div class="wb">${btn}</div></div></div><div class="wo" data-team="${1 - w}"><b>${esc(O.name)}</b><span>${tr('{n} of {m} cards', { n: O.cards, m: i.target })}</span></div>`;
  },
  menuButtonHTML: 'Menu',
  mount(scene, g) {
    G = g; bandUI = createBand(g); nextPalette(); buildScene(scene);
    rv = document.createElement('div'); rv.id = 'rv'; rv.hidden = true; tape = document.createElement('div'); tape.id = 'tape'; tape.hidden = true; tape.innerHTML = '<div><b>Stolen</b><b class="u">Stolen</b></div>'; g.root.append(rv, tape);
    if (bandGeom) bandUI.layout(bandGeom);
    document.fonts?.load('900 40px Anybody', 'Aő1').then(() => document.fonts.ready).then(() => {
      forget(); g.root.querySelectorAll('.head,[data-f="name"]').forEach(e => { e.dataset.k = ''; }); heads(); menuType($('#menu'));
      for (const s of [...g.teams.flatMap(t => t.cards), ...g.bin]) $('.fc', s.el).innerHTML = faceSVG(s) + stripSVG(s);
    }).catch(() => {});
  },
  onResize() { buildScene(G.root.querySelector('#scene')); if (bandUI && bandGeom) bandUI.layout(bandGeom); pile.relayout(G); heads(); menuType($('#menu')); goal = lead(); },
  frame({ dt }) {
    const win = G.active?.st === 'window', tgt = flood || goal, n = Math.max(1, Math.round(dt / .008)), h = dt / n;
    for (let i = 0; i < n; i++) { vel += ((tgt - pos) * 190 - vel * 13) * h; pos += vel * h; }
    if (!flood) pos = clamp(pos, -22 * U, 22 * U);
    // under pressure: while the steal window runs, the rival's ink creeps into the placing team's field
    const want = win ? (1 - (G.windowLeft || 0) / (G.set.window || 5)) * MAXG * U : 0; grow += (want - grow) * Math.min(1, dt * (win ? 6 : 9)); if (Math.abs(want - grow) < .1) grow = want;
    placeFields(win && G.turn === 0 ? grow : 0, win && G.turn === 1 ? grow : 0);
    bandUI?.frame(G);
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
    refresh(_, g) { if (!G || !g.teams.length) return; heads(); goal = lead(); for (const k of g.tokens) k.el.classList.toggle('taped', !!g.steal?.toks.includes(k)); g.root.dataset.st = g.active?.st || 'none'; bandUI?.sync(g); },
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
      if (winner == null) { card.classList.add('binned'); if (card.dataset.torn === '1') card.hidden = true; return; }
      if (winner === g.turn && card.classList.contains('good') && !still.matches) card.animate([{ scale: 1 }, { scale: 1.45 }, { scale: 1 }], { duration: 520, easing: 'ease-in-out' }); // stolen: the thief is also the next team up
      vel += (winner ? 1 : -1) * 600 * U; snd.place();
    },
    win(i) { snd.win(); flood = i.winner < 0 ? 0 : (i.winner ? 1 : -1) * (H / 2 + (HB + 130) * U); i.root.dataset.winner = i.winner; if (!still.matches) i.root.animate([{ transform: `translateY(${i.winner === 1 ? '-' : ''}104%)` }, { transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.2,.9,.2,1)' }); },
    reset(_, g) { flood = 0; pos = vel = 0; rv.hidden = true; tape.hidden = true; pile.clear(g); nextPalette(); },
    start: () => snd.draw(), menu: () => menuType($('#menu')),
  },
};
