// Departures: a station in daylight. Timelines are railway lines, cards are enamel station signs, the year arrives on a split-flap board.
import './skin.css';
import { tr } from '../../core/lang.js';
import { esc, sfx } from '../../core/engine.js';
import { winJingle } from '../../core/jingle.js';
import { Board, fit } from './board.js';

const up = s => s.toLocaleUpperCase('hu');
const V = {}; // layout numbers shared between layout(), mount() and frame()
let board, hands = {}, plats = [], busy = false, over = null, lastLand = 0, lastSec = 0, lampEls = [];

// ---------- drawings ----------
const trainSVG = `<svg class="trainart" viewBox="0 0 200 36" aria-hidden="true">
  <g fill="#23272c"><circle cx="14" cy="31" r="4.6"/><circle cx="26" cy="31" r="4.6"/><circle cx="48" cy="31" r="4.6"/><circle cx="60" cy="31" r="4.6"/><circle cx="80" cy="31" r="4.6"/><circle cx="92" cy="31" r="4.6"/><circle cx="114" cy="31" r="4.6"/><circle cx="126" cy="31" r="4.6"/><circle cx="146" cy="31" r="4.6"/><circle cx="159" cy="31" r="4.6"/><circle cx="178" cy="31" r="4.6"/></g>
  <path fill="#3b4148" d="M3 27h190v3H3zM64 10h5v16h-5zM130 10h5v16h-5z"/>
  <path fill="#c9cdcb" d="M6 3h56l2 4H4zM72 3h56l2 4H70zM138 3h34q8 1 13 4h-49z"/>
  <path fill="currentColor" d="M3 6h62v22H3zM69 6h62v22H69zM135 6h46q8 2 12 11l3 7q0 4-4 4h-57z"/>
  <path fill="#fff" opacity=".28" d="M3 6h62v2H3zM69 6h62v2H69zM135 6h46l4 2h-50z"/>
  <path fill="#f6f1df" d="M3 20h62v3H3zM69 20h62v3H69zM135 20h59l1 3h-60z"/>
  <g fill="#1d2a38"><rect x="7" y="10" width="11" height="7" rx="1.5"/><rect x="21" y="10" width="11" height="7" rx="1.5"/><rect x="35" y="10" width="11" height="7" rx="1.5"/><rect x="49" y="10" width="11" height="7" rx="1.5"/><rect x="73" y="10" width="11" height="7" rx="1.5"/><rect x="87" y="10" width="11" height="7" rx="1.5"/><rect x="101" y="10" width="11" height="7" rx="1.5"/><rect x="115" y="10" width="11" height="7" rx="1.5"/><rect x="141" y="10" width="13" height="7" rx="1.5"/><path d="M172 9h8q6 2 9 8h-17z"/></g>
  <g fill="#9fc3dc" opacity=".7"><path d="M8 11h4l-3 5H8zM36 11h4l-3 5h-1zM74 11h4l-3 5h-1zM102 11h4l-3 5h-1zM174 10h4l-3 6h-1z"/></g>
  <circle cx="191" cy="24.5" r="2.2" fill="#fff3b8"/></svg>`;
const arrow = '<svg viewBox="0 0 60 60" aria-hidden="true"><path d="M22 6h16v24h14L30 55 8 30h14z"/></svg>';
const signalSVG = `<svg class="sig" viewBox="0 0 50 152" aria-hidden="true">
  <path fill="#3a4047" d="M22 14h6v134h-6z"/><path fill="#6a727a" d="M22 14h2v134h-2z"/><path fill="#2b3036" d="M14 144h22v6H14z"/><path fill="#3a4047" d="M20 10h10l-5-8z"/>
  <path stroke="#3a4047" stroke-width="2" d="M16 60v84M34 60v84M16 74h18M16 92h18M16 110h18M16 128h18" opacity=".55"/>
  <g class="arm"><rect x="-19" y="16" width="46" height="13" rx="2" fill="#f7f6f1"/><rect x="-17" y="18" width="42" height="9" rx="1" fill="#d8232a"/><rect x="-10" y="18" width="5" height="9" fill="#f7f6f1"/><circle cx="25" cy="22.5" r="4" fill="#23272c"/></g>
  <rect x="12" y="38" width="26" height="46" rx="11" fill="#16191d"/><circle cx="25" cy="50" r="8" fill="#4a1b1d"/><circle cx="25" cy="72" r="8" fill="#17402b"/><g class="lr"><circle cx="25" cy="50" r="8" fill="#ff3b34"/><circle cx="22" cy="47" r="2.4" fill="#fff" opacity=".7"/></g><g class="lg"><circle cx="25" cy="72" r="8" fill="#25d07a"/><circle cx="22" cy="69" r="2.4" fill="#fff" opacity=".7"/></g></svg>`;
