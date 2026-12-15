// Poster War: two inks on paper, one torn border that the score pushes back and forth.
import './skin.css';
import { esc, clamp } from '../../core/engine.js';
import { setType, oneLine, htmlLines, forget } from './type.js';
import { INK, MIX, PAPER, setPalette, faceSVG, stripSVG, sheetSVG, sticker, shortTitle, tear, pts } from './art.js';
import { pickPalette } from '../pw-palettes.js';
import { snd } from './sound.js';

let G = null, U = 1, W = 1180, H = 820, rig, ring, rv, tape, pos = 0, vel = 0, goal = 0, flood = 0, lastTick = 0, lastRig = '', moved = false, wasPlaying = false, lvlOf = null, lvl = null, lastLvl = -1, palIdx = -1;
const $ = (s, r = G.root) => r.querySelector(s), later = (ms, f) => { const run = G.run; setTimeout(() => { if (run === G.run) f(); }, ms); };
const still = matchMedia('(prefers-reduced-motion:reduce)');
const PALE = ['#F9C7B8', '#BFCBF1'], WD = 86; // WD: the one width of the typeface for every headline
function nextPalette() {
  const { idx, p } = pickPalette(palIdx); palIdx = idx; setPalette(p); PALE[0] = p.pale[0]; PALE[1] = p.pale[1];
  const st = document.documentElement.style;
  st.setProperty('--red', p.ink[0]); st.setProperty('--blue', p.ink[1]); st.setProperty('--mix', p.mix);
  st.setProperty('--num0-off', p.numOff[0]); st.setProperty('--num1-off', p.numOff[1]);
  st.setProperty('--num0-on', p.numOn[0]); st.setProperty('--num1-on', p.numOn[1]);
  if (rig) buildScene();
  if (G) {
    const dk = $('#deck .bk'); if (dk) dk.innerHTML = backMarkup();
    const tp = $('#menu .top .tb'); if (tp) { const ps = tp.querySelectorAll('path'); if (ps.length >= 3) { ps[0].setAttribute('fill', p.ink[1]); ps[1].setAttribute('fill', p.ink[0]); ps[2].setAttribute('fill', p.mix); } }
  }
}

