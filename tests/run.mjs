// Browser tests on the production build (npm run build first): node tests/run.mjs [quick]. quick = the default look and one other, for every deploy.
import { spawn } from 'node:child_process'; import { cpSync, mkdirSync } from 'node:fs'; import { preview } from 'vite';
const quick = process.argv.includes('quick'), all = ['posterwar', 'pw-night', 'pw-woodtype', 'pw-cutout', 'pw-swiss', 'pw-riso', 'turntable', 'mixtape', 'festival', 'departures'], looks = quick ? ['posterwar', 'pw-night'] : all;
mkdirSync('dist/data/db', { recursive: true }); for (const f of ['songs_v1.json', 'blocklist.json', 'db/game.json']) cpSync('data/' + f, 'dist/data/' + f);
const server = await preview({ preview: { port: 5311, strictPort: true } }); const failed = [];
const run = (...a) => new Promise((done) => { let o = ''; const c = spawn(process.execPath, ['tests/' + a[0], ...a.slice(1)], { env: { ...process.env, BASE: 'http://localhost:5311/throwback/designs/' } }); c.stdout.on('data', (d) => { o += d; }); c.stderr.on('data', (d) => { o += d; }); c.on('close', (code) => { console.log((code ? 'FAIL ' : 'ok   ') + a.join(' ')); if (code) { failed.push(a.join(' ')); console.log(o.split('\n').filter((l) => !l.startsWith('ok ')).join('\n')); } done(); }); });
for (const l of looks) { await run('play.mjs', l); await run('gestures.mjs', l); await run('rules.mjs', l); }
await run('lang.mjs', 'probe-out/lang', looks.join(','));
await new Promise((r) => server.httpServer.close(r)); console.log(failed.length ? failed.length + ' FAILED: ' + failed.join(', ') : 'ALL PASSED'); process.exit(failed.length ? 1 : 0);
