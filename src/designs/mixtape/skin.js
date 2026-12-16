// Mixtape: the tablet is one big moulded two-player cassette toy.
// Light hangs over the middle of the table, so every half is lit "from the top" in its own reading direction.
import './skin.css';
import { esc, clamp } from '../../core/engine.js';
import { snd } from './sounds.js';
import { hub, gear, screw, ICON, scribble, traces } from './art.js';

const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const root = document.documentElement;
// The core writes --progress on #table every frame. This skin does not read it from CSS, so it must not inherit: that cost 11 ms of style work per frame.
try { CSS.registerProperty({ name: '--progress', syntax: '<number>', inherits: false, initialValue: '0' }); } catch { /* old browser or already registered */ }
const rep = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');
const hash = s => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };

// ---------- pieces ----------
const tape = (cls = '') => `<div class="tp ${cls}"><i class="pk l"></i><i class="pk r"></i><i class="hb l">${hub}</i><i class="hb r">${hub}</i><i class="gls"></i><i class="lip"><u></u><u></u><u></u></i><b class="q">?</b></div>`;
const BARS = 9;
const side = t => `<div class="panel" data-team="${t}"><div class="ctr">${rep(4, () => `<i class="wh"><span>${'0 1 2 3 4 5 6 7 8 9 0'.split(' ').map(d => `<em>${d}</em>`).join('')}</span></i>`)}</div><div class="led">${rep(BARS, () => '<i><u></u></i>')}</div></div>`;
const key = (act, cls, inner) => `<button type="button" class="key k-${cls}" data-act="${act}"><i class="wall"></i><span class="cap">${inner}</span></button>`;
const fit = (s, a, b) => s.length > b ? ' xs' : s.length > a ? ' sm' : '';

// ---------- state of the machine ----------
const M = { mode: 'idle', d: [0, 0, 0, 0], goal: [0, 0, 0, 0], bars: new Float32Array(BARS), ang: [0, 0], t: 0 };
let E = {}, live = null;
const set = (e, k, v) => { if (e['_' + k] !== v) { e['_' + k] = v; e.style[k] = v; } };
const reels = el => el && ({ pl: el.querySelector('.pk.l'), pr: el.querySelector('.pk.r'), hl: el.querySelector('.hb.l'), hr: el.querySelector('.hb.r') });
function spool(r, p, a) {
  if (!r) return; set(r.pl, 'transform', `scale(${Math.sqrt(1 - .78 * p).toFixed(3)})`); set(r.pr, 'transform', `scale(${Math.sqrt(.22 + .78 * p).toFixed(3)})`);
  set(r.hl, 'transform', `rotate(${a[0].toFixed(1)}deg)`); set(r.hr, 'transform', `rotate(${a[1].toFixed(1)}deg)`);
}
function rollTo(y) { M.mode = 'year'; String(y).split('').forEach((c, i) => { const cur = M.d[i], base = Math.ceil(cur / 10) * 10 + +c; M.goal[i] = base - cur < 3 ? base + 10 : base; }); }
function song(s) { for (const e of document.querySelectorAll('.sign .song')) { e.querySelector('b').textContent = s ? s.a : ''; e.querySelector('span').textContent = s ? s.t : ''; e.classList.toggle('on', !!s); } }
function bits(x, y, n, host, spread = 190) {
  if (calm) return;
  for (let i = 0; i < n; i++) {
    const b = document.createElement('i'), a = i / n * 6.283 + Math.random() * .5, r = spread * (.55 + Math.random() * .6); b.className = 'bit b' + i % 5; b.style.left = x + 'px'; b.style.top = y + 'px'; host.append(b);
    b.animate([{ transform: 'translate(0,0) rotate(0) scale(.4)', opacity: 1 }, { transform: `translate(${Math.cos(a) * r}px,${Math.sin(a) * r * .7}px) rotate(${400 * (Math.random() - .5)}deg) scale(1)`, opacity: 1, offset: .7 }, { transform: `translate(${Math.cos(a) * r * 1.15}px,${Math.sin(a) * r * .82}px) rotate(${700 * (Math.random() - .5)}deg) scale(.5)`, opacity: 0 }], { duration: 850, easing: 'cubic-bezier(.15,.8,.4,1)' }).onfinish = () => b.remove();
  }
}
function land(card) { card.classList.remove('show', 'wait'); card.style.scale = ''; card.style.transform = ''; document.getElementById('table').classList.remove('revealing'); }