const screws = '<i class="sc a"></i><i class="sc b"></i><i class="sc c"></i><i class="sc d"></i>';
const ticks = Array.from({ length: 60 }, (_, i) => `<path d="${i % 5 ? 'M100 12v7' : i % 15 ? 'M100 12v17' : 'M100 12v25'}" stroke-width="${i % 5 ? 2.2 : i % 15 ? 5.5 : 8}" transform="rotate(${i * 6} 100 100)"/>`).join('');
const clockHTML = `<div class="clock"><div class="dial"><div class="half r"><i></i></div><div class="half l"><i></i></div>
  <svg viewBox="0 0 200 200" aria-hidden="true"><g stroke="#16202c">${ticks}</g></svg>
  <i class="hand hr"></i><i class="hand mi"></i><i class="paddle"></i><i class="hub"></i><i class="glass"></i></div></div>`;

// ---------- sounds ----------
const quiet = g => g?.active?.au === 'playing' ? .45 : 1;
const S = {
  clack: (v = 1, when = 0) => { sfx.noise(.03, { freq: 1500, q: 1.4, vol: .34 * v, when }); sfx.tone(190, .05, { type: 'square', vol: .07 * v, when, slide: 90 }); },
  press() { sfx.noise(.03, { freq: 900, q: .9, vol: .2 }); sfx.tone(150, .07, { type: 'triangle', vol: .22, slide: 80 }); sfx.noise(.02, { freq: 2600, vol: .08, when: .06 }); },
  draw() { for (let i = 0; i < 5; i++) sfx.noise(.022, { freq: 2400 - i * 120, q: 2, vol: .13, when: i * .038 }); sfx.noise(.16, { freq: 5200, q: .6, vol: .08, when: .2, slide: 2400 }); S.clack(.5, .34); },
  place() { sfx.tone(120, .14, { type: 'triangle', vol: .3, slide: 70 }); sfx.noise(.04, { freq: 700, vol: .25 }); sfx.tone(1180, .25, { vol: .035 }); sfx.tone(1770, .18, { vol: .02 }); },
  lever() { sfx.noise(.05, { freq: 500, vol: .3 }); sfx.tone(70, .2, { type: 'sawtooth', vol: .1, slide: 130 }); sfx.noise(.07, { freq: 1300, q: .7, vol: .34, when: .19 }); sfx.tone(88, .22, { type: 'triangle', vol: .34, when: .19, slide: 48 }); sfx.tone(930, .4, { vol: .05, when: .2 }); sfx.tone(1410, .3, { vol: .03, when: .2 }); },
  chime(list, gap = .42, v = .22) { list.forEach((f, i) => { sfx.tone(f, 1.15, { vol: v, when: i * gap, attack: .008 }); sfx.tone(f * 2, .7, { vol: v * .28, when: i * gap }); sfx.tone(f * 3.01, .3, { vol: v * .1, when: i * gap }); }); },
  buzz() { sfx.tone(92, .5, { type: 'sawtooth', vol: .11 }); sfx.tone(97.5, .5, { type: 'square', vol: .07 }); sfx.noise(.5, { freq: 240, q: .8, vol: .08 }); },
  horn(when = 0, v = .07) { for (const f of [311, 370, 466]) { sfx.tone(f, .24, { type: 'sawtooth', vol: v * .6, when, attack: .03 }); sfx.tone(f, .6, { type: 'sawtooth', vol: v * .6, when: when + .3, attack: .04 }); } },
  roll(n = 5, when = 0) { for (let i = 0; i < n; i++) { const w = when + i * .17; sfx.noise(.05, { freq: 320, vol: .16, when: w }); sfx.noise(.05, { freq: 260, vol: .12, when: w + .06 }); } },
};

