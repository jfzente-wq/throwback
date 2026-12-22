// node play.mjs <designId> : plays real games with the mouse and checks the rules hold in this skin
import p from 'puppeteer-core'; import { CHROME, ARGS } from './chrome.mjs';
const id = process.argv[2], size = (process.argv[3] || '1180x820').split('x').map(Number);
const b = await p.launch({ executablePath: CHROME, headless: true, args: ARGS });
const pg = await b.newPage(); await pg.setViewport({ width: size[0], height: size[1] }); const errs = [], fails = [];
pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
await pg.goto(`${process.env.BASE || 'http://localhost:5311/throwback/designs/'}${id}.html`); await pg.waitForFunction('window.__tb'); await pg.evaluate(() => __tb.ready);
const wait = ms => new Promise(r => setTimeout(r, ms)), ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails.push(m); };
const st = () => pg.evaluate(() => { const g = __tb, a = g.active; return { phase: g.phase, turn: g.turn, n: g.teams.map(t => t.cards.length), sorted: g.teams.every(t => t.cards.every((c, i, l) => !i || l[i - 1].y <= c.y)), bin: g.bin.length, deck: g.deck.length, own: [0, 1].map(t => g.tokens.filter(k => k.owner === t).length), a: a && { team: a.team, k: a.k, st: a.st, au: a.au }, steal: g.steal && { j: g.steal.j, by: g.steal.by }, arming: g.arming, L: { W: g.L.W, H: g.L.H, rows: g.L.rows, deck: g.L.deck, bin: g.L.bin, bank: g.L.bank, cw: g.L.cw, ch: g.L.ch } }; });
const drag = async (x0, y0, x1, y1) => { await pg.mouse.move(x0, y0); await pg.mouse.down(); await pg.mouse.move((x0 + x1) / 2, (y0 + y1) / 2, { steps: 8 }); await pg.mouse.move(x1, y1, { steps: 10 }); await wait(120); await pg.mouse.up(); await wait(500); };
const hit = async (t, act) => { const r = await pg.evaluate((t, act) => { const e = [...document.querySelectorAll(`.seat[data-team="${t}"] [data-act="${act}"]`)].find(e => e.offsetParent && !e.disabled); if (!e) return null; const r = e.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2, top = document.elementFromPoint(x, y); return { x, y, covered: !(top && (e.contains(top))) ? (top?.className || top?.id || 'none') : '' }; }, t, act); if (!r) return 'missing'; if (r.covered !== '') return 'covered by ' + r.covered; await pg.mouse.click(r.x, r.y); await wait(250); return 'ok'; };
const settle = async () => { for (let i = 0; i < 80; i++) { const s = await st(); if (!s.a || s.phase !== 'play') return s; await wait(200); } return st(); };
await pg.evaluate(() => { __tb.set.window = 5; __tb.set.target = 10; __tb.set.controls = 'buttons'; __tb.root.dataset.controls = 'buttons'; document.querySelector('#menu [data-act="deal"]').click(); }); await wait(1500);
let s = await st(); ok(s.phase === 'play' && s.n.join() === '1,1', 'Deal button starts a game with one card each'); ok(s.own.join() === '2,2', 'two tokens each');
const L = s.L, row = t => L.rows[t], cx = t => (row(t).x0 + row(t).x1) / 2, side = t => cx(t) + (t ? -1 : 1) * L.cw * 1.3;
for (const t of [s.turn, 1 - s.turn]) {
  const n0 = (await st()).n[t];
  await drag(L.deck.x, L.deck.y, side(t), row(t).y); s = await st(); ok(s.a?.team === t && s.a.st === 'placed' && s.a.k === n0 && s.a.au === 'playing', `team ${t}: drag from the deck places the card right of the first one and plays (${JSON.stringify(s.a)})`);
  const ce = await pg.evaluate(() => [__tb.active.el._x, __tb.active.el._y]); await drag(ce[0], ce[1], cx(t) - (t ? -1 : 1) * L.cw * 2.2, row(t).y); s = await st(); ok(s.a?.k === 0, `team ${t}: card can be moved to the left end (k=${s.a?.k})`);
  let r = await hit(t, 'play'); s = await st(); ok(r === 'ok' && s.a?.au === 'paused', `team ${t}: play/pause button pauses (${r}, ${s.a?.au})`); await hit(t, 'play');
  r = await hit(t, 'flip'); s = await st(); ok(r === 'ok' && s.a?.st === 'window', `team ${t}: flip opens the steal window (${r}, ${s.a?.st})`);
  if (t === s.turn && !s.steal) { r = await hit(1 - t, 'steal'); s = await st(); ok(r === 'ok' && s.arming === 1 - t, `rival of ${t}: steal button aims (${r})`); const gp = await pg.evaluate(() => { const e = document.querySelector('.gap'); if (!e) return null; const r = e.getBoundingClientRect(); const x = r.x + r.width / 2, y = r.y + r.height / 2, top = document.elementFromPoint(x, y); return { x, y, hit: e.contains(top), by: top?.className }; }); ok(gp?.hit, `gap target can be tapped (${gp?.by})`); if (gp) { await pg.mouse.click(gp.x, gp.y); await wait(300); s = await st(); ok(s.steal?.by === 1 - t, 'tapping a gap commits the steal'); } }
  const before = await st(); s = await settle(); ok(!s.a && s.sorted && s.turn === 1 - t, `team ${t}: round resolves, timelines sorted, turn passes (cards ${before.n} -> ${s.n}, bin ${s.bin}, tokens ${s.own})`);
}
// draw button or deck tap, skip, token drag, menu + resume
s = await st(); if (s.phase === 'play') {
  const t = s.turn; await pg.mouse.click(L.deck.x, L.deck.y); await wait(700); s = await st(); ok(s.a?.team === t && s.a.au === 'playing', 'tapping the deck draws for the team whose turn it is');
  let r = await hit(t, 'skip'); s = await st(); ok(r === 'ok' && !s.a, `skip sends the card to the bin (${r})`);
  const k = await pg.evaluate(() => { const k = __tb.tokens.find(k => k.owner == null), r = k.el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, hit: k.el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)) }; }); const o = s.own[0]; await drag(k.x, k.y, L.W * .5, L.H * .7); s = await st(); ok(s.own[0] === o + 1, `dragging a bank token to the bottom side gives it to team 0 (${o} -> ${s.own[0]})`);
  const mb = await pg.evaluate(() => { const r = document.querySelector('#menuBtn').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }); await pg.mouse.click(mb.x, mb.y); await wait(400); ok(await pg.evaluate(() => !document.querySelector('#menu').hidden), 'menu button opens the menu');
  ok(await pg.evaluate(() => { const b = document.querySelector('#menu [data-act="resume"]'); if (!b || b.hidden) return false; b.click(); return document.querySelector('#menu').hidden; }), 'resume returns to the game');
}
// every menu control the player needs is there
const miss = await pg.evaluate(() => { const m = document.querySelector('#menu'); return ['[data-input=n0]', '[data-input=n1]', '[data-cats]', '[data-opts=diff]', '[data-years]', '[data-opts=target]', '[data-opts=clip]', '[data-opts=start]', '[data-opts=tokens]', '[data-opts=price]', '[data-opts=window]', '[data-opts=controls]', '[data-opts=sound]', '[data-looks]', '[data-legacy]', '[data-f=status]', '[data-f=account]', '[data-act=fullscreen]', '[data-act=dev]', '[data-act=resume]', '[data-act=deal]'].filter(q => !m.querySelector(q)); }); ok(!miss.length, 'menu has every control ' + miss);
// frame rate while a clip plays on a crowded table
const fps = await pg.evaluate(async () => { await __tb.scene('crowded'); let n = 0; const t0 = performance.now(); await new Promise(r => { const f = () => { n++; performance.now() - t0 < 2500 ? requestAnimationFrame(f) : r(); }; requestAnimationFrame(f); }); return n / 2.5; }); ok(fps > 50, `about ${fps.toFixed(0)} fps on a crowded table (PC, headless)`);
console.log(errs.length ? 'PAGE ERRORS: ' + [...new Set(errs)].join(' | ') : 'no page errors'); console.log(fails.length ? `${fails.length} FAILED` : 'ALL PASSED');
await b.close(); process.exit(fails.length || errs.length ? 1 : 0);