// ---------- the two fields ----------
const M = 110; // how far (in u) the drawing reaches over the border line
function field(t) {
  const m = M * U, fh = H / 2 + 150 * U + m, top = pts(tear('edge' + t, W, t ? 5 : 6, 24 * U, 30 * U).map(p => [p[0], p[1] - 12 * U])), shape = `M${top}L${W} ${fh}L0 ${fh}z`;
  const box = `viewBox="0 ${-m} ${W} ${fh}" width="${W}" height="${fh}"`;
  return { shape, html: `<div class="f f${t}" style="width:${W}px;height:${fh}px;top:${t ? H / 2 - fh + m : H / 2 - m}px">
    <svg class="full" ${box}><path d="${shape}" fill="${INK[t]}"/></svg>
    <svg class="pale" ${box}><path d="${shape}" fill="${PALE[t]}"/></svg>
    <b class="num"></b></div>` };
}
function buildScene() {
  const a = field(0), b = field(1), m = M * U;
  rig.innerHTML = `<i class="seam" style="top:${H / 2 - 60 * U}px;height:${120 * U}px"></i>` + b.html + a.html + `<svg class="over" viewBox="0 ${-m} ${W} ${2 * m}" style="top:${H / 2 - m}px" width="${W}" height="${2 * m}"><clipPath id="ov"><path d="${b.shape}" transform="rotate(180 ${W / 2} 0)"/></clipPath><path d="${a.shape}" clip-path="url(#ov)" fill="${MIX}"/></svg>`;
  rig.parentNode.querySelectorAll('.arr,.mid').forEach(e => e.remove());
  rig.insertAdjacentHTML('afterend', `<div class="mid"><i class="ring"></i></div>${[0, 1].map(t => `<div class="arr" data-team="${t}"><svg viewBox="0 0 200 170"><path d="M62 0L141 3L138 74L198 71L101 168L2 73L64 76z"/></svg></div>`).join('')}`);
  ring = $('.ring'); lastRig = ''; numerals(true);
}
function numerals(force) {
  if (!G?.teams.length) return;
  G.teams.forEach((T, t) => {
    const e = $(`.f${t} .num`), v = String(T.cards.length); if (!e || (!force && e.textContent === v)) return;
    e.textContent = v; e.style.fontStretch = (v.length > 1 ? 56 : 92) + '%';
    if (!force && !still.matches) e.animate([{ transform: 'translateY(30%)' }, { transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.2,1,.4,1)' });
  });
}
// the leader's ink moves into the other half; the first cards of a lead move it most
const lead = () => { if (!G.teams.length) return 0; const d = G.teams[0].cards.length - G.teams[1].cards.length; return -Math.sign(d) * 58 * (1 - Math.pow(.68, Math.abs(d))) * U; };

// ---------- type that is set, not flowed ----------
const setLine = (e, l) => { e.style.fontSize = l.fs.toFixed(1) + 'px'; e.style.fontStretch = l.wd.toFixed(1) + '%'; };
function headline(seat) {
  const h = $('[data-f="hint"]', seat).textContent, st = seat.dataset.state, calm = st === 'idle' || st === 'stealing' || st === 'window', key = [h, calm, W, H].join('|'), box = $('.head', seat);
  if (box.dataset.k !== key) {
    seat.classList.toggle('quiet', calm); box.dataset.k = key; box.innerHTML = htmlLines(calm ? setType(h, 390 * U, 30 * U, { lines: 1, lo: WD, hi: WD, max: 28 * U }) : setType(h, 380 * U, 60 * U, { lines: 2, lo: WD, hi: WD, max: 80 * U, even: true }));
    if (!still.matches) box.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160 });
  }
  const nm = $('[data-f="name"]', seat), nk = nm.textContent + W; if (nm.dataset.k !== nk) { nm.dataset.k = nk; setLine(nm, oneLine(nm.textContent.toUpperCase(), 260 * U, 30 * U, WD, WD)); }
}
const heads = () => { if (G.teams.length) G.seats.forEach(headline); };
function menuType(root) {
  if (!root.firstChild) return;
  root.querySelectorAll('[data-input]').forEach(i => { const v = (i.value || i.placeholder).toUpperCase(), hat = /[À-ž]/.test(v); setLine(i, oneLine(v, (W - 170 * U) * .985, (hat ? 162 : i.dataset.input === 'n0' ? 214 : 200) * U)); i.style.paddingTop = hat ? 24 * U + 'px' : ''; });
  root.querySelectorAll('.yn').forEach(e => setLine(e, oneLine(e.textContent, 366 * U, 178 * U, 50, 130)));
  const go = $('.deal span', root); setLine(go, oneLine(go.textContent.toUpperCase(), 290 * U, 170 * U, 50, 130));
}

// ---------- reveal and verdicts ----------
const backMarkup = () => `<svg class="art" viewBox="0 0 100 140" aria-hidden="true"><path d="M0 0h100v140H0z" fill="${MIX}"/><path d="M1.2 1.2h97.6v137.6H1.2z" fill="none" stroke="${PAPER}" stroke-width="2.4"/></svg>
  <div class="dsc"><i class="lvl"></i><svg class="gl" viewBox="0 0 100 100"><g class="q"><path d="M22 36C22 12 78 10 78 37C78 56 58 54 58 69H40C40 47 58 49 58 37C58 27 41 27 41 36zM40 75h18v18H40z"/></g><path class="gp" d="M30 18L86 50L30 82z"/><path class="ga" d="M22 20h20v60H22zM58 20h20v60H58z"/></svg></div>`;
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
const shake = () => { if (!still.matches) G.play.animate([{ transform: 'none' }, { transform: 'translate(4px,-3px)' }, { transform: 'translate(-3px,2px)' }, { transform: 'none' }], { duration: 180 }); };
function closeSheet(card) {
  if (rv.hidden) return; const sh = $('.sheet', rv), k = G.L.ch / (H * .93);
  sh.animate([{ translate: '0 0', scale: 1 }, { translate: `${card._x - W / 2}px ${card._y - H / 2}px`, scale: k }], { duration: 190, easing: 'cubic-bezier(.5,0,.7,1)', fill: 'forwards' });
  $('.yy', rv).style.visibility = 'hidden'; $('.ink', rv).animate([{ opacity: 1 }, { opacity: 0 }], { duration: 170, fill: 'forwards' }); later(195, () => { rv.hidden = true; rv.innerHTML = ''; });
}