// ---------- board text ----------
function boardText(g, t) {
  const st = g.seats[t].dataset.state, a = g.active, o = up(g.teams[1 - t].name), n = g.set.price, cost = s => tr(s + (n > 1 ? 'S' : ''), { n }), near = g.near1(1 - t);
  const sec = a?.st === 'window' ? `   ${Math.max(1, Math.ceil(g.windowLeft ?? g.set.window))}` : '    ';
  if (a?.st === 'revealed') return null; // artist, title and year stay up until the next turn
  switch (st) {
    case 'turn': return g.deck.length ? [tr(g.near1(t) ? 'ONE CARD TO WIN' : 'YOUR TURN'), tr('DRAG A CARD TO YOU'), sec] : [tr('THE DECK IS EMPTY'), '', sec];
    case 'listen': return [tr('LISTEN'), tr('SLIDE IT INTO PLACE'), sec];
    case 'placed': return g.steal ? [o, tr('IS STEALING! FLIP IT'), sec] : [tr('HAPPY WITH THE SPOT?'), tr('MOVE IT OR FLIP IT'), sec];
    case 'window': return [o, tr('CAN STEAL NOW'), sec];
    case 'rival': return a?.st === 'window' ? [tr(near ? 'STEAL OR THEY WIN' : 'WRONG SPOT? STEAL IT'), cost('COSTS {n} TOKEN'), sec] : [tr(near ? 'THEY COULD WIN NOW!' : 'WRONG SPOT?'), cost('STEAL FOR {n} TOKEN'), sec];
    case 'arming': return [tr('WHERE DOES IT GO?'), tr('TAP A GAP OVER THERE'), sec];
    case 'stealing': return [tr('STEAL IS ON'), tr('WAIT FOR THE FLIP'), sec];
    case 'idle': return !a ? [o, tr(near ? 'NEEDS ONE CARD' : 'IS UP'), sec] : a.k != null ? [o, tr(near ? 'COULD WIN NOW' : 'PLACED THE CARD'), sec] : a.team == null ? [o, tr('IS UP'), sec] : [o, tr(near ? 'COULD WIN NOW' : 'IS LISTENING'), sec];
    default: return null;
  }
}

function sync(g) {
  if (!board || !g.teams.length) return; const a = g.active;
  plats.forEach((p, t) => {
    p.dataset.state = g.seats[t].dataset.state; p.dataset.steal = g.steal?.t === t ? 1 : 0;
    const n = g.teams[t].cards.length, T = g.target; if (p._T !== T) { p._T = T; p._n = -1; p.querySelector('.stops').innerHTML = Array.from({ length: T }, (_, i) => `<b class="${i === T - 1 ? 'end' : ''}" style="left:${(100 * (i + 1) / T).toFixed(2)}%">${i + 1}</b>`).join(''); }
    if (p._n !== n) { p._n = n; p.querySelector('.train').style.transform = `translateX(${(Math.min(1, n / T) * 100).toFixed(2)}%)`; p.querySelectorAll('.stops b').forEach((b, i) => b.classList.toggle('past', i < n)); }
  });
  if (a) a.el.classList.toggle('loose', a.k == null && a.st === 'loose');
  g.root.dataset.steal = g.steal ? 1 : 0; g.root.dataset.st = a?.st || 'none'; g.root.dataset.au = a ? a.au : 'none';
  if (busy || g.phase !== 'play') return;
  for (const t of [0, 1]) { const x = boardText(g, t); if (x) board.set(t, x[0], x[1], x[2]); }
}

