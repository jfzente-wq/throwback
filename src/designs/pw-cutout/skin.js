// Poster War, cut paper: two big sheets, one scissor cut between them that the score pushes back and forth.
import './skin.css';
import { esc, clamp } from '../../core/engine.js';
import { setType, oneLine, htmlLines, forget } from './type.js';
import { INK, MUTE, BLACK, setPalette, faceSVG, stripSVG, sticker, shortTitle, rng } from './art.js';
import { pickPalette } from '../pw-palettes.js';
import { snd } from './sound.js';

let G = null, U = 1, W = 1180, H = 820, rig, rv, tape, deckDisc = null, pos = 0, vel = 0, goal = 0, flood = 0, lastTick = 0, lastRig = '', wasWin = false, lvlOf = null, lvl = null, lastLvl = -1, palIdx = -1;
const $ = (s, r = G.root) => r.querySelector(s), later = (ms, f) => { const run = G.run; setTimeout(() => { if (run === G.run) f(); }, ms); };
const still = matchMedia('(prefers-reduced-motion:reduce)');
function nextPalette() {
  const { idx, p } = pickPalette(palIdx); palIdx = idx; setPalette(p);
  const st = document.documentElement.style;
  st.setProperty('--red', p.cut[0]); st.setProperty('--teal', p.cut[1]); st.setProperty('--acc', p.acc);
  st.backgroundColor = p.cut[1]; const tm = document.querySelector('meta[name="theme-color"]'); if (tm) tm.content = p.cut[1];
  if (rig) buildScene();
  if (G) { const tp = $('#menu .top .tb'); if (tp) { const ps = tp.querySelectorAll('path'); if (ps.length >= 3) { ps[0].setAttribute('fill', p.cut[1]); ps[2].setAttribute('fill', p.cut[0]); } } }
}

// ---------- the two sheets ----------
// one scissor cut: a few long, slightly crooked straight runs
const CUT = [[-.03, -14], [.21, 9], [.46, -9], [.74, 13], [1.03, -3]];
function buildScene() {
  const d = CUT.map(([f, dy]) => [f * W, H / 2 + dy * U]), line = d.map(p => p.map(v => v.toFixed(1)).join(' ')).join('L'), a = d[0], z = d[d.length - 1];
  const poly = `M${line}L${z[0]} ${2 * H}L${a[0]} ${2 * H}z`, band = `M${line}L${z[0]} ${(z[1] + 90 * U).toFixed(1)}L${a[0]} ${(a[1] + 90 * U).toFixed(1)}z`;
  rig.innerHTML = `<svg width="${W}" height="${3 * H}" viewBox="0 ${-H} ${W} ${3 * H}" style="top:${-H}px"><defs><filter id="sh" x="-2%" y="-40%" width="104%" height="180%"><feGaussianBlur stdDeviation="${(8 * U).toFixed(1)}"/></filter></defs>
    <path d="M0 ${-H}h${W}v${3 * H}H0z" fill="${INK[1]}"/><path class="m1" d="M0 ${-H}h${W}v${3 * H}H0z" fill="${MUTE[1]}"/>
    <path d="${band}" transform="translate(0 ${(-7 * U).toFixed(1)})" fill="#17101f" opacity=".38" filter="url(#sh)"/>
    <path d="${poly}" fill="${INK[0]}"/><path class="m0" d="${poly}" fill="${MUTE[0]}"/></svg>`;
  lastRig = '';
}
// the leader's colour moves into the other half; the first cards of a lead move it most
const lead = () => { if (!G.teams.length) return 0; const d = G.teams[0].cards.length - G.teams[1].cards.length; return -Math.sign(d) * 58 * (1 - Math.pow(.68, Math.abs(d))) * U; };

// ---------- menu type ----------
const setLine = (e, l) => { e.style.fontSize = l.fs.toFixed(1) + 'px'; e.style.fontStretch = l.wd.toFixed(1) + '%'; };
function menuType(root) {
  if (!root.firstChild) return;
  root.querySelectorAll('[data-input]').forEach(i => { const v = (i.value || i.placeholder).toUpperCase(), hat = /[À-ž]/.test(v); setLine(i, oneLine(v, (W - 170 * U) * .985, (hat ? 162 : i.dataset.input === 'n0' ? 214 : 200) * U)); i.style.paddingTop = hat ? 24 * U + 'px' : ''; });
  root.querySelectorAll('.yn').forEach(e => setLine(e, oneLine(e.textContent, 366 * U, 150 * U, 50, 130)));
  const go = $('.deal span', root); setLine(go, oneLine(go.textContent.toUpperCase(), 290 * U, 120 * U, 50, 130));
}