export default {
  id: 'posterwar', name: 'Poster War', verdictMs: 1800,
  layout(w, h) {
    W = w; H = h; U = Math.min(w / 1180, h / 820); document.documentElement.style.setProperty('--u', U + 'px');
    const cw = 123 * U, ch = 172.2 * U, y = ch / 2 + 12 * U, tray = ch + 35 * U, tw = 44 * U, r = { x0: 16 * U, x1: w - 16 * U, h: ch + 24 * U };
    return {
      cw, ch, tw, spine: cw * .35, gap: cw * .07, rows: [{ y: h - y, ...r }, { y, ...r }], deck: { x: w / 2, y: h / 2, r: 90 },
      bin: { x: w - 70 * U, y: h / 2, w: 84 * U, h: 84 * U }, bank: { x: 70 * U, y: h / 2, r: 46 * U },
      trays: [{ x: w - 42 * U, y: h - tray, w: 520 * U, align: 'end' }, { x: 42 * U, y: tray, w: 520 * U, align: 'end' }],
      loose: [{ x: w / 2, y: h / 2 + 113 * U }, { x: w / 2, y: h / 2 - 113 * U }],
      bankPos: (i, n) => ({ x: (70 + (n > 1 ? (i / (n - 1) - .5) * Math.min(46, n * 10) : 0)) * U, y: h / 2 }),
    };
  },
  backHTML: () => backMarkup(), faceHTML: s => faceSVG(s) + stripSVG(s), tokenHTML: () => sticker,
  deckHTML: () => `<i class="under"></i><div class="bk">${backMarkup()}</div>`,
  binHTML: () => '<b>Bin</b><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 4L16 16M16 4L4 16"/></svg><b>Bin</b>', bankHTML: () => '<b>Bank</b><b>Bank</b>',
  gapHTML: '<i></i>', markHTML: '<div class="strip"><svg viewBox="0 0 200 50" preserveAspectRatio="none"><path d="M0 0L4 8L0 16L5 25L0 34L4 42L0 50H200L196 41L200 33L195 24L200 15L196 7L200 0z"/></svg><span>Stolen?</span></div>',
  seatHTML: () => `<div class="left"><div class="head" aria-hidden="true"></div><span class="vh" data-f="hint"></span><div class="sub" data-f="sub"></div></div>
    <div class="who"><b data-f="name"></b><span><b data-f="score"></b>/<b data-f="target"></b></span></div>
    <div class="btns"><div class="cnt" data-f="count"></div><button class="b sk" type="button" data-act="skip">Skip</button><button class="b pl" type="button" data-act="play"><svg viewBox="0 0 40 40"><path class="gp" d="M9 4L35 20L9 36z"/><path class="ga" d="M7 4h10v32H7zM23 4h10v32H23z"/></svg><span data-f="playLabel"></span></button><button class="b fl" type="button" data-act="flip">Flip</button>
      <button class="b ps" type="button" data-act="pass">Let it flip</button><button class="b st" type="button" data-act="steal" data-f="stealLabel"></button></div>`,
  menuHTML: () => `<div class="mn"><div class="top"><svg class="tb" preserveAspectRatio="none" viewBox="0 0 1180 384"><path d="M0 0H1180V350L1096 366L1010 352L900 372L770 354L640 376L500 358L380 374L240 352L110 370L0 356z" fill="${INK[1]}"/><path d="M0 0H1180V189L1100 204L1000 184L880 206L760 183L650 203L510 177L400 195L260 168L160 187L50 163L0 181z" fill="${INK[0]}"/><path d="M0 166L60 184L150 160L270 188L390 170L520 196L640 180L770 204L890 184L1010 208L1088 186L1180 208L1180 189L1100 204L1000 184L880 206L760 183L650 203L510 177L400 195L260 168L160 187L50 163L0 181z" fill="${MIX}"/></svg>
      <label><input data-input="n0" maxlength="16" spellcheck="false" autocomplete="off" aria-label="Team on this side" placeholder="Team 1"></label><label><input data-input="n1" maxlength="16" spellcheck="false" autocomplete="off" aria-label="Team on the far side" placeholder="Team 2"></label><i class="vs">vs</i><em>This side</em><em>Far side</em></div>
    <div class="low"><section class="gen"><div data-cats></div></section>
      <section class="yrs"><div class="yn y-a" data-f="y0"></div><div class="yn y-b" data-f="y1"></div><div data-years></div><p data-f="status"></p></section>
      <section class="go"><h3>Difficulty</h3><div class="op" data-opts="diff"></div><h3>Cards to win</h3><div class="op big" data-opts="target"></div><button type="button" class="deal" data-act="deal"><span data-f="go"></span></button><div class="two"><button type="button" class="mb" data-act="resume">Resume</button><button type="button" class="mb" data-act="more">More</button></div></section>
      <section class="more" data-more hidden><div><h3>Clip length</h3><div class="op" data-opts="clip"></div></div><div><h3>Clip starts</h3><div class="op" data-opts="start"></div></div><div><h3>Tokens each</h3><div class="op" data-opts="tokens"></div></div><div><h3>Steal price</h3><div class="op" data-opts="price"></div></div><div><h3>Steal window</h3><div class="op" data-opts="window"></div></div><div><h3>Controls</h3><div class="op" data-opts="controls"></div></div><div><h3>Sounds</h3><div class="op" data-opts="sound"></div></div><div class="lk"><h3>Look</h3><div class="op" data-looks></div></div><div class="lk"><h3>Legacy</h3><div class="op" data-legacy></div></div>
        <div class="row"><button type="button" class="mb" data-act="tidal" data-f="tidalBtn"></button><button type="button" class="mb" data-act="fullscreen">Full screen</button><button type="button" class="mb" data-act="dev">Developer</button><p><span data-f="account"></span></p></div></section></div></div>`,
  menuSync(root, m) { const n = root.querySelectorAll('[data-cat]:not([hidden])').length; $('[data-cats]', root).dataset.size = n > 13 ? 's' : n > 7 ? 'm' : 'l'; menuType(root); $('[data-act="dev"]', root).setAttribute('aria-pressed', m.set.dev); },
  winHTML(i) {
    const w = i.winner, btn = '<button class="b" type="button" data-act="tomenu">Menu</button><button class="b fl" type="button" data-act="again">Rematch</button>';
    if (w < 0) return [0, 1].map(t => `<div class="wd" data-team="${t}">${htmlLines(setType('Draw', W * .62, 140 * U, { lines: 1 }))}<p>${esc(i.teams[t].name)}: ${i.teams[t].cards} cards. ${esc(i.note)}</p>${t ? '' : `<div class="wb">${btn}</div>`}</div>`).join('');
    const T = i.teams[w], O = i.teams[1 - w], list = T.songs.slice(0, 15), n = list.length > 10 ? 3 : 2;
    return `<div class="ws" data-team="${w}"><div class="wt">${htmlLines(setType(T.name, W - 48 * U, 190 * U, { lines: 2, lo: 50, hi: 150 }))}</div><div class="wl" style="grid-template-columns:repeat(${n},1fr);grid-template-rows:repeat(${Math.ceil(list.length / n)},auto)">${list.map(s => `<p><b>${s.y}</b><span>${esc(s.a.split(' & ')[0])} <i>${esc(shortTitle(s.t))}</i></span></p>`).join('')}</div>
      <div class="wf"><div class="wh"><b>Wins</b><span>${T.cards} of ${i.target} cards${i.note ? '. ' + esc(i.note) : ''}</span></div><div class="wb">${btn}</div></div></div><div class="wo" data-team="${1 - w}"><b>${esc(O.name)}</b><span>${O.cards} of ${i.target} cards</span></div>`;
  },
  menuButtonHTML: 'Menu',
  mount(scene, g) {
    G = g; rig = document.createElement('div'); rig.className = 'rig'; scene.append(rig); nextPalette();
    rv = document.createElement('div'); rv.id = 'rv'; rv.hidden = true; tape = document.createElement('div'); tape.id = 'tape'; tape.hidden = true; tape.innerHTML = `<div>${'<b>Stolen?</b><b class="u">Stolen?</b>'.repeat(2)}<b>Stolen?</b></div>`; g.root.append(rv, tape);
    document.fonts?.load('900 40px Anybody', 'Aő1').then(() => document.fonts.ready).then(() => {
      forget(); g.root.querySelectorAll('.head,[data-f="name"]').forEach(e => { e.dataset.k = ''; }); heads(); menuType($('#menu'));
      for (const s of [...g.teams.flatMap(t => t.cards), ...g.bin]) $('.fc', s.el).innerHTML = faceSVG(s) + stripSVG(s);
    }).catch(() => {});
  },
  onResize() { buildScene(); heads(); menuType($('#menu')); goal = lead(); },
  frame({ dt, playing, level, beat }) {
    const target = flood || goal, n = Math.max(1, Math.round(dt / .008)), h = dt / n; for (let i = 0; i < n; i++) { vel += ((target - pos) * 190 - vel * 13) * h; pos += vel * h; }
    if (!flood) pos = clamp(pos, -96 * U, 96 * U);
    const jolt = playing && !still.matches ? beat * (1 + 3 * level) * U : 0, s = `translate3d(0,${(pos + jolt).toFixed(1)}px,0)`; if (s !== lastRig) rig.style.transform = lastRig = s;
    const win = G.active?.st === 'window';
    if (win) { ring.style.transform = `scale(${(.75 + .3 * (G.windowLeft || 0) / (G.set.window || 5)).toFixed(3)})`; moved = true; }
    else if (playing) { ring.style.transform = `scale(${(.94 + level * .06 + beat * .05).toFixed(3)})`; moved = true; }
    else if (moved) { moved = false; ring.style.transform = 'scale(.94)'; }
    if (playing !== wasPlaying) { wasPlaying = playing; G.root.classList.toggle('sound', playing); }
    const a = G.active; if (a) { if (a !== lvlOf) { lvlOf = a; lvl = a.el.querySelector('.lvl'); lastLvl = -1; } const p = Math.round(G.progress * 500) / 500; if (p !== lastLvl) { lastLvl = p; lvl.style.transform = `translateY(${(104 - p * 104).toFixed(1)}%)`; } }
    if (win && G.arming == null) { const c = Math.ceil(G.windowLeft || 0); if (c !== lastTick && c > 0) { lastTick = c; snd.tick(c <= 2); } }
  },
  async reveal({ card, song, team, wait }) {
    const sh = H * .93, sw = sh / 1.4, l = oneLine(String(song.y), W * .95, H * .4 / .68), run = G.run, year = r => `<text x="${W / 2}" y="${H * .75 + l.fs * .34}" text-anchor="middle" font-size="${l.fs}" style="font-stretch:${l.wd}%"${r ? ` transform="rotate(180 ${W / 2} ${H / 2})"` : ''}>${song.y}</text>`;
    rv.innerHTML = `<div class="ink" style="background:${INK[team]}"></div><div class="sheet" style="left:${(W - sw) / 2}px;top:${(H - sh) / 2}px;width:${sw}px;height:${sh}px;rotate:${team ? 177 : -3}deg;visibility:hidden">${sheetSVG(song, team)}</div><svg class="yy" viewBox="0 0 ${W} ${H}" style="visibility:hidden" fill="${INK[1 - team]}">${year(0)}${year(1)}</svg>`;
    rv.hidden = false; $('.ink', rv).animate([{ opacity: 0 }, { opacity: 1 }], { duration: 60 }); await wait(120); if (run !== G.run) return;
    card.classList.add('flip'); const s = $('.sheet', rv), y = $('.yy', rv); s.style.visibility = ''; snd.slam();
    s.animate([{ scale: 1.7, opacity: .2 }, { scale: .97, opacity: 1, offset: .75 }, { scale: 1 }], { duration: 200, easing: 'cubic-bezier(.3,0,.3,1)' });
    await wait(1350); if (run !== G.run) return; y.style.visibility = ''; s.classList.add('printed'); snd.year();
    y.animate([{ transform: 'translate(16px,-12px) scale(1.07)' }, { transform: 'translate(-6px,4px)' }, { transform: 'none' }], { duration: 130 }); await wait(1900);
  },
  on: {
    refresh(_, g) { if (!G || !g.teams.length) return; heads(); numerals(); goal = lead(); for (const k of g.tokens) k.el.classList.toggle('taped', !!g.steal?.toks.includes(k)); g.root.dataset.st = g.active?.st || 'none'; },
    press: () => snd.press(), draw: () => snd.draw(), place: () => snd.place(), token: () => snd.token(),
    window() { lastTick = 0; },
    steal(d) {
      snd.steal(); if (still.matches) return; tape.hidden = false; const b = tape.firstChild; b.style.background = INK[d.by];
      const at = 'translate(-50%,-50%) rotate(-9deg)';
      b.animate([{ transform: at + ' translateX(-110%)' }, { transform: at, offset: .2 }, { transform: at + ' translateX(-1%)', offset: .74 }, { transform: at + ' translateX(110%)' }], { duration: 760, easing: 'cubic-bezier(.2,.9,.3,1)' }).onfinish = () => { tape.hidden = true; };
      later(150, shake);
    },
    skip({ card }) { card.classList.add('binned'); },
    verdict(v) {
      closeSheet(v.card); snd[v.kind]();
      if (v.kind === 'wrong') later(620, () => tornCard(v.card, v.song, v.team));
      else { const w = v.kind === 'correct' ? v.team : v.by; vel = (w ? 1 : -1) * 1000 * U; later(190, shake); }
    },
    settled({ winner, card }, g) {
      if (winner == null) { card.classList.add('binned', 'gone'); later(540, () => card.classList.remove('gone')); return; }
      if (winner === g.turn && card.classList.contains('good')) { // stolen: the thief is also the next team up
        const w = document.createElement('i'); w.className = 'wash'; card.append(w); later(0, () => { const z = card.style.zIndex; card.style.zIndex = 140; later(660, () => { card.style.zIndex = z; w.remove(); }); });
        if (!still.matches) { card.animate([{ scale: 1 }, { scale: 1.45 }, { scale: 1 }], { duration: 620, easing: 'ease-in-out' }); w.animate([{ background: INK[1 - winner], opacity: 0 }, { background: INK[1 - winner], opacity: 1, offset: .3 }, { background: INK[winner], opacity: 1, offset: .6 }, { background: INK[winner], opacity: 0 }], { duration: 640 }); }
      }
      vel += (winner ? 1 : -1) * 700 * U; snd.place();
    },
    win(i) { snd.win(); flood = i.winner < 0 ? 0 : (i.winner ? 1 : -1) * (H / 2 + 120 * U); i.root.dataset.winner = i.winner; if (!still.matches) i.root.animate([{ transform: `translateY(${i.winner === 1 ? '-' : ''}104%)` }, { transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.2,.9,.2,1)' }); },
    reset(_, g) { flood = 0; pos = vel = 0; rv.hidden = true; tape.hidden = true; g.play.querySelectorAll('.torn').forEach(e => e.remove()); nextPalette(); },
    start: () => snd.draw(), menu: () => menuType($('#menu')),
  },
};