// ---------- menu ----------
const opt = (label, key) => `<div class="fld"><span class="lb">${label}</span><div class="seg" data-opts="${key}"></div></div>`;
const menuHTML = () => `
<div class="mwall"></div>
<div class="mstage">
  <header class="mhead"><h1 aria-label="Throwback">${[...'THROWBACK'].map((c, i) => `<span class="fl" style="--i:${i}"><i class="t"><u>${c}</u></i><i class="b"><u>${c}</u></i><i class="f"><u>${c}</u></i></span>`).join('')}</h1>
    <div class="mbtns"><button type="button" class="plate" data-act="resume">Resume</button><button type="button" class="plate" data-act="more">Settings</button></div></header>
  <section class="tt"><h2><span>Genre</span><em data-f="catLabel"></em></h2><div class="rows" data-cats></div></section>
  <section class="more" data-more hidden><div class="mrows">
    ${opt('Clip length', 'clip')}${opt('Clip start', 'start')}${opt('Tokens at the start', 'tokens')}${opt('Price of a steal', 'price')}${opt('Steal countdown', 'window')}${opt('Controls', 'controls')}${opt('Sound effects', 'sound')}
    <div class="fld lk"><span class="lb">Look</span><div class="seg" data-looks></div></div>
    <div class="fld lk"><span class="lb">Legacy</span><div class="seg" data-legacy></div></div>
    <div class="mact"><button type="button" class="plate" data-act="tidal" data-f="tidalBtn"></button><button type="button" class="plate" data-act="fullscreen">Full screen</button><button type="button" class="plate" data-act="dev">Developer</button></div>
    <p class="acc"><span data-f="account"></span></p></div></section>
  <section class="ticket"><div class="paper"></div>
    <div class="tmain">
      <div class="names"><label class="nm n0"><span class="num">1</span><input data-input="n0" maxlength="16" aria-label="Name of team 1" autocomplete="off" spellcheck="false"></label><label class="nm n1"><span class="num">2</span><input data-input="n1" maxlength="16" aria-label="Name of team 2" autocomplete="off" spellcheck="false"></label></div>
      <div class="route"><div class="stn"><span class="lb">From</span><b data-f="y0"></b></div><svg class="rarr" viewBox="0 0 120 30" aria-hidden="true"><path d="M2 12h92v-9l24 12-24 12v-9H2z"/></svg><div class="stn"><span class="lb">To</span><b data-f="y1"></b></div></div>
      <div class="yrs" data-years></div>
      ${opt('Difficulty', 'diff')}${opt('Cards to win', 'target')}
    </div>
    <div class="stub"><p class="cnt" data-f="status"></p><button type="button" class="deal" data-act="deal"><span data-f="go"></span></button><div class="stamp" aria-hidden="true"><b>THROWBACK</b><i></i></div></div>
  </section>
  <div class="counter"></div>
</div>`;

// ---------- win ----------
const lineMap = (T, t, win) => `<div class="lm t${t}${win ? ' w' : ''}${T.songs.length > 11 ? ' many' : ''}" style="--n:${Math.max(2, T.songs.length)}"><div class="lmn"><span class="num">${t + 1}</span><b>${esc(T.name)}</b><em>${T.cards}</em></div><div class="lml"><i class="rail"></i>${T.songs.map((s, i) => `<span class="st" style="--i:${i}"><i></i><b>${s.y}</b><small>${esc(s.a)}</small></span>`).join('')}<div class="lmt">${trainSVG}</div></div></div>`;
function winHTML({ winner, note, teams }) {
  const w = winner < 0 ? 0 : winner, half = t => `<section class="wh" data-side="${t}"><div class="wp">${screws}<h2 class="c${winner}">${winner < 0 ? tr('A draw') : winner === t ? tr('You win!') : tr('{o} wins', { o: esc(teams[winner].name) })}${note ? ` <small>${esc(note)}</small>` : ''}</h2>${lineMap(teams[w], w, true)}${lineMap(teams[1 - w], 1 - w, winner < 0)}
    <div class="wb"><button type="button" class="plate go" data-act="again">Rematch</button><button type="button" class="plate" data-act="tomenu">Menu</button></div></div></section>`;
  return half(0) + half(1);
}

