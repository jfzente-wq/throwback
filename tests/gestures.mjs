// node gestures.mjs <designId> [WxH] : tests default gestures mode (flip/skip hidden, double-tap flips incl. during steal, drag-to-bin skips)
import p from 'puppeteer-core'; import { CHROME, ARGS } from './chrome.mjs';
const id = process.argv[2], size = (process.argv[3] || '1180x820').split('x').map(Number);
const b = await p.launch({ executablePath: CHROME, headless: true, args: ARGS });
const pg = await b.newPage(); await pg.setViewport({ width: size[0], height: size[1] }); const errs = [], fails = [];
pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
await pg.evaluateOnNewDocument(() => { try { localStorage.clear(); } catch {} });
await pg.goto(`${process.env.BASE || 'http://localhost:5311/throwback/designs/'}${id}.html`); await pg.waitForFunction('window.__tb'); await pg.evaluate(() => __tb.ready);
const wait = ms => new Promise(r => setTimeout(r, ms)), ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails.push(m); };
const st = () => pg.evaluate(() => { const g = __tb, a = g.active; return { phase: g.phase, turn: g.turn, controls: g.root.dataset.controls, bin: g.bin.length, steal: g.steal && { by: g.steal.by, j: g.steal.j }, arming: g.arming, a: a && { team: a.team, k: a.k, st: a.st, x: a.el._x, y: a.el._y }, L: { rows: g.L.rows, deck: g.L.deck, bin: g.L.bin, cw: g.L.cw } }; });
const drag = async (x0, y0, x1, y1) => { await pg.mouse.move(x0, y0); await pg.mouse.down(); await pg.mouse.move((x0 + x1) / 2, (y0 + y1) / 2, { steps: 8 }); await pg.mouse.move(x1, y1, { steps: 10 }); await wait(120); await pg.mouse.up(); await wait(450); };
const hit = async (t, act) => { const r = await pg.evaluate((t, act) => { const e = [...document.querySelectorAll(`.seat[data-team="${t}"] [data-act="${act}"]`)].find(e => e.offsetParent && !e.disabled); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, t, act); if (!r) return 'missing'; await pg.mouse.click(r.x, r.y); await wait(250); return 'ok'; };
const settle = async () => { for (let i = 0; i < 80; i++) { const s = await st(); if (!s.a || s.phase !== 'play') return s; await wait(200); } return st(); };

await pg.evaluate(() => { __tb.set.window = 5; __tb.set.target = 10; document.querySelector('#menu [data-act="deal"]').click(); }); await wait(1200);
let s = await st(); ok(s.phase === 'play' && s.controls === 'gestures', `starts in gestures mode (${s.controls})`);
const hidden = await pg.evaluate(() => [...document.querySelectorAll('.seat [data-act="flip"], .seat [data-act="skip"]')].every(e => !e.offsetParent));
ok(hidden, 'flip and skip buttons are hidden in gestures mode');

const L = s.L, row = t => L.rows[t], cx = t => (row(t).x0 + row(t).x1) / 2, side = t => cx(t) + (t ? -1 : 1) * L.cw * 1.3;
const t0 = s.turn;
await drag(L.deck.x, L.deck.y, side(t0), row(t0).y);
s = await st(); ok(s.a?.team === t0 && s.a?.st === 'placed', `drag places card (${JSON.stringify(s.a)})`);
await wait(450);
let cp = await pg.evaluate(() => { const r = __tb.active.el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
await pg.mouse.click(cp.x, cp.y); await wait(140); await pg.mouse.click(cp.x, cp.y); await wait(200);
s = await st(); ok(!s.a || s.a.st === 'window' || s.a.st === 'revealed', `double-tap flips placed card (${s.a?.st ?? 'settled'})`);
await settle();

// Steal while song is playing before flip, then double-tap to flip
s = await st();
if (s.phase === 'play') {
  const t1 = s.turn;
  await drag(L.deck.x, L.deck.y, side(t1), row(t1).y);
  s = await st(); ok(s.a?.team === t1 && s.a?.st === 'placed', `turn 2: drag places card (${s.a?.st})`);
  const sr = await hit(1 - t1, 'steal'); s = await st(); ok(sr === 'ok' && s.arming === 1 - t1, `rival aims steal before flip (${sr})`);
  const gp = await pg.evaluate(() => { const e = document.querySelector('.gap'); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  if (gp) { await pg.mouse.click(gp.x, gp.y); await wait(300); }
  s = await st(); ok(s.steal?.by === 1 - t1 && s.a?.st === 'placed', `steal committed while placed (${JSON.stringify(s.steal)})`);
  await wait(450);
  cp = await pg.evaluate(() => { const r = __tb.active.el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  await pg.mouse.click(cp.x, cp.y); await wait(140); await pg.mouse.click(cp.x, cp.y); await wait(200);
  s = await st(); ok(!s.a || s.a.st === 'revealed', `double-tap flips placed card even during active steal (${s.a?.st ?? 'settled'})`);
  await settle();
}

s = await st();
if (s.phase === 'play') {
  await pg.mouse.click(L.deck.x, L.deck.y); await wait(600);
  s = await st(); const b0 = s.bin;
  ok(!!s.a, 'deck tap draws card for skip test');
  if (s.a) {
    await drag(s.a.x, s.a.y, L.bin.x, L.bin.y);
    s = await st(); ok(!s.a && s.bin === b0 + 1, `dragging card to bin skips (${b0} -> ${s.bin})`);
  }
}
console.log(errs.length ? 'PAGE ERRORS: ' + [...new Set(errs)].join(' | ') : 'no page errors'); console.log(fails.length ? `${fails.length} FAILED` : 'ALL PASSED');
await b.close(); process.exit(fails.length || errs.length ? 1 : 0);
