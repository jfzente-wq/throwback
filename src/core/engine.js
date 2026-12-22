// Throwback game core for the design prototypes. Rules, dragging, stealing, audio and the menu model live here;
// everything you can see comes from a "skin" (src/designs/<id>/skin.js). Contract: src/designs/CONTRACT.md
/* global __DEMO__ */
import './core.css';
import { sfx, source, unlock, signal, clipStart, clipPause, clipResume, clipStop } from './audio.js';
import { loadCategories, loadSongs, pick, buildDeck } from './songs.js';
import { heard, newGame } from './heard.js';
import { LANGS, firstLang, setLang, tr, localize, spellings } from './lang.js';

export { sfx };
export const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const jit = s => (Math.random() - .5) * s;
export const wait = ms => new Promise(r => setTimeout(r, ms));
const h = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
const fits = (cs, i, y) => (i === 0 || cs[i - 1].y <= y) && (i === cs.length || cs[i].y >= y);

const DEF = { n0: 'Team 1', n1: 'Team 2', cat: 'pop', mix: [], diff: 'normal', y0: 0, y1: 0, clip: 15, start: -1, target: 10, tokens: 2, price: 2, window: 5, skips: 1, controls: 'gestures', sound: true, dev: false, lang: null };
const OPTS = {
  diff: [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard'], ['fan', 'Fan']],
  clip: [[8, '8 s'], [15, '15 s'], [25, '25 s']],
  start: [[-1, 'Random'], [0, 'From 0 s'], [15, 'From 15 s']],
  target: [[5, '5'], [10, '10'], [15, '15']],
  tokens: [[0, '0'], [2, '2'], [3, '3']],
  price: [[1, '1'], [2, '2'], [3, '3']],
  window: [[0, 'Off'], [5, '5 s'], [8, '8 s']],
  skips: [[1, '1 free'], [0, 'Always free']],
  controls: [['gestures', 'Tap & drag'], ['buttons', 'Buttons']],
  sound: [[true, 'On'], [false, 'Off']],
  lang: LANGS,
};

/** Looks the player can switch between in the menu ([data-looks]) and older themes ([data-legacy]); settings are shared. */
export const LOOKS = [
  ['posterwar', 'Calm'], ['pw-night', 'Night'], ['pw-woodtype', 'Wood Type'],
  ['pw-cutout', 'Cut Paper'], ['pw-swiss', 'Swiss'], ['pw-riso', 'Two Inks'],
];
export const LEGACY = [
  ['turntable', 'Turntable'], ['mixtape', 'Mixtape'], ['festival', 'Festival'],
  ['departures', 'Departures'], ['classic', 'Original'],
];

export function createGame(skin) {
  document.documentElement.dataset.design = skin.id;
  const root = h(`<main id="table"><div id="scene"></div><div id="play"></div><div id="seats"></div>
    <button id="menuBtn" type="button" data-act="menu">${skin.menuButtonHTML || 'Menu'}</button>
    <div id="devbar" hidden><button type="button" data-act="peek">Peek</button><button type="button" data-act="obscure">Too obscure</button><span id="peekbox"></span></div>
    <section id="win" hidden></section><section id="menu" hidden></section>
    <p id="turnme">Turn the tablet sideways to play.</p></main>`);
  document.body.append(root);
  const $ = s => root.querySelector(s), scene = $('#scene'), play = $('#play'), seatsEl = $('#seats'), menuEl = $('#menu'), winEl = $('#win');

  let saved = {}; try { saved = JSON.parse(localStorage.getItem('tb_designs') || '{}'); } catch { /* private mode */ }
  const set = { ...DEF, ...saved };
  if (Array.isArray(saved.mix)) set.mix = [...saved.mix];
  else if (Array.isArray(saved.cats) && saved.cats.length > 1) { set.mix = [...saved.cats]; set.cat = saved.cats[0]; }
  else if (Array.isArray(saved.cats) && saved.cats.length === 1) { set.cat = saved.cats[0]; set.mix = []; }
  else { set.cat = saved.cat || DEF.cat; set.mix = []; }
  delete set.cats;
  // the box and the picked genre are played together; before v2 a genre left over from an earlier pick was ignored while the box had any
  if (set.mix.length && saved.v !== 2) set.cat = null; set.v = 2;
  set.lang ||= firstLang(); setLang(set.lang);
  const teamNames = () => { for (const k of ['n0', 'n1']) if (spellings(DEF[k]).includes(set[k])) set[k] = tr(DEF[k]); }; teamNames();
  const activeCats = () => [...new Set([...set.mix, ...(set.cat ? [set.cat] : [])])];
  sfx.on = set.sound; root.dataset.controls = set.controls;
  let cats = [], songs = [], loading = true, loadErr = '', tidalMod = null, tidalUser = null;

  const g = {
    skin, root, scene, play, set, sfx, phase: 'menu', turn: 0, teams: [], deck: [], bin: [], tokens: [], skipped: [0, 0], active: null, steal: null, arming: null, L: null,
    get target() { return set.target; }, progress: 0, seats: [], run: 0,
  };
  let hover = null, dragging = null, stopT = null, winT = null, winLeft = 0;

  // ---------- events ----------
  const emit = (name, d = {}) => { try { skin.on?.[name]?.(d, g); } catch (e) { console.error('skin.on.' + name, e); } };

  // ---------- layout ----------
  function viewportSize() {
    const standalone = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches;
    let W = Math.round(visualViewport?.width || innerWidth || document.documentElement.clientWidth || 1180);
    let H = Math.round(visualViewport?.height || innerHeight || document.documentElement.clientHeight || 820);
    if (standalone && screen?.width && screen?.height) {
      const land = W >= H;
      const sw = land ? Math.max(screen.width, screen.height) : Math.min(screen.width, screen.height);
      const sh = land ? Math.min(screen.width, screen.height) : Math.max(screen.width, screen.height);
      if (Math.abs(W - sw) <= 4 && H < sh && sh - H <= 64) H = sh;
    }
    if (editing() && g.L && Math.abs(g.L.W - W) < 2) H = Math.max(H, g.L.H); // the on-screen keyboard must not squash the table
    return [W, H];
  }
  function measure() {
    const [W, H] = viewportSize();
    const dStyle = document.documentElement.style;
    dStyle.setProperty('--app-w', W + 'px'); dStyle.setProperty('--app-h', H + 'px');
    const cs = getComputedStyle(document.documentElement);
    const safe = {
      top: parseFloat(cs.getPropertyValue('--sat')) || 0,
      bottom: parseFloat(cs.getPropertyValue('--sab')) || 0,
      left: parseFloat(cs.getPropertyValue('--sal')) || 0,
      right: parseFloat(cs.getPropertyValue('--sar')) || 0,
    };
    const L = skin.layout(W, H, safe);
    g.L = { W, H, safe, gap: L.cw * .12, spine: L.cw * .34, ...L };
    const st = root.style; for (const k of ['cw', 'ch', 'tw']) st.setProperty('--' + k, g.L[k] + 'px');
    root.classList.toggle('portrait', W < H);
  }
  function place(el, x, y, r) {
    el._x = x; el._y = y; el.style.translate = `${(x - el.offsetWidth / 2).toFixed(1)}px ${(y - el.offsetHeight / 2).toFixed(1)}px`;
    if (r != null) el.style.rotate = r + 'deg';
  }
  // Everything in a timeline, in the team's own reading order: static cards, the pending card, a steal marker.
  function items(t) {
    const cs = g.teams[t].cards, a = g.active, out = []; let ck = null, tj = null;
    if (hover?.t === t && hover.kind === 'card') ck = hover.k; else if (a?.team === t && a.k != null) ck = a.k;
    if (hover?.t === t && hover.kind === 'tok') tj = hover.k; else if (g.steal?.t === t) tj = g.steal.j;
    for (let i = 0; i <= cs.length; i++) { if (i === ck) out.push({ kind: 'card' }); if (i === tj) out.push({ kind: 'mark' }); if (i < cs.length) out.push({ kind: 's', s: cs[i], i }); }
    return out;
  }
  // Own-view offsets along the row. When the row is full, resting cards shrink to a visible strip (never below L.spine);
  // the last card, the pending card and the marker always keep their full width.
  function offsets(t, it) {
    const L = g.L, row = L.rows[t], avail = row.x1 - row.x0, full = o => o.kind === 'mark' ? L.tw * 1.6 : L.cw;
    const flex = it.map((o, i) => o.kind === 's' && i < it.length - 1), n = flex.filter(Boolean).length;
    const fixed = it.reduce((a, o, i) => a + (flex[i] ? 0 : full(o) + (i < it.length - 1 ? L.gap : 0)), 0);
    const step = n ? clamp((avail - fixed) / n, L.spine, L.cw + L.gap) : 0, tot = fixed + n * step;
    let x = -tot / 2; const tight = step < L.cw * .98 && n > 0;
    return it.map((o, i) => { const w = flex[i] ? step : full(o) + (i < it.length - 1 ? L.gap : 0), c = x + full(o) / 2; x += w; return { off: c, vis: flex[i] ? Math.min(step, L.cw) : full(o), tight: tight && flex[i] }; });
  }
  // own-view offset -> screen position. A skin can bend the row with L.path(t, off) -> {x, y, r}.
  const toXY = (t, off) => {
    const row = g.L.rows[t]; if (g.L.path) return g.L.path(t, off);
    const cx = (row.x0 + row.x1) / 2; return t ? { x: cx - off, y: row.y, r: 180 } : { x: cx + off, y: row.y, r: 0 };
  };
  const ownOff = (t, px) => { const row = g.L.rows[t], cx = (row.x0 + row.x1) / 2; return t ? cx - px : px - cx; };
  function insertIndex(t, px) {
    const it = g.teams[t].cards.map(s => ({ kind: 's', s })), os = offsets(t, it), o = ownOff(t, px);
    return os.filter((q, i) => q.off - g.L.cw / 2 + (it.length - 1 === i ? g.L.cw : q.vis) / 2 < o).length;
  }
  function layoutTeam(t) {
    const it = items(t), os = offsets(t, it), a = g.active;
    it.forEach((o, i) => {
      const p = toXY(t, os[i].off);
      if (o.kind === 's') { const e = o.s.el; e.style.zIndex = 10 + i; e.style.setProperty('--vis', os[i].vis + 'px'); e.classList.toggle('tight', os[i].tight); place(e, p.x, p.y, p.r); }
      else if (o.kind === 'card' && a?.team === t && a.k != null && !a.drag) { a.el.style.zIndex = 40; place(a.el, p.x, p.y, p.r); }
      else if (o.kind === 'mark') { g.mark = { t, ...p }; mark.hidden = false; place(mark, p.x, p.y, p.r); g.steal?.toks.forEach((k, n, all) => { k.el.style.zIndex = 61 + n; const d = (n - (all.length - 1) / 2) * g.L.tw * .42; place(k.el, p.x, p.y + (t ? -d : d), t ? 0 : 180); }); }
    });
  }
  function layoutTokens() {
    const L = g.L, by = [[], []], bank = [];
    for (const k of g.tokens) { if (k.drag || g.steal?.toks.includes(k)) continue; (k.owner == null ? bank : by[k.owner]).push(k); }
    bank.forEach((k, i) => { const p = L.bankPos ? L.bankPos(i, bank.length) : { x: L.bank.x + Math.cos(k.ang) * k.rad * L.bank.r * .62, y: L.bank.y + Math.sin(k.ang) * k.rad * L.bank.r * .62 }; k.el.style.zIndex = 30 + i; place(k.el, p.x, p.y, p.r ?? 0); });
    by.forEach((ks, t) => ks.forEach((k, i) => {
      const T = L.trays[t], d = Math.min(L.tw * 1.12, (T.w || L.tw * 6) / Math.max(1, ks.length)), p = L.trayPos ? L.trayPos(t, i, ks.length) : { x: T.x + (t ? -1 : 1) * (T.align === 'end' ? -i : i) * d, y: T.y };
      k.el.style.zIndex = 30 + i; place(k.el, p.x, p.y, t ? 180 : 0);
    }));
  }
  const mark = h('<div id="mark" class="abs" hidden></div>'), gaps = h('<div id="gaps"></div>');
  function layout() {
    if (!g.teams.length) return; const L = g.L;
    if (!(hover?.kind === 'tok') && !g.steal) mark.hidden = true;
    layoutTeam(0); layoutTeam(1); layoutTokens();
    zones.forEach((z, t) => { z.style.width = (L.rows[t].x1 - L.rows[t].x0) + 'px'; z.style.height = (L.rows[t].h || L.ch + 18) + 'px'; place(z, (L.rows[t].x0 + L.rows[t].x1) / 2, L.rows[t].y, t ? 180 : 0); });
    deckEl.style.width = (L.deck.w || L.cw) + 'px'; deckEl.style.height = (L.deck.h || L.ch) + 'px'; place(deckEl, L.deck.x, L.deck.y, L.deck.r || 0);
    binEl.style.width = (L.bin.w || L.cw * 1.4) + 'px'; binEl.style.height = (L.bin.h || L.ch * 1.2) + 'px'; place(binEl, L.bin.x, L.bin.y);
    bankEl.style.width = (L.bank.w || L.bank.r * 2) + 'px'; bankEl.style.height = (L.bank.h || L.bank.r * 2) + 'px'; place(bankEl, L.bank.x, L.bank.y);
    const mb = $('#menuBtn');
    if (mb && L.menu) {
      mb.style.left = '0'; mb.style.top = '0'; mb.style.right = 'auto'; mb.style.bottom = 'auto';
      if (L.menu.w) mb.style.width = L.menu.w + 'px';
      if (L.menu.h) mb.style.height = L.menu.h + 'px';
      place(mb, L.menu.x, L.menu.y);
    }
    g.bin.forEach((s, i) => { s.el.style.zIndex = 3 + i; s.el.classList.remove('tight'); s.el.hidden = s.el.dataset.torn === '1' || i < g.bin.length - 4; place(s.el, L.bin.x + s.bx * L.cw, L.bin.y + s.by * L.cw, s.br); });
    const a = g.active; if (a && a.k == null && !a.drag) { const p = a.team == null ? L.deck : L.loose?.[a.team] || { x: L.W / 2, y: L.H / 2 + (a.team ? -1 : 1) * L.ch * .8 }; place(a.el, a.x ?? p.x, a.y ?? p.y, a.team ? 180 : 0); }
    layoutGaps(); skin.afterLayout?.(g);
  }
  // Tap targets in the rival's row while a steal is being aimed
  function layoutGaps() {
    gaps.innerHTML = ''; if (g.arming == null || !g.active) return;
    const t = g.active.team, cs = g.teams[t].cards, it = items(t).filter(o => o.kind !== 'mark'), os = offsets(t, it), L = g.L;
    const edge = i => i < 0 ? os[0].off - L.cw / 2 - L.gap : i >= it.length - 1 ? os[it.length - 1].off + L.cw / 2 + L.gap : os[i + 1].off - L.cw / 2 - L.gap / 2;
    for (let j = 0; j <= cs.length; j++) {
      if (j === g.active.k) continue;
      const at = it.findIndex(o => o.kind === 's' && o.i === j), p = toXY(t, j === cs.length ? edge(it.length - 1) : edge(at - 1));
      const b = h(`<button type="button" class="gap abs" aria-label="${tr('Steal here')}">${skin.gapHTML || ''}</button>`); gaps.append(b); place(b, p.x, p.y, t ? 180 : 0);
      b.addEventListener('click', () => commitSteal(g.arming, j));
    }
  }

  // ---------- elements ----------
  const zones = [0, 1].map(t => h(`<div class="zone abs" data-team="${t}">${skin.zoneHTML?.(t) || ''}</div>`));
  const deckEl = h(`<div id="deck" class="abs" role="button" aria-label="Deck: drag a card to your side">${skin.deckHTML?.() || `<div class="bk">${skin.backHTML()}</div>`}<b data-f="deck"></b></div>`);
  const binEl = h(`<div id="bin" class="abs">${skin.binHTML?.() || 'Bin'}</div>`), bankEl = h(`<div id="bank" class="abs">${skin.bankHTML?.() || 'Bank'}</div>`);
  play.append(...zones, binEl, bankEl, deckEl, mark, gaps); mark.innerHTML = skin.markHTML || '';
  function mkCard(s, up) {
    const el = h(`<div class="card abs${up ? ' flip' : ''}"><div class="in"><div class="bk">${skin.backHTML()}</div><div class="fc"></div></div></div>`);
    localize(el); s.el = el; if (up) face(s); play.append(el); return el;
  }
  function face(s) { s.el.querySelector('.fc').innerHTML = skin.faceHTML(s); s.el.style.setProperty('--dec', Math.floor(s.y / 10) * 10); s.el.dataset.dec = Math.floor(s.y / 10) * 10; skin.styleFace?.(s.el, s); }

  // ---------- seats: one control area per team, the top one rotated ----------
  g.seats = [0, 1].map(t => { const e = h(`<section class="seat" data-team="${t}"><div class="alarm" aria-hidden="true"><i></i><i></i><i></i></div>${skin.seatHTML(t)}</section>`); seatsEl.append(e); return e; });
  const fill = (r, f, v) => r.querySelectorAll(`[data-f="${f}"]`).forEach(e => { if (e.textContent !== String(v)) e.textContent = v; });
  const owned = t => g.tokens.filter(k => k.owner === t && !g.steal?.toks.includes(k)).length;
  const canSteal = e => { const a = g.active; return !!a && (a.st === 'placed' || a.st === 'window') && a.team === 1 - e && !g.steal && owned(e) >= set.price && g.teams[a.team].cards.length > 0; };
  /** Skipping: the first card of a turn is free, every further one costs a token (setting "skips"; 0 = always free). */
  const skipCost = t => (set.skips && g.skipped[t] >= set.skips ? 1 : 0);
  const canSkip = t => owned(t) >= skipCost(t);
  /** a team that wins with its next card */
  const near1 = t => g.phase === 'play' && !!g.teams[t] && g.teams[t].cards.length === set.target - 1;
  function seatState(t) {
    const a = g.active, o = g.teams[1 - t]?.name, tokens = s => tr(s + (set.price > 1 ? 's' : ''), { n: set.price }), mine = near1(t), theirs = near1(1 - t);
    if (g.phase === 'over') return ['over', '', ''];
    if (!a) return g.turn === t ? ['turn', tr(!g.deck.length ? 'The deck is empty' : mine ? 'One card to win!' : 'Your turn'), tr('Drag a card from the deck to your side')] : ['idle', tr(theirs ? '{o} needs one card!' : '{o} is up', { o }), tr('Get ready to steal')];
    if (a.st === 'revealed') return a.result ? (a.result.kind === 'correct' ? (a.team === t ? ['good', tr('Correct!'), tr('The card is yours')] : ['idle', tr('{o} got it', { o }), a.result.paid ? tr('Steal failed') : '']) : a.result.kind === 'stolen' ? (a.team === t ? ['bad', tr('Stolen!'), tr('{o} had the right spot', { o })] : ['good', tr('Stolen!'), tr('The card is yours')]) : (a.team === t ? ['bad', tr('Wrong spot'), tr('The card goes to the bin')] : ['idle', tr('{o} missed', { o }), a.result.paid ? tr('Your steal missed too') : ''])) : ['reveal', tr('And the year is…'), ''];
    if (a.team == null) return g.turn === t ? ['turn', tr('Drag it to your side'), ''] : ['idle', tr('{o} is up', { o }), ''];
    if (a.team === t) {
      const gest = set.controls === 'gestures';
      if (a.fail) return ['listen', tr('No sound from TIDAL'), tr('Tap the card to try again')];
      if (a.k == null) return ['listen', tr(mine ? 'This card can win it!' : 'Listen…'), tr(!canSkip(t) ? 'No skips left: slide it into your timeline' : skipCost(t) ? 'Slide into timeline, or skip for 1 token' : gest ? 'Slide into timeline, or bin to skip' : 'Slide the card into your timeline')];
      if (g.steal) return ['placed', tr('{o} is stealing!', { o }), tr(gest ? 'Double-tap the card to flip it' : 'Flip the card')];
      if (a.st === 'window') return ['window', tr('{o} can steal', { o }), tr('The card flips when time is up')];
      return ['placed', tr('Happy with the spot?'), tr(gest ? 'Move or double-tap to flip' : 'Move the card or flip it')];
    }
    if (g.arming === t) return ['arming', tr('Where does it really go?'), tr('Tap a gap in their timeline')];
    if (g.steal) return ['stealing', tr('Steal is on'), tr('Waiting for the flip')];
    if (a.st === 'window') return ['rival', tr(theirs ? 'Steal it or they win!' : 'Wrong spot? Steal it!'), tokens('Costs {n} token')];
    if (a.k != null) return canSteal(t) ? ['rival', tr(theirs ? '{o} could win now!' : '{o} placed the card', { o }), theirs ? tr('Wrong spot? Steal it or they win!') : tokens('Steal it for {n} token')] : ['idle', tr(theirs ? '{o} could win now!' : '{o} placed the card', { o }), owned(t) < set.price ? tr('Not enough tokens to steal') : ''];
    return ['idle', tr(theirs ? '{o} plays for the win!' : '{o} is listening', { o }), theirs ? tr('Get ready to steal') : ''];
  }
  function refresh() {
    if (!g.teams.length) return; const a = g.active;
    g.seats.forEach((s, t) => {
      const [st, big, sub] = seatState(t), T = g.teams[t]; s.dataset.state = st;
      fill(s, 'name', T.name); fill(s, 'score', T.cards.length); fill(s, 'target', set.target); fill(s, 'tokens', owned(t)); fill(s, 'hint', big); fill(s, 'sub', sub); fill(s, 'deck', g.deck.length);
      const me = a?.team === t, en = {
        play: me && a.au !== 'done' && a.st !== 'revealed', flip: me && a.st === 'placed', skip: me && (a.st === 'loose' || a.st === 'placed') && !g.steal && canSkip(t),
        steal: canSteal(t) || g.arming === t || (g.steal?.by === t && a?.st !== 'revealed'), pass: a?.st === 'window' && a.team === 1 - t && g.arming !== t, draw: !a && g.turn === t && g.phase === 'play',
      };
      for (const k in en) s.querySelectorAll(`[data-act="${k}"]`).forEach(b => { b.disabled = !en[k]; });
      fill(s, 'playLabel', tr(!a || a.au === 'idle' ? 'Play' : a.au === 'playing' ? 'Pause' : a.au === 'paused' ? 'Play' : 'Played'));
      fill(s, 'stealLabel', tr(g.arming === t || g.steal?.by === t ? 'Cancel steal' : 'Steal'));
      s.dataset.audio = me ? a.au : 'none';
      // warning tape on the side that has to act: still when the rival needs one card, moving while that card is in play
      const up = near1(1 - t) && (a ? a.team === 1 - t && a.st !== 'revealed' : g.turn === 1 - t); s.dataset.alarm = !up ? '' : a ? 'now' : 'soon'; s.dataset.near = near1(t) ? '1' : '';
    });
    root.dataset.turn = g.active?.team ?? g.turn; root.dataset.phase = g.phase;
    deckEl.classList.toggle('locked', !!a || !g.deck.length); fill(deckEl, 'deck', g.deck.length); deckEl.style.setProperty('--left', g.deck.length);
    fill(binEl, 'bin', g.bin.length); $('#devbar').hidden = !set.dev || g.phase !== 'play';
    $('#peekbox').textContent = peek ? (a ? `${a.s.a} – ${a.s.t} (${a.s.y})` : 'No card in play') : '';
    emit('refresh');
  }
  const update = () => { layout(); refresh(); };

  // ---------- dragging (one gesture per pointer) ----------
  let lastDragEnd = 0;
  function drag(el, e, o) {
    e.preventDefault(); e.stopPropagation(); unlock();
    const sx = e.clientX, sy = e.clientY, ox = sx - el._x, oy = sy - el._y, id = e.pointerId; let moved = false;
    const mv = ev => { if (ev.pointerId !== id) return; if (!moved) { if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < 8) return; moved = true; el.classList.add('drag'); o.start?.(); } o.move(ev.clientX - ox, ev.clientY - oy, ev.clientX, ev.clientY); };
    const up = ev => { if (ev.pointerId !== id) return; removeEventListener('pointermove', mv); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); el.classList.remove('drag'); unlock(); if (moved) lastDragEnd = performance.now(); moved && ev.type !== 'pointercancel' ? o.drop(ev.clientX - ox, ev.clientY - oy, ev.clientX, ev.clientY) : moved ? o.cancel?.() : o.tap?.(); };
    addEventListener('pointermove', mv); addEventListener('pointerup', up); addEventListener('pointercancel', up);
  }
  const L_ = () => g.L, near = (t, py) => Math.abs(py - L_().rows[t].y) < (L_().rows[t].grab || L_().ch * .85);
  const inBin = (x, y) => Math.abs(x - L_().bin.x) < (L_().bin.w || L_().cw * 1.4) / 2 + 16 && Math.abs(y - L_().bin.y) < (L_().bin.h || L_().ch * 1.2) / 2 + 16;
  const inBank = (x, y) => L_().bank.w
    ? Math.abs(x - L_().bank.x) < L_().bank.w / 2 + 16 && Math.abs(y - L_().bank.y) < (L_().bank.h || L_().bank.r * 2) / 2 + 16
    : Math.hypot(x - L_().bank.x, y - L_().bank.y) < L_().bank.r + 14;
  const same = (a, b) => (!a && !b) || (a && b && a.t === b.t && a.k === b.k && a.kind === b.kind);
  function setHover(n) { if (same(n, hover)) return; hover = n; zones.forEach((z, t) => z.classList.toggle('hot', hover?.t === t)); if (hover) emit('hover', hover); mark.hidden = !(hover?.kind === 'tok') && !g.steal; layoutTeam(0); layoutTeam(1); }

  // ---------- cards ----------
  deckEl.addEventListener('pointerdown', e => { if (g.phase !== 'play' || g.active) return; unlock(); const a = draw(); if (a) grab(e); });
  function draw() {
    if (!g.deck.length) { const [a, b] = g.teams.map(t => t.cards.length); win(a === b ? -1 : a > b ? 0 : 1, 'The deck ran out.'); return null; }
    const s = g.deck.pop(), el = mkCard(s, false); el.classList.add('live'); el.style.setProperty('--d', set.clip + 's');
    el.style.transition = 'none'; place(el, g.L.deck.x, g.L.deck.y, 0); void el.offsetWidth; el.style.transition = '';
    const a = g.active = { s, el, team: null, k: null, st: 'loose', au: 'idle', left: 0, t0: 0 };
    el.addEventListener('pointerdown', grab); g.progress = 0; emit('draw', { card: el }); refresh(); return a;
  }
  function take(a, t) { if (a.team === t) return; a.team = t; g.turn = t; emit('take', { team: t, card: a.el }); if (near1(t)) for (const w of [0, .22, .9, 1.12]) sfx.tone(74, .16, { vol: .42, slide: 46, when: w }); }
  function grab(e) {
    const a = g.active; if (!a || a.st === 'revealed' || g.phase !== 'play') return;
    const el = a.el, locked = !!g.steal || a.st === 'window';
    drag(el, e, {
      tap() {
        if (a.team == null) { take(a, g.turn); update(); startClip(); return; }
        const now = performance.now();
        if (a.st === 'placed' && now - (a.lastTap || 0) < 420) { a.lastTap = 0; return askFlip(); }
        a.lastTap = now; toggleClip();
      },
      start() { if (locked) return; a.drag = true; a.k = null; a.st = 'loose'; if (g.arming != null) g.arming = null; el.style.zIndex = 100; layoutGaps(); emit('grab', { card: el }); refresh(); },
      move(x, y, px, py) {
        if (locked) return; const t = py < g.L.H / 2 ? 1 : 0, bin = a.team != null && inBin(px, py) && canSkip(a.team); place(el, x, y, t ? 180 : 0);
        setHover(!bin && near(t, py) ? { t, k: insertIndex(t, px), kind: 'card' } : null); binEl.classList.toggle('hot', bin);
      },
      cancel() { this.drop(el._x, el._y, el._x, el._y); },
      drop(x, y, px, py) {
        if (locked) return; a.drag = false; binEl.classList.remove('hot'); const t = py < g.L.H / 2 ? 1 : 0, hv = hover; setHover(null);
        if (hv) { take(a, hv.t); a.k = hv.k; a.st = 'placed'; a.x = a.y = null; emit('place', { team: hv.t, k: hv.k, card: el }); }
        else if (inBin(px, py) && a.team != null && canSkip(a.team)) return discard();
        else { if (Math.abs(py - g.L.H / 2) > g.L.ch * .45) take(a, t); a.x = clamp(x, g.L.cw / 2, g.L.W - g.L.cw / 2); a.y = clamp(y, g.L.ch / 2, g.L.H - g.L.ch / 2); if (a.team == null) { a.x = a.y = null; } }
        update(); if (a.team != null && a.au === 'idle') startClip();
      },
    });
  }
  function binIt(s) { s.bx = jit(.16); s.by = jit(.16); s.br = jit(24); s.el.classList.remove('live', 'good', 'bad'); if (!s.el.classList.contains('flip')) { face(s); s.el.classList.add('flip'); } g.bin.push(s); }
  function discard() {
    const a = g.active; if (!a || (a.team != null && !canSkip(a.team))) return; endClip();
    if (a.team != null) { if (skipCost(a.team)) { const k = g.tokens.find(k => k.owner === a.team); k.owner = null; own(k); emit('token', { owner: null, token: k.el }); } g.skipped[a.team]++; }
    g.active = null; g.arming = null; binIt(a.s); emit('skip', { card: a.el, song: a.s }); update(); }

  // ---------- clip ----------
  function startClip() {
    const a = g.active; if (!a || a.au !== 'idle') return; a.left = set.clip * 1000; a.au = 'playing'; a.loading = true; a.fail = false; a.el.classList.add('play', 'paused');
    clipStart(a.s, set.clip, set.start, {
      playing() { if (g.active !== a || a.au === 'done') return; a.fails = 0; heard(a.s); a.loading = false; a.t0 = Date.now(); a.el.classList.remove('paused'); clearTimeout(stopT); stopT = setTimeout(finish, a.left); emit('play', { team: a.team, card: a.el }); refresh(); if (!menuEl.hidden) toggleClip(); },
      ended() { if (g.active === a) finish(); }, failed() { if (g.active === a) noSound(a); },
    });
    refresh();
  }
  // TIDAL could not play the song. Broken off halfway: the clip is simply over. No sound at all: the face-down card quietly becomes
  // the next song of the deck (nobody has heard or seen it, so its place and a steal stay). Three in a row: it is the connection, not the songs.
  function noSound(a) {
    if (!a.loading) return finish();
    a.el.classList.remove('play', 'paused'); a.au = 'idle'; a.loading = false; a.fails = (a.fails || 0) + 1; console.warn('TIDAL could not play', a.s.tid, a.s.a, '-', a.s.t);
    if (a.fails < 3 && g.deck.length) { const s = g.deck.pop(); s.el = a.el; a.s.el = null; a.s = s; return startClip(); }
    a.fails = 0; a.fail = true; emit('pause', { team: a.team }); refresh();
  }
  function toggleClip() {
    const a = g.active; if (!a || a.team == null) return; if (a.au === 'idle') return startClip(); if (a.loading) return;
    if (a.au === 'playing') { clearTimeout(stopT); a.left -= Date.now() - a.t0; a.au = 'paused'; a.el.classList.add('paused'); clipPause(); emit('pause', { team: a.team }); }
    else if (a.au === 'paused') { a.au = 'playing'; a.t0 = Date.now(); a.el.classList.remove('paused'); clipResume(); stopT = setTimeout(finish, Math.max(0, a.left)); emit('play', { team: a.team, card: a.el, resumed: true }); }
    refresh();
  }
  function finish() { const was = g.active?.au; endClip(); if (was === 'playing') emit('clipEnd', { team: g.active?.team }); refresh(); }
  function endClip() { clearTimeout(stopT); clipStop(); const a = g.active; if (a) { a.el.classList.remove('play', 'paused'); if (a.au !== 'idle') { a.au = 'done'; a.el.classList.add('done'); } } }

  // ---------- flip, steal window, steal ----------
  function askFlip() {
    const a = g.active; if (!a || a.st !== 'placed') return;
    if (set.window && !g.steal && canSteal(1 - a.team)) { a.st = 'window'; winLeft = set.window * 1000; tickWindow(); emit('window', { team: a.team, rival: 1 - a.team, seconds: set.window }); refresh(); return; }
    reveal();
  }
  function tickWindow() {
    clearInterval(winT); let last = performance.now(); g.windowLeft = winLeft / 1000; g.seats.forEach(s => fill(s, 'count', Math.ceil(winLeft / 1000)));
    winT = setInterval(() => { const n = performance.now(); if (g.phase === 'play' && g.arming == null && menuEl.hidden) winLeft -= n - last; last = n; g.windowLeft = Math.max(0, winLeft / 1000); root.style.setProperty('--window', clamp(winLeft / (set.window * 1000), 0, 1)); g.seats.forEach(s => fill(s, 'count', Math.ceil(g.windowLeft))); if (winLeft <= 0) { clearInterval(winT); reveal(); } }, 60);
  }
  function armSteal(e) {
    if (g.steal?.by === e) { g.steal = null; emit('unsteal', { by: e }); return update(); }
    if (g.arming === e) { g.arming = null; return update(); }
    if (!canSteal(e)) return; g.arming = e; emit('arm', { by: e }); update();
  }
  function commitSteal(e, j, first) {
    const a = g.active; if (!a || !canSteal(e) || j === a.k) return;
    const mineT = g.tokens.filter(k => k.owner === e), toks = [...(first ? [first] : []), ...mineT.filter(k => k !== first)].slice(0, set.price);
    g.steal = { t: a.team, by: e, j, toks }; g.arming = null; emit('steal', { by: e, team: a.team, j }); update();
    if (a.st === 'window') { clearInterval(winT); setTimeout(() => { if (g.active === a && a.st === 'window') { if (g.steal) reveal(); else { a.st = 'placed'; refresh(); } } }, 1100); }
  }
  async function reveal() {
    const a = g.active; if (!a || a.st === 'revealed' || a.k == null) return; const run = g.run, t = a.team, e = 1 - t, cs = g.teams[t].cards, s = a.s, st = g.steal;
    clearInterval(winT); g.arming = null; a.st = 'revealed'; endClip(); face(s);
    const ok = fits(cs, a.k, s.y), okE = !!st && !ok && fits(cs, st.j, s.y), result = { kind: ok ? 'correct' : okE ? 'stolen' : 'wrong', paid: !!st, team: t, by: e };
    update(); emit('reveal', { card: a.el, song: s, team: t });
    // The skin flips the card and shows the year; it must not show who was right. Its promise ends the suspense.
    try { await (skin.reveal ? skin.reveal({ card: a.el, song: s, team: t, g, wait }) : (a.el.classList.add('flip'), wait(1000))); } catch (err) { console.error(err); a.el.classList.add('flip'); }
    a.el.classList.add('flip'); if (run !== g.run) return;
    a.result = result; a.el.classList.add(result.kind === 'wrong' ? 'bad' : 'good'); refresh(); emit('verdict', { ...result, card: a.el, song: s });
    await wait(skin.verdictMs ?? 1400); if (run !== g.run) return;
    const w = result.kind === 'correct' ? t : result.kind === 'stolen' ? e : null;
    if (w === t) cs.splice(a.k, 0, s); else if (w === e) { const ec = g.teams[e].cards; let i = ec.findIndex(x => x.y > s.y); if (i < 0) i = ec.length; ec.splice(i, 0, s); }
    a.el.classList.remove('live'); g.active = null; if (st) { st.toks.forEach(k => { k.owner = null; own(k); }); g.steal = null; } if (w == null) binIt(s); g.turn = e; g.skipped = [0, 0];
    setTimeout(() => s.el.classList.remove('good', 'bad'), 900); emit('settled', { winner: w, card: s.el, song: s }); emit('turn', { team: g.turn }); update();
    if (w != null && g.teams[w].cards.length >= set.target) setTimeout(() => { if (run === g.run) win(w); }, 900);
  }

  // ---------- tokens ----------
  function own(k) { k.el.dataset.owner = k.owner ?? ''; }
  function mkTok(owner) {
    const el = h(`<div class="tok abs">${skin.tokenHTML?.() || ''}</div>`); play.append(el); const k = { el, owner, ang: Math.random() * 6.3, rad: Math.sqrt(Math.random()) }; own(k); g.tokens.push(k);
    el.addEventListener('pointerdown', e => {
      if (g.phase !== 'play' || g.steal?.toks.includes(k)) return;
      drag(el, e, {
        start() { k.drag = true; el.style.zIndex = 110; emit('tokenGrab', { token: el }); },
        move(x, y, px, py) {
          place(el, x, y); const t = py < g.L.H / 2 ? 1 : 0; let hv = null;
          if (k.owner != null && k.owner !== t && near(t, py) && canSteal(k.owner) && g.active.team === t) { const j = insertIndex(t, px); if (j !== g.active.k) hv = { t, k: j, kind: 'tok' }; }
          setHover(hv); bankEl.classList.toggle('hot', inBank(px, py));
        },
        cancel() { k.drag = false; setHover(null); update(); },
        drop(x, y, px, py) {
          k.drag = false; bankEl.classList.remove('hot'); const hv = hover; setHover(null); const t = py < g.L.H / 2 ? 1 : 0, rival = g.active && g.active.team === t && near(t, py) && k.owner === 1 - t;
          if (hv) return commitSteal(k.owner, hv.k, k);
          const before = k.owner; if (inBank(px, py)) k.owner = null; else if (!rival && (k.owner == null || Math.abs(py - g.L.H / 2) > g.L.H * .12)) k.owner = t;
          if (k.owner !== before) { own(k); emit('token', { owner: k.owner, token: el }); } update();
        },
        tap() { if (g.arming == null && k.owner != null && canSteal(k.owner)) armSteal(k.owner); },
      });
    });
    return k;
  }

  // ---------- game flow ----------
  function win(t, note = '') {
    endClip(); g.active = null; g.phase = 'over'; refresh();
    const info = { winner: t, note, teams: g.teams.map(x => ({ name: x.name, cards: x.cards.length, songs: x.cards })), target: set.target };
    info.note = note && tr(note); winEl.innerHTML = skin.winHTML(info); localize(winEl, 'ol,.fan,.lml,[data-song]'); winEl.hidden = false; emit('win', { ...info, root: winEl });
  }
  function reset() { sfx.hush(); g.run++; clearInterval(winT); clearTimeout(stopT); clipStop(); play.querySelectorAll('.card,.tok').forEach(e => e.remove()); g.active = g.steal = g.arming = null; hover = null; mark.hidden = true; g.bin = []; g.tokens = []; g.skipped = [0, 0]; }
  /** opts (tests, demos): deal: [cards, cards], tokens: [n, n], songs */
  function start(opts = {}) {
    scrollTo(0, 0); root.querySelector('#tidalAuth')?.remove();
    const pool = opts.songs || pick(songs, set); if (pool.length < 6) return;
    reset(); emit('reset'); newGame(); g.deck = buildDeck(pool); g.teams = [0, 1].map(i => ({ name: set['n' + i].trim() || tr('Team ' + (i + 1)), cards: [] }));
    measure(); root.classList.add('still'); root.dataset.controls = set.controls; g.phase = 'play'; g.turn = opts.turn ?? (Math.random() < .5 ? 0 : 1);
    const deal = opts.deal || [1, 1]; g.teams.forEach((T, t) => { for (let i = 0; i < deal[t]; i++) { const s = g.deck.pop(); if (!s) break; T.cards.push(s); mkCard(s, true); place(s.el, g.L.deck.x, g.L.deck.y, 0); } T.cards.sort((a, b) => a.y - b.y); });
    const tk = opts.tokens || [set.tokens, set.tokens]; for (let i = 0; i < 12; i++) { const k = mkTok(i < tk[0] ? 0 : i < tk[0] + tk[1] ? 1 : null); place(k.el, g.L.bank.x, g.L.bank.y); }
    menuEl.hidden = true; winEl.hidden = true; place(deckEl, g.L.deck.x, g.L.deck.y); refresh(); void root.offsetWidth; root.classList.remove('still');
    emit('start'); emit('turn', { team: g.turn }); requestAnimationFrame(() => requestAnimationFrame(update));
  }

  // ---------- menu model ----------
  let sized = {};
  const m = {
    set, get cats() { return cats; }, get inGame() { return g.phase === 'play'; },
    get cat() { return cats.find(c => c.id === set.cat); },
    /** the main genre whose subgenres are on show, or null for the list of main genres */
    get open() { return openCat; },
    get catLabel() {
      const ls = activeCats().map(id => cats.find(c => c.id === id)?.label).filter(Boolean);
      return !ls.length ? '…' : ls.length === 1 ? ls[0] : ls.length === 2 ? `${ls[0]} + ${ls[1]}` : `${ls[0]} + ${ls[1]} +${ls.length - 2}`;
    },
    get span() { const ys = songs.map(s => s.y); return ys.length ? [Math.min(...ys), Math.max(...ys)] : [1960, 2026]; },
    /** songs per year at this difficulty, for a histogram: [[year, count], ...] over the whole span */
    get histogram() { const n = {}; for (const s of pick(songs, { ...set, y0: 0, y1: 9999 })) n[s.y] = (n[s.y] || 0) + 1; const [a, b] = m.span; return Array.from({ length: b - a + 1 }, (_, i) => [a + i, n[a + i] || 0]); },
    get count() { return pick(songs, set).length; }, get loading() { return loading; }, get ready() { return !loading && m.count >= 6; },
    /** cards in one game's deck (the rules per year and artist leave out many songs), or 0 while loading */
    get deckSize() { const p = pick(songs, set), k = `${set.diff}|${set.y0}|${set.y1}|${p.length}`; if (sized.of !== songs || sized.k !== k) sized = { of: songs, k, n: p.length ? buildDeck(p).length : 0 }; return sized.n; },
    get status() { return loading ? tr('Loading songs…') : loadErr ? tr(loadErr) : tr('{n} songs, {d} per game', { n: m.count, d: m.deckSize }); },
    get account() { return tidalUser ? `TIDAL: ${tidalUser.username}` : tr(__DEMO__ ? 'Design preview: stand-in tunes instead of the real songs' : 'No TIDAL login: stand-in tunes'); },
    async change(key, val) {
      set[key] = val; if (key === 'cat' && val) openCat = openOf(val); if (key === 'mix' && !val.length && !set.cat) set.cat = DEF.cat;
      if (key === 'lang') applyLang(val);
      if (key === 'sound') sfx.on = val; if (key === 'controls') root.dataset.controls = val;
      try { localStorage.setItem('tb_designs', JSON.stringify(set)); } catch { /* private mode */ }
      if (key === 'mix' || key === 'cat') await loadCat();
      syncMenu(); emit('setting', { key, val });
    },
  };
  g.menu = m;
  let openCat = null; const openOf = id => cats.find(c => c.id === id)?.parent || (cats.some(c => c.parent === id) ? id : null);
  const catSig = () => [...activeCats()].sort().join(',');
  async function loadCat() {
    loading = true; loadErr = ''; syncMenu(); const sig = catSig();
    try { const l = await loadSongs(activeCats()); if (sig !== catSig()) return; songs = l; const [a, b] = m.span; if (set.yCat !== sig || set.y0 < a || set.y1 > b || !set.y0) { set.y0 = a; set.y1 = b; set.yCat = sig; } } catch (e) { songs = []; loadErr = 'Songs could not be loaded'; console.warn(e); }
    loading = false; syncMenu();
  }
  function applyLang(l) {
    setLang(l); set.lang = l; teamNames(); for (const c of cats) c.label = tr(c.en);
    for (const i of menuEl.querySelectorAll('[data-input]')) i.value = set[i.dataset.input];
    localize(root, '#win'); refresh(); emit('lang');
  }
  // Generic bindings so every skin's menu works the same: see CONTRACT.md
  function buildMenu() {
    menuEl.innerHTML = skin.menuHTML(m);
    // Settings: the skin's own panel of extra options, shown as a window over the menu
    const more = menuEl.querySelector('[data-more]');
    if (more) {
      // the language comes first, in the same dress as the skin's other settings
      const like = more.querySelector('[data-opts="sound"]').parentElement, row = like.cloneNode(true), first = more.querySelector('[data-opts="clip"]').parentElement;
      row.querySelector('[data-opts]').dataset.opts = 'lang'; row.querySelector('h2,h3,.lb').textContent = 'Language'; first.before(row);
      const skips = like.cloneNode(true); skips.querySelector('[data-opts]').dataset.opts = 'skips'; skips.querySelector('h2,h3,.lb').textContent = 'Skips per turn'; like.before(skips);
      const pop = h('<div id="settings" data-settings hidden><div class="set-box" role="dialog" aria-modal="true" aria-label="Settings"><header><h2>Settings</h2><button type="button" class="set-x" data-act="more" aria-label="Close settings"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19"/></svg></button></header></div></div>');
      more.removeAttribute('data-more'); more.hidden = false; more.classList.add('set-body'); pop.firstChild.append(more); menuEl.append(pop);
      pop.addEventListener('click', e => { if (e.target === pop) pop.hidden = true; });
    }
    menuEl.querySelectorAll('[data-cats]').forEach(e => { if (!e.parentElement?.querySelector('[data-mix]')) e.insertAdjacentElement('afterend', h('<div class="mix-bar" data-mix></div>')); });
    menuEl.querySelectorAll('[data-opts]').forEach(e => { const k = e.dataset.opts; e.setAttribute('role', 'group'); e.innerHTML = OPTS[k].map(([v, l], i) => `<button type="button" data-set="${k}" data-i="${i}">${skin.optHTML?.(k, v, l) ?? esc(l)}</button>`).join(''); });
    menuEl.querySelectorAll('[data-input]').forEach(e => { e.value = set[e.dataset.input]; e.addEventListener('input', () => { set[e.dataset.input] = e.value; m.change(e.dataset.input, e.value); }); });
    const lookBtns = list => list.map(([id, l]) => `<button type="button" data-look="${id}" aria-pressed="${id === skin.id}">${l}</button>`).join('');
    menuEl.querySelectorAll('[data-looks]').forEach(e => { e.setAttribute('role', 'group'); e.innerHTML = lookBtns(LOOKS); });
    menuEl.querySelectorAll('[data-legacy]').forEach(e => { e.setAttribute('role', 'group'); e.innerHTML = lookBtns(LEGACY); });
    skin.menuMount?.(menuEl, m, g); localize(root);
  }
  function syncMenu() {
    if (!menuEl.firstChild) return;
    const mixed = new Set(set.mix), openNow = openCat;
    menuEl.querySelectorAll('[data-cats]').forEach(e => {
      const sig = cats.length + set.lang; if (e.dataset.sig !== sig) { e.dataset.sig = sig; e.innerHTML = `<button type="button" class="cat-back" data-act="catback" aria-label="${tr('Back to all genres')}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12H4M11 5l-7 7 7 7"/></svg></button>` + cats.map(c => `<button type="button" data-cat="${esc(c.id)}"${c.parent ? ` data-parent="${esc(c.parent)}"` : ''}>${skin.catHTML?.(c) ?? `${esc(c.label)}`}</button>`).join(''); }
      e.querySelectorAll('[data-cat]').forEach(b => {
        const id = b.dataset.cat, up = b.dataset.parent;
        b.setAttribute('aria-pressed', id === set.cat || (!openNow && !!set.cat && m.cat?.parent === id));
        b.classList.toggle('in-mix', mixed.has(id));
        b.hidden = openNow ? id !== openNow && up !== openNow : !!up;
      });
      e.classList.toggle('sub', !!openNow); e.querySelector('.cat-back').hidden = !openNow;
      if (e.dataset.open !== (openNow || '')) { e.dataset.open = openNow || ''; e.scrollTop = 0; }
      const more = () => e.classList.toggle('more-below', e.scrollHeight - e.clientHeight - e.scrollTop > 4);
      if (!e.dataset.fade) { e.dataset.fade = 1; e.addEventListener('scroll', more, { passive: true }); }
      requestAnimationFrame(more);
    });
    menuEl.querySelectorAll('[data-mix]').forEach(box => {
      box.dataset.active = set.mix.length > 0;
      const pick = set.cat && !mixed.has(set.cat) ? set.cat : null;
      box.innerHTML = set.mix.length
        ? [...set.mix, ...(pick ? [pick] : [])].map(id => { const lb = cats.find(c => c.id === id)?.label || id; return `<span class="mix-chip${id === pick ? ' pick' : ''}" data-mix-id="${esc(id)}"><b>${esc(lb)}</b><button type="button" class="mix-x" data-unmix="${esc(id)}" aria-label="${esc(tr('Remove {o}', { o: lb }))}">×</button></span>`; }).join('')
        : `<span class="mix-hint">${tr('Drag here to play with multiple genres')}</span>`;
    });
    menuEl.querySelectorAll('[data-set]').forEach(b => b.setAttribute('aria-pressed', OPTS[b.dataset.set][+b.dataset.i][0] === set[b.dataset.set]));
    menuEl.querySelectorAll('[data-years]').forEach(e => {
      const [a, b] = m.span; if (!e.firstChild) { e.innerHTML = '<div class="yr-hist"></div><div class="yr-band"></div><input type="range" aria-label="From year"><input type="range" aria-label="To year">'; const [p, q] = e.querySelectorAll('input'); const ch = () => { let x = +p.value, y = +q.value; if (x > y) [x, y] = [y, x]; set.y0 = x; m.change('y1', y); }; p.addEventListener('input', ch); q.addEventListener('input', ch); }
      const [p, q] = e.querySelectorAll('input'); for (const i of [p, q]) { i.min = a; i.max = b; } if (document.activeElement !== p && document.activeElement !== q) { p.value = set.y0; q.value = set.y1; }
      const hs = m.histogram, mx = Math.max(1, ...hs.map(x => x[1])); e.querySelector('.yr-hist').innerHTML = hs.map(([y, n]) => `<i class="${y >= set.y0 && y <= set.y1 ? 'on' : ''}" style="height:${(n / mx * 100).toFixed(0)}%"></i>`).join('');
      e.style.setProperty('--a', (set.y0 - a) / Math.max(1, b - a)); e.style.setProperty('--b', (set.y1 - a) / Math.max(1, b - a));
    });
    for (const [f, v] of [['y0', set.y0 || '…'], ['y1', set.y1 || '…'], ['status', m.status], ['count', m.count], ['account', m.account], ['catLabel', m.catLabel], ['go', tr(m.inGame ? 'New game' : 'Deal')], ['tidalBtn', tr(tidalUser ? 'Log out of TIDAL' : 'Log in with TIDAL')]]) fill(menuEl, f, v);
    menuEl.querySelectorAll('[data-act="tidal"]').forEach(b => { b.hidden = __DEMO__; });
    menuEl.querySelectorAll('[data-act="deal"]').forEach(b => { b.disabled = !m.ready; }); menuEl.querySelectorAll('[data-act="resume"],[data-ingame]').forEach(b => { b.hidden = !m.inGame; });
    menuEl.dataset.ingame = m.inGame; skin.menuSync?.(menuEl, m, g);
  }
  addEventListener('keydown', e => { const d = menuEl.querySelector('[data-settings]'); if (e.key === 'Escape' && d && !d.hidden) d.hidden = true; });
  function openMenu() { const d = menuEl.querySelector('[data-settings]'); if (d) d.hidden = true; scrollTo(0, 0); const a = g.active; if (a?.au === 'playing' && !a.loading) toggleClip(); winEl.hidden = true; menuEl.hidden = false; syncMenu(); emit('menu'); }

  function showTidalAuth(mode = 'login') {
    root.querySelector('#tidalAuth')?.remove();
    const box = h(`<section id="tidalAuth" role="dialog" aria-modal="true"><div class="ta-box"><div class="ta-lang" role="group" aria-label="Language / Nyelv">${LANGS.map(([l, n]) => `<button type="button" data-ta="lang" data-l="${l}" lang="${l}" aria-pressed="${l === set.lang}">${n}</button>`).join('')}</div><h2>${tr(mode === 'handoff' ? 'Almost done!' : 'Log in with TIDAL')}</h2>
      ${mode === 'handoff'
        ? `<p>${tr('iPadOS finished the TIDAL login in Safari, which can\'t see the home-screen app\'s data.')}</p><ol><li>${tr('Tap <b>Copy login code</b>.')}</li><li>${tr('Open the <b>Throwback</b> icon on your home screen.')}</li></ol><div class="ta-row"><button type="button" class="pri" data-ta="copy">${tr('Copy login code')}</button><button type="button" data-ta="start">${tr('Log in in Safari')}</button></div>`
        : `<p>${tr('Sign in with your TIDAL account to play real music clips. No subscription is necessary.')}</p><div class="ta-row"><button type="button" class="pri" data-ta="start">${tr('Log in with TIDAL')}</button></div>`}
    </div></section>`);
    root.append(box);
    box.addEventListener('click', async ev => {
      const act = ev.target.closest('[data-ta]')?.dataset.ta; if (!act) return;
      if (act === 'lang') { await m.change('lang', ev.target.closest('[data-l]').dataset.l); return showTidalAuth(mode); }
      if (act === 'start') { tidalMod?.startLogin(skin.id === 'posterwar' ? '' : `designs/${skin.id}.html`); return; }
      if (act === 'copy') { try { await navigator.clipboard.writeText(location.origin + location.pathname + location.search); ev.target.textContent = tr('Copied ✓ Open home-screen app'); } catch {} }
    });
  }

  // ---------- genre dragging + clicks ----------
  let peek = false, suppressCatClick = 0;
  const mixTarget = (x, y) => {
    for (const el of menuEl.querySelectorAll('[data-mix]')) {
      const r = el.getBoundingClientRect();
      if (x >= r.left - 18 && x <= r.right + 18 && y >= r.top - 18 && y <= r.bottom + 18) return el;
    }
    return null;
  };
  menuEl.addEventListener('pointerdown', e => {
    if (e.button > 0) return;
    const btn = e.target.closest('[data-cats] [data-cat]'); if (!btn) return;
    const sx = e.clientX, sy = e.clientY, id = e.pointerId, cid = btn.dataset.cat, boxed = set.mix.includes(cid);
    let moved = false, ghost = null, scroll = null; const list = btn.closest('[data-cats]'), t0 = performance.now();
    const mv = ev => {
      if (ev.pointerId !== id) return;
      if (scroll != null) { list.scrollTop = scroll + sy - ev.clientY; return; }
      if (!moved) {
        const dx = ev.clientX - sx, dy = ev.clientY - sy; if (Math.hypot(dx, dy) < 10) return;
        // a list that does not fit scrolls: swipe up, or a quick swipe down once it is scrolled; everything else picks the genre up
        const room = list.scrollHeight - list.clientHeight - list.scrollTop;
        if (Math.abs(dy) > Math.abs(dx) && (dy < 0 ? room > 1 : list.scrollTop > 1 && performance.now() - t0 < 220)) { scroll = list.scrollTop; return; }
        if (boxed) return;
        moved = true;
        btn.classList.add('cat-dragging');
        ghost = h(`<div id="catGhost">${esc(cats.find(c => c.id === cid)?.label || btn.textContent.trim())}</div>`);
        root.append(ghost);
      }
      ghost.style.left = ev.clientX + 'px'; ghost.style.top = ev.clientY + 'px';
      const hit = mixTarget(ev.clientX, ev.clientY);
      menuEl.querySelectorAll('[data-mix]').forEach(el => el.classList.toggle('hot', el === hit));
    };
    const up = ev => {
      if (ev.pointerId !== id) return;
      removeEventListener('pointermove', mv); removeEventListener('pointerup', up); removeEventListener('pointercancel', up);
      btn.classList.remove('cat-dragging');
      ghost?.remove();
      menuEl.querySelectorAll('[data-mix]').forEach(el => el.classList.remove('hot'));
      if (!moved && scroll == null) return;
      suppressCatClick = performance.now() + 250; if (scroll != null) return;
      if (ev.type === 'pointerup' && mixTarget(ev.clientX, ev.clientY) && !set.mix.includes(cid)) {
        unlock(); emit('press', { el: btn });
        set.cat = null; m.change('mix', [...set.mix, cid]); // what was tapped on the way here is not part of the deck
      }
    };
    addEventListener('pointermove', mv); addEventListener('pointerup', up); addEventListener('pointercancel', up);
  });
  const isFS = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
  function tryFullscreen() {
    if (isFS() || navigator.webdriver) return;
    const d = document.documentElement, f = d.requestFullscreen || d.webkitRequestFullscreen;
    if (!f) return;
    try { const p = f.call(d, { navigationUI: 'hide' }); p?.catch?.(() => {}); } catch { try { f.call(d); } catch {} }
  }
  function toggleFullscreen() {
    if (isFS()) {
      const ex = document.exitFullscreen || document.webkitExitFullscreen;
      try { ex?.call(document)?.catch?.(() => {}); } catch {}
    } else {
      const d = document.documentElement, f = d.requestFullscreen || d.webkitRequestFullscreen;
      if (!f) return;
      try { const p = f.call(d, { navigationUI: 'hide' }); p?.catch?.(() => {}); } catch { try { f.call(d); } catch {} }
    }
  }
  root.addEventListener('click', e => {
    const b = e.target.closest('[data-act],[data-set],[data-cat],[data-unmix],[data-look]'); if (!b || b.disabled) return; unlock();
    if (b.dataset.look) {
      if (b.dataset.look !== skin.id) {
        const id = b.dataset.look;
        location.href = __DEMO__ ? `./${id}.html` : (id === 'posterwar' ? import.meta.env.BASE_URL : `${import.meta.env.BASE_URL}designs/${id}.html`);
      }
      return;
    }
    if (b.dataset.unmix) { emit('press', { el: b }); return b.dataset.unmix === set.cat && !set.mix.includes(set.cat) ? m.change('cat', null) : m.change('mix', set.mix.filter(c => c !== b.dataset.unmix)); }
    if (b.dataset.cat) { if (performance.now() < suppressCatClick) return; emit('press', { el: b }); const id = b.dataset.cat; if (!set.mix.includes(id)) return m.change('cat', id); openCat = openOf(id); return syncMenu(); }
    if (b.dataset.set) { emit('press', { el: b }); return m.change(b.dataset.set, OPTS[b.dataset.set][+b.dataset.i][0]); }
    const t = +(b.closest('.seat')?.dataset.team ?? 0), act = b.dataset.act;
    if (act === 'menu' && performance.now() - lastDragEnd < 350) return;
    emit('press', { el: b, act, team: t });
    ({
      play: toggleClip, flip: askFlip, skip: discard, steal: () => armSteal(t), pass: () => { winLeft = 0; }, draw: () => { const a = draw(); if (a) { take(a, t); update(); startClip(); } },
      menu: openMenu, resume: () => { menuEl.hidden = true; refresh(); }, deal: () => { tryFullscreen(); start(); }, again: () => { tryFullscreen(); start(); }, tomenu: () => { sfx.hush(); winEl.hidden = true; openMenu(); },
      fullscreen: toggleFullscreen,
      tidal: () => { if (!tidalMod) return; if (tidalUser) { tidalMod.doLogout(); tidalUser = null; source.tidal = null; syncMenu(); } else showTidalAuth('login'); },
      more: () => { const d = menuEl.querySelector('[data-settings]'); if (d) d.hidden = !d.hidden; },
      catback: () => { openCat = null; syncMenu(); },
      dev: () => { if (set.dev) return m.change('dev', false); if (window.prompt('Developer password:') === '69420') m.change('dev', true); },
      peek: () => { peek = !peek; refresh(); },
      obscure: () => { if (!g.active) return; const s = g.active.s, l = JSON.parse(localStorage.getItem('throwback.obscure') || '[]'); if (!l.some(x => x.tid === s.tid)) l.push({ cat: activeCats().join(','), a: s.a, t: s.t, y: s.y, tid: s.tid }); localStorage.setItem('throwback.obscure', JSON.stringify(l)); b.textContent = `${l.length} marked`; },
    })[act]?.();
  });
  root.addEventListener('contextmenu', e => e.preventDefault());

  // The rating page shows its Close button only while this menu is open
  if (parent !== window) { const tell = () => parent.postMessage({ tbMenu: !menuEl.hidden }, '*'); new MutationObserver(tell).observe(menuEl, { attributes: true, attributeFilter: ['hidden'] }); }

  // ---------- frame loop and boot ----------
  let lastF = performance.now();
  function frame(now) {
    const a = g.active, playing = a?.au === 'playing' && !a.loading, sg = signal(playing), dt = Math.min(.1, (now - lastF) / 1000); lastF = now;
    g.progress = !a || a.au === 'idle' ? 0 : a.au === 'done' ? 1 : clamp(1 - (a.left - (playing ? Date.now() - a.t0 : 0)) / (set.clip * 1000), 0, 1);
    root.style.setProperty('--progress', g.progress.toFixed(4));
    try { skin.frame?.({ now: now / 1000, dt, playing, progress: g.progress, level: sg.level, beat: sg.beat, g }); } catch (e) { console.error(e); skin.frame = null; }
    requestAnimationFrame(frame);
  }
  const editing = () => ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName);
  function syncBg(explicitColor) {
    const bg = explicitColor || skin.bgColor?.(g) || getComputedStyle(document.documentElement).getPropertyValue('--table-bg').trim() || getComputedStyle(document.body).backgroundColor;
    if (bg && bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent') {
      document.documentElement.style.backgroundColor = bg;
      document.body.style.backgroundColor = bg;
      const m = document.querySelector('meta[name="theme-color"]'); if (m) m.content = bg;
    }
  }
  function resync() {
    if (!editing()) { scrollTo(0, 0); document.documentElement.scrollTop = 0; document.body.scrollTop = 0; }
    measure(); root.classList.add('still'); update(); skin.onResize?.(g); void root.offsetWidth; root.classList.remove('still');
  }
  addEventListener('resize', resync);
  addEventListener('orientationchange', () => { resync(); setTimeout(resync, 150); setTimeout(resync, 400); });
  addEventListener('pageshow', () => { resync(); setTimeout(resync, 150); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { resync(); setTimeout(resync, 150); } });
  document.addEventListener('fullscreenchange', () => { resync(); setTimeout(resync, 150); });
  document.addEventListener('webkitfullscreenchange', () => { resync(); setTimeout(resync, 150); });
  visualViewport?.addEventListener('resize', resync);
  visualViewport?.addEventListener('scroll', () => { if (!editing()) scrollTo(0, 0); });
  addEventListener('focusout', () => { setTimeout(resync, 60); setTimeout(resync, 250); });
  async function boot() {
    measure(); syncBg(); skin.mount?.(scene, g); buildMenu(); menuEl.hidden = false; syncMenu(); requestAnimationFrame(frame);
    setTimeout(resync, 150); setTimeout(resync, 500);
    if (!__DEMO__) {
      try {
        tidalMod = await import('../tidal.js'); await tidalMod.initTidal();
        const r = await tidalMod.handleRedirect(location.search);
        if (r === 'handoff') showTidalAuth('handoff');
        else if (r === 'ok') { const back = localStorage.getItem('throwback.returnTo'); if (back) { localStorage.removeItem('throwback.returnTo'); return location.replace(import.meta.env.BASE_URL + back); } }
        if (await tidalMod.isLoggedIn()) { tidalUser = await tidalMod.loadUser(); if (tidalUser) source.tidal = tidalMod; syncMenu(); }
      } catch (e) { console.warn('TIDAL not available', e); }
      if (!tidalUser && !root.querySelector('#tidalAuth')) showTidalAuth('login');
    }
    try { cats = (await loadCategories()).map(c => ({ ...c, en: c.label, label: tr(c.label) })); set.mix = set.mix.filter(id => cats.some(c => c.id === id)); if (!cats.some(c => c.id === set.cat)) set.cat = set.mix.length ? null : 'global'; } catch (e) { console.warn(e); } await loadCat();
  }
  g.ready = boot();

  // ---------- test and preview scenes ----------
  // await __tb.scene('menu' | 'turn' | 'listen' | 'placed' | 'window' | 'arming' | 'steal' | 'crowded' | 'correct' | 'wrong' | 'stolen' | 'win')
  const drawTo = (t, want) => {
    const cs = g.teams[t].cards, lo = cs[0].y, hi = cs[cs.length - 1].y, i = g.deck.findIndex(s => s.y > lo && s.y < hi); if (i >= 0) g.deck.push(...g.deck.splice(i, 1));
    const a = draw(); if (!a) return null; take(a, t); a.good = cs.findIndex(x => x.y > a.s.y); if (a.good < 0) a.good = cs.length; a.k = want === 'bad' ? (a.good === 0 ? cs.length : 0) : a.good; a.st = 'placed'; return a;
  };
  g.scene = async name => {
    await g.ready; set.window = DEF.window; if (name === 'menu') { openMenu(); return; }
    const crowd = name === 'crowded' ? [14, 11] : name === 'win' ? [9, 7] : [5, 4]; start({ deal: crowd, tokens: [3, 2], turn: 0 }); await wait(700); if (name === 'turn') return;
    const a = drawTo(0, ['wrong', 'stolen', 'steal'].includes(name) ? 'bad' : 'good'); if (name === 'listen') { a.k = null; a.st = 'loose'; } startClip(); update(); await wait(900); if (name === 'listen' || name === 'placed' || name === 'crowded') return;
    if (name === 'window') return askFlip(); if (name === 'arming') return armSteal(1);
    if (name === 'steal' || name === 'stolen') { commitSteal(1, a.good); await wait(900); if (name === 'steal') return; }
    g.target !== 10 && (set.target = 10); return reveal();
  };
  Object.assign(g, { near1, source, start, win, openMenu, update, reveal, armSteal, commitSteal, place, syncBg });
  window.__tb = g;
  return g;
}