export default {
  id: 'departures', name: 'Departures', verdictMs: 2300, menuButtonHTML: '<span>Menu</span>',
  layout(W, H) {
    const u = Math.min(W / 1180, H / 820), hu = H / 2 / u, e = Math.min(60, hu - 410), cw = 116 * u, ch = (148 + e * .7) * u, tw = 43 * u;
    const X = x => W / 2 + (x - 590) * u, rowY = 116 * u + ch / 2, pf = 116 * u + ch - 7 * u, tk = pf + 18 * u, con = tk + 41 * u, conH = H / 2 - con;
    Object.assign(V, { u, W, H });
    const s = document.documentElement.style; s.fontSize = u * 10 + 'px'; for (const [k, v] of Object.entries({ pf, tk, con, conh: conH })) s.setProperty('--' + k, v.toFixed(1) + 'px');
    const a = 14 * u, b = W - 62 * u, ty = con + conH / 2 - 2 * u, tx = X(941);
    return {
      cw, ch, tw, gap: 11 * u, spine: 50 * u, rows: [{ y: H / 2 + rowY, x0: a, x1: b, h: ch + 10 * u }, { y: H / 2 - rowY, x0: W - b, x1: W - a, h: ch + 10 * u }],
      deck: { x: X(82), y: H / 2 }, loose: [{ x: X(82), y: H / 2 + 40 * u }, { x: X(82), y: H / 2 - 40 * u }],
      bin: { x: X(1106), y: H / 2 + 70 * u, w: 122 * u, h: 80 * u }, bank: { x: X(1106), y: H / 2 - 72 * u, r: 43 * u },
      bankPos: (i, n) => { const rows = Math.ceil(n / 4), r = Math.floor(i / 4), inRow = Math.min(4, n - r * 4); return { x: X(1106) + (i % 4 - (inRow - 1) / 2) * 27 * u, y: H / 2 - 72 * u + (r - (rows - 1) / 2) * 25 * u }; },
      trays: [{ x: tx, y: H / 2 + ty, w: 190 * u }, { x: W - tx, y: H / 2 - ty, w: 190 * u }],
    };
  },

  backHTML: () => `<div class="tag"><i class="eye"></i><i class="seal"></i><div class="punch"><i class="spin"></i><svg class="pl" viewBox="0 0 40 40"><path d="M13 8l20 12-20 12z"/></svg><svg class="pa" viewBox="0 0 40 40"><path d="M11 9h7v22h-7zM22 9h7v22h-7z"/></svg></div><b>Sealed</b></div>`,
  faceHTML: s => `<i class="post"></i><div class="sign"><i class="sc a"></i><i class="sc b"></i><b class="yr"><span>${String(s.y).slice(0, 2)}</span><span>${String(s.y).slice(2)}</span></b><i class="ln"></i><em class="ar">${esc(s.a)}</em><span class="ti">${esc(s.t)}</span><i class="strike"></i></div><i class="disc"><svg viewBox="0 0 40 40"><path class="ok" d="M10 21l7 7 14-16"/><path class="go" d="M20 32V9M10 18L20 8l10 10"/></svg></i>`,
  tokenHTML: () => '<i></i>',
  deckHTML: () => `<div class="stack"><div class="bk s3"></div><div class="bk s2"></div><div class="bk">${'<div class="tag"><i class="eye"></i><i class="seal"></i><div class="punch"><svg class="pl" viewBox="0 0 40 40"><path d="M13 8l20 12-20 12z"/></svg></div><b>Sealed</b></div>'}</div></div>`,
  binHTML: () => '<i class="crate"></i><span>Lost property</span><span class="r">Lost property</span>',
  bankHTML: () => '<i class="dish"></i>',
  zoneHTML: () => '<i></i>',
  gapHTML: `<i><svg viewBox="0 0 30 30" aria-hidden="true"><path d="M11 3h8v12h8L15 28 3 15h8z"/></svg></i>`,
  markHTML: `<svg class="spur" viewBox="0 0 70 200" preserveAspectRatio="none" aria-hidden="true"><g><path d="M-58 190C6 190 35 176 35 120V4" fill="none" stroke="#5a4a12" stroke-width="32" stroke-dasharray="7 9"/><path d="M-58 180C0 180 25 168 25 120V4M-58 200C16 200 45 180 45 120V4" fill="none" stroke="#3a2f06" stroke-width="8"/><path d="M-58 180C0 180 25 168 25 120V4M-58 200C16 200 45 180 45 120V4" fill="none" stroke="#ffc81e" stroke-width="5"/></g></svg>`,

  seatHTML: t => `<i class="shade"></i><div class="con"><div class="cin">
    <div class="np"><span class="num">${t + 1}</span><div class="nt"><b data-f="name"></b><span><em data-f="score"></em> of <span data-f="target"></span></span></div><i class="arr">${arrow}</i></div>
    <button type="button" class="plate p1" data-act="play"><i class="pp"></i><span data-f="playLabel"></span></button>
    <button type="button" class="plate go p2" data-act="draw"><span>Draw a card</span></button>
    <button type="button" class="plate go lever p2" data-act="flip"><i class="lv"><i></i></i><span>Flip</span></button>
    <button type="button" class="plate go p2 steal" data-act="steal"><span data-f="stealLabel"></span></button>
    <button type="button" class="plate p3" data-act="skip"><span>Skip</span></button>
    <button type="button" class="plate p3 pass" data-act="pass"><span>Let it flip</span></button>
    <div class="msg"><b data-f="hint"></b><span data-f="sub"></span></div></div></div>`,

  menuHTML, winHTML,
  catHTML: c => `<i class="dot"></i><b>${esc(c.label)}</b><small>${c.songs ? tr('{n} songs', { n: c.songs }) : ''}</small>`,

  mount(scene, g) {
    scene.innerHTML = `${[0, 1].map(t => `<div class="plat" data-team="${t}"><div class="wall"></div><div class="light"></div><div class="tube"><i></i></div><div class="edge"></div><div class="track"><div class="stops"></div><div class="run"><div class="train">${trainSVG}</div></div></div>${signalSVG}<div class="dash"><div class="cin"><div class="tray"><i></i></div></div></div></div>`).join('')}
      <div class="hall"><div class="inl"></div></div><i class="night"></i>
      <div class="hub0"><div class="machine"><i class="slot"></i><i class="ch u"></i><i class="ch d"></i></div>
      <div class="case"><i class="hang a"></i><i class="hang b"></i><canvas></canvas><i class="dimb t1"></i><i class="dimb t0"></i><i class="spine"></i></div>${clockHTML}</div>`;
    plats = [...scene.querySelectorAll('.plat')]; const q = s => scene.querySelector(s);
    hands = { p: q('.paddle'), hr: q('.hr'), mi: q('.mi'), r: q('.half.r i'), l: q('.half.l i'), a: -1, m: -1 }; lampEls = plats.map(p => p.querySelector('.tube i'));
    board = new Board(q('canvas'), o => {
      const n = performance.now(); if (n - lastLand < (o.big ? 0 : 15)) return; lastLand = n; if (o.big && o.t) return;
      const v = quiet(g) * (busy ? 1 : .55); sfx.noise(.02, { freq: o.big ? 1500 : 2100 + Math.random() * 1900, q: 1.3, vol: (o.big ? .2 : .11) * v });
    });
    board.size(V.u);
  },
  onResize() { board.size(V.u); },
  frame({ progress, level, playing, g }) {
    board.tick(); const a = g.active, win = a?.st === 'window', p = win ? 1 - Math.min(1, (g.windowLeft || 0) / g.set.window) : progress, deg = p * 360;
    if (Math.abs(deg - hands.a) > .05) { hands.a = deg; hands.p.style.transform = `rotate(${deg.toFixed(2)}deg)`; hands.r.style.transform = `rotate(${Math.min(180, deg).toFixed(2)}deg)`; hands.l.style.transform = `rotate(${Math.max(0, deg - 180).toFixed(2)}deg)`; }
    const mn = Math.floor(Date.now() / 60000); if (mn !== hands.m) { hands.m = mn; const d = new Date(), mm = d.getMinutes(); hands.mi.style.transform = `rotate(${mm * 6}deg)`; hands.hr.style.transform = `rotate(${(d.getHours() % 12) * 30 + mm / 2}deg)`; }
    const on = g.root.dataset.turn; lampEls.forEach((e, t) => { const o = String(t) !== on ? 0 : playing ? .55 + .45 * Math.min(1, level * 1.3) : .9; if (Math.abs(o - (e._o ?? -1)) > .02) { e._o = o; e.style.opacity = o.toFixed(2); } });
    if (win && g.arming == null) { const s = Math.ceil(g.windowLeft); if (s !== lastSec && s > 0) { lastSec = s; board.digit(3, String(s), { steps: 1, d: 110 }); S.clack(.7); } } else if (!win) lastSec = 0;
  },

  async reveal({ card, song, g, wait }) {
    busy = true; g.root.classList.add('revealing'); card.classList.remove('loose'); card.classList.add('hold');
    const y = String(song.y), A = fit(song.a), T = fit(song.t), each = f => { f(0); f(1); };
    each(t => board.set(t, 'X9K2R7M4T8B3W6H1Z5QA', 'H4V8N1D6S3L9P2C7F5JE', '    ', { steps: 2, stagger: 0 })); await wait(150);
    card.classList.add('flip'); sfx.noise(.12, { freq: 900, q: .6, vol: .12, slide: 300 });
    each(t => board.set(t, A, T, null, { steps: 5, stagger: 15, d: 52 })); await wait(1350);
    board.digit(0, y[0], { steps: 3, d: 60 }); board.digit(1, y[1], { steps: 4, d: 60 }); await wait(300);
    board.digit(2, y[2], { steps: 5, d: 62 }); await wait(310 + 400);
    board.digit(3, y[3], { steps: 1, d: 150 }); await wait(140);
    S.clack(1.5); card.classList.remove('hold'); card.classList.add('set'); await wait(800);
    busy = false; g.root.classList.remove('revealing');
  },

  on: {
    refresh(_, g) { sync(g); },
    press({ act, el }, g) {
      if (act === 'deal') { // the ticket is stamped, then the counter shutter goes up over the running game
        const m = g.root.querySelector('#menu'); S.lever(); m.classList.remove('leaving'); void m.offsetWidth; m.classList.add('leaving'); setTimeout(() => m.classList.remove('leaving'), 1050); return;
      }
      if (act === 'flip' || act === 'steal') return; S.press(); el.classList.remove('hit'); void el.offsetWidth; el.classList.add('hit');
    },
    draw() { S.draw(); }, place() { S.place(); },
    window() { lastSec = 0; S.lever(); }, arm() { S.press(); },
    steal() { S.lever(); }, unsteal() { S.press(); }, token() { sfx.tone(2350, .18, { vol: .06 }); sfx.tone(3520, .12, { vol: .04 }); sfx.noise(.02, { freq: 5000, vol: .1 }); },
    tokenGrab() { sfx.tone(2800, .08, { vol: .04 }); },
    clipEnd() { sfx.tone(880, .12, { vol: .1 }); S.clack(.6); },
    skip({ card }) { card.classList.add('binned'); card.classList.remove('loose', 'hold'); S.buzz(); },
    verdict({ kind, team, by, card }, g) {
      g.root.dataset.verdict = kind; plats.forEach((p, t) => { p.dataset.v = kind === 'correct' ? (t === team ? 'good' : '') : kind === 'stolen' ? (t === by ? 'good' : 'bad') : t === team ? 'bad' : ''; });
      if (kind === 'stolen') card.classList.add('stolen');
      if (kind === 'correct') S.chime([659.3, 523.3]); else if (kind === 'stolen') { S.lever(); S.horn(.35); } else S.buzz();
    },
    settled({ winner, card }, g) {
      delete g.root.dataset.verdict; plats.forEach(p => { p.dataset.v = ''; }); card.classList.remove('set', 'hold'); setTimeout(() => card.classList.remove('stolen'), 900);
      if (winner == null) { card.classList.add('binned'); sfx.noise(.2, { freq: 500, vol: .12, slide: 200 }); } else S.roll(4, .1);
    },
    reset(_, g) { busy = false; over = null; delete g.root.dataset.verdict; g.root.classList.remove('revealing'); plats.forEach(p => { p.dataset.v = ''; }); },
    start() { S.roll(3, .3); },
    win({ winner, teams }, g) {
      const a = winner < 0 ? tr('A DRAW') : up(teams[winner].name), b = tr(winner < 0 ? 'BOTH LINES ARRIVED' : 'WINS THE GAME'), n = String(teams[Math.max(0, winner)].cards).padStart(4); over = winner; busy = true;
      for (const t of [0, 1]) board.set(t, a, b, n, { steps: 8, stagger: 34 }); winJingle((f, w, d, v) => { sfx.tone(f, d * 1.5, { vol: .2 * v, when: w, attack: .008 }); sfx.tone(f * 2, d, { vol: .05 * v, when: w }); }, (w, v) => sfx.noise(.05, { freq: 320, vol: .16 * v, when: w })); S.horn(6.2, .06); setTimeout(() => { if (over === winner) busy = false; }, 2000);
    },
  },
};
