// node rules.mjs <look> : skipping costs a token after the first one; a song TIDAL cannot play is swapped; no connection = try again
import p from 'puppeteer-core'; import { CHROME, ARGS } from './chrome.mjs';
const id = process.argv[2] || 'posterwar', b = await p.launch({ executablePath: CHROME, headless: true, args: ARGS }), pg = await b.newPage(); await pg.setViewport({ width: 1180, height: 820 });
const errs = [], wait = (ms) => new Promise((r) => setTimeout(r, ms)); let bad = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) bad++; }; pg.on('pageerror', (e) => errs.push(e.message));
await pg.evaluateOnNewDocument(() => localStorage.clear()); await pg.goto((process.env.BASE || 'http://localhost:5311/throwback/designs/') + id + '.html'); await pg.waitForFunction('window.__tb'); await pg.evaluate(() => __tb.ready);
const start = (tokens, skips) => pg.evaluate((tokens, skips) => { const s = __tb.set; s.controls = 'buttons'; s.window = 0; s.skips = skips; __tb.start({ tokens, turn: 0 }); }, tokens, skips).then(() => wait(1200));
const st = () => pg.evaluate(() => { const g = __tb, a = g.active; return { bin: g.bin.length, deck: g.deck.length, own: g.tokens.filter((k) => k.owner === 0).length, a: a && { team: a.team, k: a.k, st: a.st, au: a.au, fail: !!a.fail, tid: a.s.tid }, hint: g.seats[0].querySelector('[data-f=hint]')?.textContent, L: { deck: g.L.deck, bin: g.L.bin } }; });
const draw = async () => { const { L } = await st(); await pg.mouse.click(L.deck.x, L.deck.y); await wait(700); };
const skip = () => pg.evaluate(() => { const e = [...document.querySelectorAll('.seat[data-team="0"] [data-act=skip]')].find((e) => !e.disabled); e?.click(); return !!e; });
await start([1, 0], 1); await draw(); ok(await skip(), 'first skip allowed'); let s = await st(); ok(s.own === 1 && s.bin === 1 && !s.a, 'first skip is free'); await wait(500);
await draw(); ok(await skip(), 'second skip allowed'); s = await st(); ok(s.own === 0 && s.bin === 2, 'second skip costs a token (' + s.own + ' left)'); await wait(500);
await draw(); ok(!(await skip()), 'no token left: skip is off'); s = await st(); const c = await pg.evaluate(() => [__tb.active.el._x, __tb.active.el._y]);
await pg.mouse.move(...c); await pg.mouse.down(); await pg.mouse.move(s.L.bin.x, s.L.bin.y, { steps: 10 }); await pg.mouse.up(); await wait(500); s = await st(); ok(s.a && s.bin === 2, 'the bin refuses the card too');
await start([0, 0], 0); for (let i = 0; i < 3; i++) { await draw(); await skip(); await wait(500); } s = await st(); ok(s.bin === 3, 'setting "always free"');
// a pretend TIDAL that fails n times
const tidal = (n) => pg.evaluate((n) => { window.__f = n; window.__c = []; __tb.source.tidal = { tidalStart(t, x, y, z, cb) { __c.push(t); setTimeout(() => (__f-- > 0 ? cb.onError('test') : cb.onPlaying()), 60); }, tidalStop() {}, tidalPause() {}, tidalResume() {} }; }, n);
await tidal(2); await start([2, 2], 1); const d0 = (await st()).deck; await draw(); await wait(500); s = await st(); let calls = await pg.evaluate(() => __c);
ok(s.a?.au === 'playing' && new Set(calls).size === 3 && s.a.tid === calls[2] && s.deck === d0 - 3, 'two dead songs are swapped for a third one that plays');
const h = await pg.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('throwback.heard')).s)); ok(h.includes(calls[2]) && !h.includes(calls[0]), 'only the song that played counts as heard');
await pg.evaluate(() => { const a = __tb.active; a.k = 1; a.st = 'placed'; __tb.update(); return __tb.reveal(); }); await wait(400); ok(await pg.evaluate(() => { const e = [...document.querySelectorAll('.card')], g = __tb; return [...g.teams.flatMap((t) => t.cards), ...g.bin].every((s) => s.el?.isConnected) && e.length === g.teams[0].cards.length + g.teams[1].cards.length + g.bin.length; }), 'the swapped card joins the table normally');
await tidal(3); await start([2, 2], 1); await draw(); await wait(700); s = await st(); ok(s.a?.fail && s.a.au === 'idle' && /TIDAL/.test(s.hint), 'three in a row: asks to try again (' + s.hint + ')');
const q = await pg.evaluate(() => [__tb.active.el._x, __tb.active.el._y]); await pg.mouse.click(...q); await wait(400); s = await st(); ok(s.a?.au === 'playing' && !s.a.fail, 'a tap on the card tries again and plays');
ok(!errs.length, 'no page errors ' + errs.join(' | ')); await b.close(); console.log(bad ? bad + ' FAILED' : 'ALL PASSED'); process.exit(bad ? 1 : 0);