// ---------- reveal and verdicts ----------
const BACK = `<svg class="art" viewBox="0 0 100 140" aria-hidden="true"><path d="M0 0h100v140H0z" fill="#26212B"/></svg>
  <div class="dsc"><svg class="gl" viewBox="0 0 100 100"><circle cx="50" cy="50" r="30" fill="${BLACK}"/><g class="q"><path d="M22 36C22 12 78 10 78 37C78 56 58 54 58 69H40C40 47 58 49 58 37C58 27 41 27 41 36zM40 75h18v18H40z" transform="translate(50 50) scale(.5) translate(-50 -50)"/></g><path class="gp" d="M40 34L68 50L40 66z"/><path class="ga" d="M38 34h8v32h-8zM54 34h8v32h-8z"/></svg></div>`;
// the poster is cut in two with one straight stroke of the scissors
function cutCard(card, song, team) {
  const r = team ? 180 : 0, L = G.L, b = L.bin, k = rng(song.t)(), c0 = 36 + k * 24, c1 = 100 - c0; card.classList.add('gone');
  [[`0 0,100% 0,100% ${c1}%,0 ${c0}%`, 1], [`0 ${c0}%,100% ${c1}%,100% 100%,0 100%`, 0]].forEach(([clip, up]) => {
    const e = document.createElement('div'); e.className = 'torn abs'; e.innerHTML = `<div style="clip-path:polygon(${clip})">${faceSVG(song)}</div>`; G.play.append(e);
    const x = card._x - L.cw / 2, y = card._y - L.ch / 2, s = (up ? -1 : 1) * (r ? -1 : 1), tx = b.x - L.cw / 2, ty = b.y - L.ch / 2;
    e.animate([{ transform: `translate(${x}px,${y}px) rotate(${r}deg)` }, { transform: `translate(${x - s * 14}px,${y + s * 24}px) rotate(${r + s * 7}deg)`, offset: .3, easing: 'cubic-bezier(.5,0,.8,.6)' }, { transform: `translate(${tx + s * 6}px,${ty + s * 8}px) rotate(${r + s * 40}deg) scale(.55)` }], { duration: still.matches ? 10 : 820, fill: 'forwards', easing: 'cubic-bezier(.2,1,.4,1)' });
    later(1650, () => e.remove());
  });
}
function closeSheet() {
  if (rv.hidden) return; rv.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 190, fill: 'forwards' });
  later(195, () => { rv.hidden = true; rv.innerHTML = ''; rv.getAnimations().forEach(a => a.cancel()); });
}
export default {
  id: 'pw-cutout', name: 'Poster War: Cut Paper', verdictMs: 1800,
  layout(w, h) {
    W = w; H = h; U = Math.min(w / 1180, h / 820); document.documentElement.style.setProperty('--u', U + 'px');
    const cw = 123 * U, ch = 172.2 * U, y = ch / 2 + 12 * U, tray = ch + 35 * U, tw = 44 * U, r = { x0: 16 * U, x1: w - 16 * U, h: ch + 24 * U };
    return {
      cw, ch, tw, spine: cw * .35, gap: cw * .07, rows: [{ y: h - y, ...r }, { y, ...r }], deck: { x: w / 2, y: h / 2, r: 90 },
      bin: { x: w - 70 * U, y: h / 2, w: 84 * U, h: 84 * U }, bank: { x: 78 * U, y: h / 2, r: 50 * U },
      trays: [{ x: w - 42 * U, y: h - tray, w: 520 * U, align: 'end' }, { x: 42 * U, y: tray, w: 520 * U, align: 'end' }],
      loose: [{ x: w / 2, y: h / 2 + 113 * U }, { x: w / 2, y: h / 2 - 113 * U }],
      bankPos: (i, n) => ({ x: (78 + (n > 1 ? (i / (n - 1) - .5) * Math.min(58, n * 12) : 0)) * U, y: h / 2 }),
    };
  },
  backHTML: () => BACK, faceHTML: s => faceSVG(s) + stripSVG(s), tokenHTML: () => sticker,
  deckHTML: () => `<i class="disc"><svg class="gl" viewBox="0 0 100 100"><path d="M22 36C22 12 78 10 78 37C78 56 58 54 58 69H40C40 47 58 49 58 37C58 27 41 27 41 36zM40 75h18v18H40z"/></svg></i>`,
  binHTML: () => '<b>Bin</b><svg viewBox="0 0 40 40" aria-hidden="true"><path d="M10 10L30 30M30 10L10 30"/></svg><b>Bin</b>', bankHTML: () => '<b>Bank</b><b>Bank</b>',
  gapHTML: '<i></i>', markHTML: '<div class="strip"><span>Stolen?</span></div>',
  seatHTML: () => `<div class="left"><div class="hint" data-f="hint"></div><div class="sub" data-f="sub"></div></div>
    <div class="who"><b data-f="name"></b><span><b data-f="score"></b> / <b data-f="target"></b></span></div>
    <div class="btns"><div class="cnt" data-f="count"></div><button class="b sk" type="button" data-act="skip">Skip</button><button class="b pl" type="button" data-act="play"><svg viewBox="0 0 40 40"><path class="gp" d="M9 4L35 20L9 36z"/><path class="ga" d="M7 4h10v32H7zM23 4h10v32H23z"/></svg><span data-f="playLabel"></span></button><button class="b fl" type="button" data-act="flip">Flip</button>
      <button class="b ps" type="button" data-act="pass">Let it flip</button><button class="b st" type="button" data-act="steal" data-f="stealLabel"></button></div>`,
  menuHTML: () => `<div class="mn"><div class="top"><svg class="tb" preserveAspectRatio="none" viewBox="0 0 1180 384"><defs><filter id="msh" x="-2%" y="-40%" width="104%" height="180%"><feGaussianBlur stdDeviation="3"/></filter></defs><path d="M0 0H1180V384H0z" fill="${INK[1]}"/><path d="M0 190L250 172L540 200L840 174L1180 192V204L840 186L540 212L250 184L0 202z" fill="#17101f" opacity=".38" filter="url(#msh)"/><path d="M0 0H1180V188L840 170L540 196L250 168L0 186z" fill="${INK[0]}"/></svg>
      <label><input data-input="n0" maxlength="16" spellcheck="false" autocomplete="off" aria-label="Team on this side" placeholder="Team 1"></label><label><input data-input="n1" maxlength="16" spellcheck="false" autocomplete="off" aria-label="Team on the far side" placeholder="Team 2"></label><em>This side</em><em>Far side</em></div>
    <div class="low"><section class="gen"><div data-cats></div></section>
      <section class="yrs"><div class="yn y-a" data-f="y0"></div><div class="yn y-b" data-f="y1"></div><div data-years></div><p data-f="status"></p></section>
      <section class="go"><h3>Difficulty</h3><div class="op" data-opts="diff"></div><h3>Cards to win</h3><div class="op big" data-opts="target"></div><button type="button" class="deal" data-act="deal"><span data-f="go"></span></button><div class="two"><button type="button" class="mb" data-act="resume">Resume</button><button type="button" class="mb" data-act="more">More</button></div></section>
      <section class="more" data-more hidden><div><h3>Clip length</h3><div class="op" data-opts="clip"></div></div><div><h3>Clip starts</h3><div class="op" data-opts="start"></div></div><div><h3>Tokens each</h3><div class="op" data-opts="tokens"></div></div><div><h3>Steal price</h3><div class="op" data-opts="price"></div></div><div><h3>Steal window</h3><div class="op" data-opts="window"></div></div><div><h3>Controls</h3><div class="op" data-opts="controls"></div></div><div><h3>Sounds</h3><div class="op" data-opts="sound"></div></div><div class="wide"><h3>Look</h3><div class="op" data-looks></div></div><div class="wide"><h3>Legacy</h3><div class="op" data-legacy></div></div>
        <div class="row"><button type="button" class="mb" data-act="tidal" data-f="tidalBtn"></button><button type="button" class="mb" data-act="fullscreen">Full screen</button><button type="button" class="mb" data-act="dev">Developer</button><p><span data-f="account"></span></p></div></section></div></div>`,
  menuSync(root, m) { const n = root.querySelectorAll('[data-cat]:not([hidden])').length; $('[data-cats]', root).dataset.size = n > 13 ? 's' : n > 7 ? 'm' : 'l'; menuType(root); $('[data-act="dev"]', root).setAttribute('aria-pressed', m.set.dev); },
  winHTML(i) {
    const w = i.winner, btn = '<button class="b" type="button" data-act="tomenu">Menu</button><button class="b fl" type="button" data-act="again">Rematch</button>';
    if (w < 0) return [0, 1].map(t => `<div class="wd" data-team="${t}">${htmlLines(setType('Draw', W * .62, 190 * U, { lines: 1 }))}<p>${esc(i.teams[t].name)}: ${i.teams[t].cards} cards. ${esc(i.note)}</p>${t ? '' : `<div class="wb">${btn}</div>`}</div>`).join('');
    const T = i.teams[w], O = i.teams[1 - w], list = T.songs.slice(0, 15), n = list.length > 10 ? 3 : 2;
    return `<div class="ws" data-team="${w}"><div class="wt">${htmlLines(setType(T.name, W - 48 * U, 200 * U, { lines: 2, lo: 50, hi: 150 }))}</div><div class="wl" style="grid-template-columns:repeat(${n},1fr);grid-template-rows:repeat(${Math.ceil(list.length / n)},auto)">${list.map(s => `<p><b>${s.y}</b><span>${esc(s.a.split(' & ')[0])} <i>${esc(shortTitle(s.t))}</i></span></p>`).join('')}</div>
      <div class="wf"><div class="wh"><b>Wins</b><span>${T.cards} of ${i.target} cards${i.note ? '. ' + esc(i.note) : ''}</span></div><div class="wb">${btn}</div></div></div><div class="wo" data-team="${1 - w}"><b>${esc(O.name)}</b><span>${O.cards} of ${i.target} cards</span></div>`;
  },
  menuButtonHTML: 'Menu',
  mount(scene, g) {
    G = g; rig = document.createElement('div'); rig.className = 'rig'; scene.append(rig); nextPalette();
    rv = document.createElement('div'); rv.id = 'rv'; rv.hidden = true; tape = document.createElement('div'); tape.id = 'tape'; tape.hidden = true; tape.innerHTML = '<div><b>Stolen</b></div>'; g.root.append(rv, tape);
    document.fonts?.load('900 40px Anybody', 'Aő1').then(() => document.fonts.ready).then(() => {
      forget(); menuType($('#menu'));
      for (const s of [...g.teams.flatMap(t => t.cards), ...g.bin]) $('.fc', s.el).innerHTML = faceSVG(s) + stripSVG(s);
    }).catch(() => {});
  },
  onResize() { buildScene(); menuType($('#menu')); goal = lead(); },
  frame({ dt, playing }) {
    const n = Math.max(1, Math.round(dt / .008)), h = dt / n; for (let i = 0; i < n; i++) { vel += (((flood || goal) - pos) * 190 - vel * 13) * h; pos += vel * h; }
    if (!flood) pos = clamp(pos, -96 * U, 96 * U);
    const s = `translate3d(0,${pos.toFixed(1)}px,0)`; if (s !== lastRig) rig.style.transform = lastRig = s;
    const win = G.active?.st === 'window'; deckDisc = deckDisc?.isConnected ? deckDisc : G.root.querySelector('#deck .disc');
    if (win && deckDisc) { deckDisc.style.transform = `scale(${(.55 + .45 * (G.windowLeft || 0) / (G.set.window || 5)).toFixed(3)})`; wasWin = true; }
    else if (wasWin && deckDisc) { wasWin = false; deckDisc.style.transform = ''; }
    const a = G.active; if (a) { if (a !== lvlOf) { lvlOf = a; lvl = a.el.querySelector('.dsc'); lastLvl = -1; } const p = Math.round(G.progress * 400) / 400; if (lvl && p !== lastLvl) { lastLvl = p; lvl.style.setProperty('--p', p); } }
    if (win && G.arming == null) { const c = Math.ceil(G.windowLeft || 0); if (c !== lastTick && c > 0) { lastTick = c; snd.tick(c <= 2); } }
  },
  // each side gets its own year as four big cut-out numerals, dropped in one after another; artist and title sit small in the middle band
  async reveal({ card, song, wait }) {
    const run = G.run, top = H / 2 + 64 * U, rh = H / 2 - 64 * U - 14 * U, rw = W * .92, l = oneLine('0000', rw, rh * 1.2, 50, 150), r = rng(song.y + song.t);
    const row = up => { let s = ''; [...String(song.y)].forEach(d => { s += `<b style="width:${rw / 4}px;height:${rh}px;font-size:${l.fs.toFixed(1)}px;font-stretch:${l.wd.toFixed(1)}%;rotate:${((r() < .5 ? -1 : 1) * (1 + r() * 2)).toFixed(1)}deg">${d}</b>`; }); return `<div class="yrow" style="left:${(W - rw) / 2}px;width:${rw}px;height:${rh}px;top:${up ? H - top - rh : top}px;rotate:${up ? 180 : 0}deg">${s}</div>`; };
    const txt = up => `<p class="rtx" style="top:${up ? H / 2 - 56 * U : H / 2 + 24 * U}px;rotate:${up ? 180 : 0}deg"><b>${esc(song.a.split(' & ')[0])}</b> ${esc(shortTitle(song.t))}</p>`;
    const cut = CUT.map(([f, dy]) => `${(f * W).toFixed(0)}px ${(H / 2 + dy * U).toFixed(0)}px`).join(','), edge = `${(1.03 * W).toFixed(0)}px ${H}px,${(-.03 * W).toFixed(0)}px ${H}px`;
    rv.getAnimations().forEach(a => a.cancel());
    rv.innerHTML = `<div class="half" style="background:${INK[1]}"></div><div class="half" style="background:${INK[0]};clip-path:polygon(${cut},${edge})"></div>${txt(0)}${txt(1)}<div class="yr" style="visibility:hidden">${row(0)}${row(1)}</div>`;
    rv.hidden = false; rv.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 60 }); snd.cover(); await wait(1350); if (run !== G.run) return;
    card.classList.add('flip'); const y = $('.yr', rv); y.style.visibility = '';
    if (!still.matches) [...y.children].forEach((rw2, ri) => [...rw2.children].forEach((b, i) => { const from = (ri ? 1 : -1) * (H * .6) + 'px'; b.animate([{ transform: `translateY(${from}) rotate(${(i % 2 ? 14 : -14)}deg)` }, { transform: 'none' }], { duration: 230, delay: i * 90, easing: 'cubic-bezier(.35,0,.6,1)', fill: 'backwards' }); }));
    for (let i = 0; i < 4; i++) later(i * 90 + 220, () => snd.tile()); await wait(1900);
  },  on: {
    refresh(_, g) { if (!G || !g.teams.length) return; goal = lead(); for (const k of g.tokens) k.el.classList.toggle('taped', !!g.steal?.toks.includes(k)); g.root.dataset.st = g.active?.st || 'none'; for (const s of g.seats) s.dataset.q = s.dataset.state === 'rival' && g.active?.st !== 'window' ? '1' : ''; },
    press: () => snd.press(), draw: () => snd.draw(), place: () => snd.place(), token: () => snd.token(),
    window() { lastTick = 0; },
    steal(d) {
      snd.steal(); if (still.matches) return; tape.hidden = false; const b = tape.firstChild; b.style.background = INK[d.by];
      const at = 'translate(-50%,-50%) rotate(-6deg)';
      b.animate([{ transform: at + ' translateX(-110%)' }, { transform: at, offset: .2 }, { transform: at + ' translateX(-1%)', offset: .74 }, { transform: at + ' translateX(110%)' }], { duration: 760, easing: 'cubic-bezier(.2,.9,.3,1)' }).onfinish = () => { tape.hidden = true; };
    },
    skip({ card }) { card.classList.add('binned'); snd.skip(); },
    verdict(v) {
      closeSheet(); snd[v.kind]();
      if (v.kind === 'wrong') later(620, () => cutCard(v.card, v.song, v.team));
      else { const w = v.kind === 'correct' ? v.team : v.by; vel = (w ? 1 : -1) * 1500 * U; }
    },
    settled({ winner, card }) {
      if (winner == null) { card.classList.add('binned', 'gone'); later(540, () => card.classList.remove('gone')); return; }
      vel += (winner ? 1 : -1) * 700 * U; snd.place();
    },
    win(i) { snd.win(); flood = i.winner < 0 ? 0 : (i.winner ? 1 : -1) * (H / 2 + 120 * U); i.root.dataset.winner = i.winner; if (!still.matches) i.root.animate([{ transform: `translateY(${i.winner === 1 ? '-' : ''}104%)` }, { transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.2,.9,.2,1)' }); },
    reset(_, g) { flood = 0; pos = vel = 0; rv.hidden = true; tape.hidden = true; g.play.querySelectorAll('.torn').forEach(e => e.remove()); nextPalette(); },
    start: () => snd.draw(), menu: () => menuType($('#menu')),
  },
};