export default {
  id: 'mixtape', name: 'Mixtape', verdictMs: 2300,

  layout(W, H) {
    const u = Math.min(W / 1180, H / 820), ex = H / 2 - 410 * u, e = 10 * u, kh = 80 * u + ex * .3, cw = 150 * u, ch = 112 * u + ex * .22, tw = 46 * u;
    const rh = ch + 20 * u, sh = 52 * u + ex * .1, rc = e + kh + 10 * u + rh / 2, sc = rc + rh / 2 + 7 * u + sh / 2, hh = sc + sh / 2 + 7 * u, c = H / 2 - hh;
    root.style.fontSize = 10 * u + 'px';
    for (const [k, v] of Object.entries({ e, kh, rh, sh, rc, sc, hh, mh: Math.min(2 * c - 10 * u, 250 * u) })) root.style.setProperty('--' + k, v.toFixed(1) + 'px');
    const x0 = 28 * u, tx = 24 * u + 10 * u + tw / 2;
    const cx = W / 2, y = H / 2, rb = Math.min(c - 12 * u, 92 * u), step = tw * 1.04;
    return {
      cw, ch, tw, gap: 12 * u, spine: 45 * u,
      rows: [{ x0, x1: W - x0, y: H - rc, h: rh, grab: rh * .72 }, { x0, x1: W - x0, y: rc, h: rh, grab: rh * .72 }],
      deck: { x: cx - 292 * u, y }, bin: { x: cx + 292 * u, y, w: 178 * u, h: 138 * u }, bank: { x: cx + 490 * u, y, r: rb },
      trays: [{ x: tx, y: H - sc, w: 268 * u }, { x: W - tx, y: sc, w: 268 * u }],
      loose: [{ x: cx - 292 * u, y: y + 34 * u }, { x: cx - 292 * u, y: y - 34 * u }],
      bankPos(i) {
        const bx = cx + 490 * u; if (!i) return { x: bx, y };
        const ring = i < 7, a = ring ? (i - 1) / 6 * 6.283 : ((i - 7) / 6 + 1 / 12) * 6.283, r = ring ? step : step * .6; return { x: bx + Math.cos(a) * r, y: y + Math.sin(a) * r };
      },
    };
  },

  // ---------- cards ----------
  backHTML: () => tape(),
  faceHTML(s) {
    const p = hash(s.a + s.t) % 6;
    return `<div class="cas p${p}"><i class="sc a"></i><i class="sc b"></i><div class="lb"><i class="bd"></i><span class="ar${fit(s.a, 16, 22)}">${esc(s.a)}</span><span class="ti${fit(s.t, 19, 26)}">${esc(s.t)}</span><b class="yr">${s.y}</b><i class="stk"></i></div><i class="lip"><u></u><u></u><u></u></i></div>
      <div class="spn p${p}"><div class="pp"><i class="bd"></i><b class="yv">${s.y}</b><span class="tv">${esc(s.a)}</span><span class="th">${esc(s.a)}</span><b class="yh">${s.y}</b></div></div>`;
  },
  deckHTML: () => `<i class="well"></i><i class="chev d0"><u></u><u></u></i><i class="chev d1"><u></u><u></u></i><i class="pile p3"></i><i class="pile p2"></i><i class="pile p1"></i><div class="bk top">${tape()}</div><b class="left r" data-f="deck"></b>`,
  binHTML: () => `<i class="hole"></i><span class="bl">Bin</span><span class="bl r">Bin</span>`,
  bankHTML: () => `<i class="cup"></i>`,
  tokenHTML: () => `<i class="tk"><i class="core"></i>${hub}</i>`,
  zoneHTML: () => `<i class="bed"></i><i class="gts">${traces}</i><i class="gear g1">${gear(18)}</i><i class="gear g2">${gear(12)}</i><i class="gear g3">${gear(14)}</i><i class="ribs"></i><span class="way o">${ICON.left}Older</span><span class="way n">Newer${ICON.right}</span><i class="rim"></i>`,
  gapHTML: `<i class="gp">${ICON.down}</i>`,
  markHTML: '<i class="splice"></i>',
  menuButtonHTML: '<span>Menu</span>',

  // ---------- one team's controls ----------
  seatHTML: () => `
    <div class="sign"><i class="lamp"></i><i class="drain"></i><div class="msg"><b data-f="hint"></b><span data-f="sub"></span></div><div class="song"><b></b><span></span></div></div>
    <div class="plate"><div class="score"><b data-f="score"></b><span>/<i data-f="target"></i></span></div><div class="dymo"><span data-f="name"></span></div></div>
    <div class="keys">
      ${key('play', 'play', `<i class="ic a">${ICON.play}</i><i class="ic b">${ICON.pause}</i><em data-f="playLabel"></em>`)}
      ${key('skip', 'skip', `<i class="ic">${ICON.skip}</i><em>Skip</em>`)}
      <div class="star">
        ${key('flip', 'flip', `<i class="ic">${ICON.flip}</i><em>Flip</em><strong data-f="count"></strong>`)}
        ${key('draw', 'draw', `<i class="ic">${ICON.eject}</i><em>Draw</em>`)}
        ${key('pass', 'pass', `<em>Let it flip</em><strong data-f="count"></strong>`)}
      </div>
      ${key('steal', 'steal', `<i class="ic">${ICON.steal}</i><em data-f="stealLabel"></em>`)}
    </div>`,

  // ---------- scenery ----------
  mount(scene, g) {
    scene.innerHTML = `<div class="body"><i class="grain"></i>
      ${[0, 1].map(t => `<div class="half" data-team="${t}"><i class="off"></i><i class="on"></i><i class="bloom"></i><i class="edge"></i><i class="tray"></i>${screw('s1')}${screw('s2')}</div>`).join('')}
      <div class="spk"><i class="cone"></i><i class="mesh"></i></div>
      <div class="mach"><i class="base"></i>${screw('s1')}${screw('s2')}${screw('s3')}${screw('s4')}${side(1)}<div class="win"><i class="slot"></i>${tape('big')}<i class="glass"></i></div>${side(0)}</div></div>`;
    const n = document.createElement('canvas'); n.width = n.height = 160; const c = n.getContext('2d'), im = c.createImageData(160, 160);
    for (let i = 0; i < im.data.length; i += 4) { const v = Math.random() < .5 ? 0 : 255; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = Math.random() * 12; } c.putImageData(im, 0, 0); root.style.setProperty('--grain', `url(${n.toDataURL()})`);
    const q = s => scene.querySelector(s), qa = s => [...scene.querySelectorAll(s)];
    E = { half: [0, 1].map(t => q(`.half[data-team="${t}"]`)), bloom: [0, 1].map(t => q(`.half[data-team="${t}"] .bloom`)), mach: q('.mach'), win: q('.win'), big: reels(q('.tp.big')), cone: q('.cone'), wheels: [0, 1].map(t => qa(`.panel[data-team="${t}"] .wh span`)), leds: [0, 1].map(t => qa(`.panel[data-team="${t}"] .led u`)), zones: g.play.querySelectorAll('.zone') };
  },
  frame({ now, dt, playing, progress, level, beat, g }) {
    if (!E.mach) return; const a = g.active, sp = M.mode === 'spin' ? 900 : playing ? 150 : 0, rl = Math.sqrt(1 - .78 * progress), rr = Math.sqrt(.22 + .78 * progress);
    M.ang[0] = (M.ang[0] - sp * dt / Math.max(.4, rl)) % 360; M.ang[1] = (M.ang[1] - sp * dt / Math.max(.4, rr)) % 360;
    if (a) { spool(E.big, progress, M.ang); spool(live, progress, M.ang); }
    // counter wheels
    if (M.mode === 'count') { const v = progress * 150, d3 = v % 10, d2 = Math.floor(v / 10) % 10 + Math.max(0, d3 - 9), d1 = Math.floor(v / 100) + (v % 100 > 99 ? v % 1 : 0); [0, d1, d2, d3].forEach((x, i) => { const k = M.d[i] % 10; M.d[i] = Math.abs(x - k) < 1.2 ? x : k + (x - k) * Math.min(1, dt * 16); }); }
    else if (M.mode === 'spin') for (let i = 0; i < 4; i++) M.d[i] += dt * (17 + i * 6);
    else if (M.mode === 'year') for (let i = 0; i < 4; i++) M.d[i] += (M.goal[i] - M.d[i]) * (1 - Math.exp(-dt * (26 - i * 3)));
    for (const w of E.wheels) for (let i = 0; i < 4; i++) set(w[i], 'transform', `translateY(${(-(M.d[i] % 10) / 11 * 100).toFixed(2)}%)`);
    // level lights
    const turn = a?.team ?? g.turn;
    for (let i = 0; i < BARS; i++) {
      let v = playing ? level * 1.5 * (.45 + .5 * Math.sin(now * (5 + i * 1.3) + i * 2.1) ** 2) + beat * .38 * (1 - i / BARS) : M.mode === 'spin' ? .25 + .75 * Math.abs(Math.sin(now * 17 + i)) : M.flash > now ? 1 : 0;
      M.bars[i] += (clamp(v, 0, 1) - M.bars[i]) * Math.min(1, dt * (v > M.bars[i] ? 24 : 9));
      for (let t = 0; t < 2; t++) { let q = M.bars[i]; if (!a && g.phase === 'play' && t === turn) q = Math.max(q, .14 + .3 * Math.max(0, Math.sin(now * 2.6 - i * .55)) ** 3); set(E.leds[t][i], 'transform', `scaleY(${(1 - Math.ceil(q * 8 - .2) / 8).toFixed(3)})`); }
    }
    set(E.cone, 'transform', `scale(${(1 + level * .07 + (playing ? beat * .05 : 0)).toFixed(3)})`);
    for (let t = 0; t < 2; t++) set(E.bloom[t], 'opacity', (t === turn && playing ? .25 + .75 * beat : 0).toFixed(2));
  },

  // ---------- the moment ----------
  async reveal({ card, song: s, team, g, wait }) {
    const L = g.L, k = 1.52, half = L.cw * k / 2 + 8, dx = clamp(card._x, half, L.W - half) - card._x, fk = g.seats[team].querySelector('.k-flip');
    g.root.classList.add('revealing'); card.classList.add('wait', 'show'); fk.classList.add('slam'); snd.clunk(1.3);
    await wait(80);
    card.style.transform = `translate(${(team ? -dx : dx).toFixed(0)}px,${(-L.ch * .06).toFixed(0)}px)`; card.style.scale = k; card.classList.add('flip'); snd.flip(); song(s);
    await wait(240); fk.classList.remove('slam'); M.mode = 'spin'; snd.whirr();
    await wait(1050);
    card.classList.remove('wait'); rollTo(s.y); snd.stamp();
    card.querySelector('.yr').animate([{ transform: 'scale(2.6) rotate(-9deg)', opacity: 0 }, { transform: 'scale(.9) rotate(1deg)', opacity: 1, offset: .55 }, { transform: 'scale(1.1)', offset: .8 }, { transform: 'scale(1)' }], { duration: calm ? 1 : 230, easing: 'ease-in' });
    card.animate([{ rotate: (team ? 180 : 0) + 'deg' }, { rotate: (team ? 182 : 2) + 'deg', offset: .4 }, { rotate: (team ? 180 : 0) + 'deg' }], { duration: 260, delay: 110 });
    E.mach.animate([{ translate: '0 0' }, { translate: '0 3px' }, { translate: '0 -2px' }, { translate: '0 0' }], { duration: 200, delay: 100 });
    await wait(800);
  },

  on: {
    refresh(_, g) {
      const a = g.active; g.seats.forEach((s, t) => {
        const st = s.dataset.state, mine = a?.team != null ? a.team === t : g.turn === t, win = a?.st === 'window' && !g.steal;
        s.classList.toggle('counting', win); s.classList.toggle('long', g.teams[t].name.length > 10); s.classList.toggle('lit', g.phase !== 'over' && (mine ? st !== 'idle' : st === 'arming' || st === 'good' || (win && st === 'rival')));
        E.half?.[t].classList.toggle('lit', s.classList.contains('lit')); E.zones?.[t].classList.toggle('full', g.teams[t].cards.length > 4);
      });
      E.win?.classList.toggle('loaded', !!a); a?.el.classList.toggle('loose', a.team != null && a.k == null && !a.drag);
    },
    press({ el, act }) { if (act === 'flip' || act === 'pass' || act === 'deal' || act === 'again') snd.clunk(1.2); else if (el.classList.contains('key')) snd.clunk(1); else snd.click(); },
    draw({ card }) { live = reels(card); M.mode = 'count'; M.ang = [0, 0]; song(null); snd.draw(); },
    take() { snd.click(); },
    place() { snd.slot(); },
    hover() { snd.rib(); },
    play({ resumed }) { if (resumed) snd.click(); },
    pause() { snd.stop(); },
    clipEnd() { snd.stop(); },
    window(_, g) { let n = 5; clearInterval(M.tick); const f = () => { if (g.active?.st !== 'window') return clearInterval(M.tick); if (g.arming == null && n !== (n = Math.ceil(g.windowLeft))) snd.tick(n); }; M.tick = setInterval(f, 80); },
    arm() { snd.arm(); },
    steal(_, g) { snd.tape(); g.play.querySelector('.splice')?.animate([{ transform: 'scale(1.7,.2) rotate(-10deg)', opacity: 0 }, { transform: 'scale(.92,1.06)', opacity: 1, offset: .6 }, { transform: 'none' }], { duration: 280, easing: 'cubic-bezier(.2,.9,.3,1)' }); },
    unsteal() { snd.rip(); },
    skip() { snd.eject(); live = null; M.mode = 'year'; M.goal = M.d.map(x => Math.ceil(x / 10) * 10); },
    reveal() { clearInterval(M.tick); },
    verdict({ kind, card }, g) {
      if (kind === 'wrong') { snd.wrong(); const s = document.createElement('i'); s.className = 'spag'; s.innerHTML = scribble; card.prepend(s); s.animate([{ transform: 'scale(.1) rotate(-30deg)' }, { transform: 'scale(1.18) rotate(8deg)', offset: .5 }, { transform: 'scale(.94) rotate(-3deg)', offset: .75 }, { transform: 'none' }], { duration: calm ? 1 : 520, easing: 'ease-out' }); }
      else { (kind === 'stolen' ? snd.stolen : snd.correct)(); M.flash = performance.now() / 1000 + 1; bits(card._x, card._y, 16, g.play); }
    },
    settled({ winner, card }) { land(card); song(null); live = null; winner == null ? snd.eject() : setTimeout(() => snd.snap(), 330); },
    turn() { snd.turn(); },
    token() { snd.token(); },
    tokenGrab() { snd.click(); },
    reset(_, g) { song(null); live = null; M.mode = 'idle'; M.d = [0, 0, 0, 0]; M.flash = 0; g.root.classList.remove('revealing'); g.play.querySelectorAll('.bit').forEach(e => e.remove()); },
    start() { snd.start(); },
    win({ root: w }) {
      snd.win(); if (calm) return; const c = w.querySelector('.conf');
      c.innerHTML = rep(64, i => `<i class="bit b${i % 5}" style="left:${(Math.random() * 100).toFixed(1)}%;--dx:${(Math.random() * 160 - 80).toFixed(0)}px;--r:${(Math.random() * 1400 - 700).toFixed(0)}deg;animation-delay:${(Math.random() * 2.4).toFixed(2)}s;animation-duration:${(2.4 + Math.random() * 1.8).toFixed(2)}s"></i>`);
    },
  },

  // ---------- the end ----------
  winHTML(i) {
    const draw = i.winner < 0, jcard = t => {
      const w = i.teams[draw ? t : i.winner], l = w.songs;
      return `<section class="end" data-team="${t}"><div class="jc" data-team="${draw ? t : i.winner}">
        <div class="flap"><h1>${esc(w.name)}</h1><p class="res">${draw ? 'Draw' : 'wins'}</p><p class="num"><b>${i.teams[t].cards}</b><i>:</i><b>${i.teams[1 - t].cards}</b></p><p class="who"><span>${esc(i.teams[t].name)}</span><span>${esc(i.teams[1 - t].name)}</span></p></div>
        <ol class="${l.length > 10 ? 'many' : ''}">${l.map(s => `<li><b>${s.y}</b><span><em>${esc(s.a)}</em> ${esc(s.t)}</span></li>`).join('')}</ol></div>
        <div class="endk">${i.note ? `<p>${esc(i.note)}</p>` : ''}${key('tomenu', 'menu', '<em>Menu</em>')}${key('again', 'again', '<em>Rematch</em>')}</div></section>`;
    };
    return `<i class="grain"></i>${jcard(1)}<div class="gold"><div class="slit"></div><div class="gt"><div class="cas"><i class="sc a"></i><i class="sc b"></i><div class="lb"><i class="hb l">${hub}</i><i class="hb r">${hub}</i></div><i class="lip"><u></u><u></u><u></u></i></div></div></div>${jcard(0)}<div class="conf"></div>`;
  },

  // ---------- the back of the toy ----------
  catHTML: c => `<span>${esc(c.label)}</span>`,
  menuHTML: () => {
    const dial = (k, label) => `<div class="dial" data-dial="${k}"><h2>${label}</h2><div class="dopts" data-opts="${k}"></div><div class="knob"><i></i></div></div>`;
    const sw = (k, label) => `<div class="sw"><h2>${label}</h2><div class="trk" data-opts="${k}"></div></div>`;
    return `<div class="back"><i class="grain"></i>${['s1', 's2', 's3', 's4'].map(screw).join('')}
      <header><h1 class="logo">Throwback</h1>
        <label class="name" data-team="0"><input data-input="n0" maxlength="16" aria-label="Name of the team at the bottom" autocomplete="off" spellcheck="false"></label>
        <label class="name" data-team="1"><input data-input="n1" maxlength="16" aria-label="Name of the team at the top" autocomplete="off" spellcheck="false"></label></header>
      <div class="mid"><div class="sheet"><div class="stick" data-cats></div></div>${dial('diff', 'Difficulty')}${dial('target', 'Cards to win')}</div>
      <div class="reelbox"><div class="yy"><i class="hb">${hub}</i><b data-f="y0"></b></div><div class="strip" data-years></div><div class="yy"><i class="hb">${hub}</i><b data-f="y1"></b></div></div>
      <footer><p class="lcd"><span data-f="catLabel"></span><b data-f="status"></b></p>${key('more', 'more', '<em>More</em>')}${key('resume', 'resume', '<em>Resume</em>')}${key('deal', 'deal', `<i class="ic">${ICON.play}</i><em data-f="go"></em>`)}</footer>
      <div class="hatch" data-more hidden>${screw('s1')}${screw('s2')}
        <div class="sws">${sw('clip', 'Clip length')}${sw('start', 'Clip starts')}${sw('tokens', 'Tokens at the start')}${sw('price', 'A steal costs')}${sw('window', 'Time to steal')}${sw('controls', 'Controls')}${sw('sound', 'Sound effects')}</div>
        <div class="lk"><h2>Look</h2><div data-looks></div></div>
        <div class="lk"><h2>Legacy</h2><div data-legacy></div></div>
        <div class="hrow"><p><span data-f="account"></span></p>${key('tidal', 'sml', '<em data-f="tidalBtn"></em>')}${key('fullscreen', 'sml', '<em>Full screen</em>')}${key('dev', 'sml', '<em>Developer</em>')}${key('more', 'sml done', '<em>Done</em>')}</div></div></div>`;
  },
  menuMount(root) { root.querySelectorAll('.dial').forEach(d => d.querySelector('.knob').addEventListener('click', () => { const b = [...d.querySelectorAll('[data-set]')], i = b.findIndex(x => x.getAttribute('aria-pressed') === 'true'); b[(i + 1) % b.length].click(); })); },
  menuSync(root, m) {
    root.querySelectorAll('.dial').forEach(d => { const i = [...d.querySelectorAll('[data-set]')].findIndex(x => x.getAttribute('aria-pressed') === 'true'), n = d.querySelectorAll('[data-set]').length; d.querySelector('.knob').style.setProperty('--t', (n === 4 ? [-72, -28, 28, 72][i] : (i - 1) * 62) + 'deg'); });
    root.querySelectorAll('.trk').forEach(d => { const b = [...d.children]; d.style.setProperty('--n', b.length); d.style.setProperty('--i', b.findIndex(x => x.getAttribute('aria-pressed') === 'true')); });
    root.querySelector('.k-sml[data-act="dev"]')?.setAttribute('aria-pressed', m.set.dev);
  },
};
