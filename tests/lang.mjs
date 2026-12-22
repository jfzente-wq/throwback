// node lang.mjs <outdir> [looks] [w h] : Hungarian from the TIDAL panel on: leftover English, cut-off text, switch during a game, one card from winning
import p from 'puppeteer-core'; import { CHROME, ARGS } from './chrome.mjs'; import fs from 'fs';
const out = process.argv[2]; fs.mkdirSync(out, { recursive: true }); const looks = process.argv[3] && process.argv[3] !== 'all' ? process.argv[3].split(',') : ['posterwar', 'pw-cutout', 'pw-night', 'pw-riso', 'pw-swiss', 'pw-woodtype', 'departures', 'festival', 'mixtape', 'turntable'];
const W = +process.argv[4] || 1180, H = +process.argv[5] || 820, src = fs.readFileSync(process.env.LANGFILE || new URL('../src/core/lang.js', import.meta.url), 'utf8');
const M = await import('data:text/javascript,' + encodeURIComponent(src.replace('const HU', 'export const HU'))); const keys = Object.entries(M.HU).filter(([k, v]) => k !== v && k.length > 2 && !k.includes('{')).map(x => x[0].toLowerCase());
const wait = ms => new Promise(r => setTimeout(r, ms)); let bad = 0; const no = m => { bad++; console.log('  FAIL', m); };
const b = await p.launch({ executablePath: CHROME, headless: true, args: ARGS });
for (const id of looks) {
  console.log(id); const pg = await b.newPage(); await pg.setViewport({ width: W, height: H }); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto(`${process.env.BASE}${id}.html`); await pg.waitForFunction('window.__tb'); await pg.evaluate(() => __tb.ready);
  const left = async tag => { await wait(250);
    const r = await pg.evaluate(keys => { const K = new Set(keys), L = [], C = [], w = document.createTreeWalker(document.querySelector('#table'), 4); const seen = e => e.checkVisibility?.({ opacityProperty: true, visibilityProperty: true }) && e.getBoundingClientRect().width > 1;
      for (let n = w.nextNode(); n; n = w.nextNode()) { const e = n.parentElement, s = n.data.trim(); if (!/[a-z]/i.test(s) || !seen(e) || e.closest('.fc,[data-look],.vh,ol,[data-song],.lml,.fan')) continue; if (K.has(s.toLowerCase())) L.push(s);
        const bt = e.closest('button'); if (bt && !bt.dataset.cat) { const g = document.createRange(); g.selectNodeContents(n); const a = g.getBoundingClientRect(), q = bt.getBoundingClientRect(); if (a.width > q.width + 2) C.push(`${s} (${Math.round(a.width)} in ${Math.round(q.width)})`); }
        else if (e.closest('.seat') && e.matches('[data-f=hint],[data-f=sub],.ln,.calm') ) { const g = document.createRange(); g.selectNodeContents(n); const a = g.getBoundingClientRect(); for (const x of e.closest('.seat').querySelectorAll('.btns>*,.keys>*,.acts>*,.tok')) { if (!x.offsetParent) continue; const q = x.getBoundingClientRect(); if (q.width > 1 && Math.min(a.right, q.right) - Math.max(a.left, q.left) > 2 && Math.min(a.bottom, q.bottom) - Math.max(a.top, q.top) > 2) C.push(`${s} under ${x.textContent.trim().slice(0, 14)}`); } if (e.scrollWidth > e.clientWidth + 3 && getComputedStyle(e).overflow !== 'visible') C.push(s + ' is cut'); } }
      return { L: [...new Set(L)], C: [...new Set(C)] }; }, keys);
    if (r.L.length) no(`${tag}: English left: ${r.L.join(' | ')}`); if (r.C.length) no(`${tag}: does not fit: ${r.C.join(' | ')}`); await pg.screenshot({ path: `${out}/${id}-${tag}.png` }); };
  const hasPanel = await pg.evaluate(() => !!document.querySelector('#tidalAuth .ta-lang')); if (!hasPanel) no('no language buttons in the TIDAL panel');
  await pg.click('#tidalAuth [data-l=hu]'); await wait(300); await left('panel'); await pg.evaluate(() => document.querySelector('#tidalAuth').remove()); await left('menu');
  await pg.evaluate(() => document.querySelector('#menu [data-act=more]').click()); await left('settings');
  if (!await pg.evaluate(() => { const e = document.querySelector('[data-settings] [data-set=lang]'); const r = e?.getBoundingClientRect(); return r && r.top > 0 && e.closest('.set-body').scrollTop === 0; })) no('no language choice in Settings'); await pg.evaluate(() => document.querySelector('#menu [data-act=more]').click());
  for (const ctl of ['gestures', 'buttons']) {
    await pg.evaluate(c => { const s = __tb.set; s.window = 15; s.target = 5; s.controls = c; __tb.root.dataset.controls = c; __tb.start({ deal: [4, 4], tokens: [3, 3], turn: 0 }); }, ctl); await wait(1200); if (ctl === 'buttons') await left('near-turn');
    const al = () => pg.evaluate(() => [0, 1].map(t => __tb.seats[t].dataset.alarm)); let a = await al(); if (a[0] || a[1] !== 'soon') no('alarm before the draw: ' + a);
    const L = await pg.evaluate(() => ({ d: __tb.L.deck, r: __tb.L.rows })); await pg.mouse.move(L.d.x, L.d.y); await pg.mouse.down(); await pg.mouse.move(L.d.x + 20, L.r[0].y - 60, { steps: 6 }); await pg.mouse.move(L.d.x + 20, L.r[0].y, { steps: 4 }); await pg.mouse.up(); await wait(900);
    a = await al(); if (a[0] || a[1] !== 'now') no('alarm with the card placed: ' + a); await left('near-placed-' + ctl);
    if (ctl === 'buttons') { await pg.evaluate(() => [...document.querySelectorAll('.seat[data-team="0"] [data-act=flip]')].find(e => e.offsetParent)?.click()); await left('near-window');
      await pg.evaluate(() => { const e = [...document.querySelectorAll('.seat[data-team="1"] [data-act=steal]')].find(e => e.offsetParent); e?.click(); }); await left('arming');
      const n = await pg.evaluate(async () => { const g = __tb, n0 = g.deck.length; await g.menu.change('lang', 'en'); const en = g.seats[1].querySelector('[data-f=hint]').textContent; await g.menu.change('lang', 'hu'); return [g.deck.length === n0 && g.phase === 'play' && !!g.active, en, g.seats[1].querySelector('[data-f=hint]').textContent, g.teams[0].name]; }); if (!n[0] || n[1] === n[2]) no('switch during a game: ' + n); } }
  await pg.evaluate(() => { __tb.start({ deal: [4, 4], tokens: [3, 3], turn: 0 }); __tb.win(0, ''); }); await wait(900); await left('win'); await pg.evaluate(() => __tb.win(-1, 'The deck ran out.')); await wait(700); await left('draw');
  if (errs.length) no('page errors ' + [...new Set(errs)].join(' | ')); await pg.close();
}
await b.close(); console.log(bad ? bad + ' FAILED' : 'ALL PASSED'); process.exit(bad ? 1 : 0);