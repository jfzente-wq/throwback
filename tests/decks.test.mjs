// Deck rules on the real song data: node --test tests/*.test.mjs
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
const src = readFileSync(new URL('../src/core/songs.js', import.meta.url), 'utf8').replace(/import \{ freshFirst \}.*/, 'const freshFirst = (l) => l;').replace(/const BASE = .*/, "const BASE = '';");
const { buildDeck, pick } = await import('data:text/javascript,' + encodeURIComponent(src));
const db = JSON.parse(readFileSync(new URL('../data/db/game.json', import.meta.url)));
const pool = (ids, diff = 'normal') => { const by = new Map(); for (const id of ids) for (const s of db.songs) if (s.genres[id]) { const x = by.get(s.tidalId) ?? { a: s.artist, t: s.title, y: s.year, tid: s.tidalId, band: s.genres[id].band, sc: s.genres[id].score, cats: {} }; x.cats[id] = s.genres[id].score; by.set(s.tidalId, x); } return pick([...by.values()], { diff, y0: 0, y1: 9999 }); };
const most = (l, f) => { const n = {}; for (const s of l) n[f(s)] = (n[f(s)] || 0) + 1; return Math.max(...Object.values(n)); };
test('every genre: no song twice, at most 3 per artist and 4 per year', () => {
  for (const id of Object.keys(db.genres)) { const d = buildDeck(pool([id], 'fan')); assert.equal(new Set(d.map((s) => s.tid)).size, d.length, id); assert.ok(most(d, (s) => s.a.trim().toLowerCase()) <= 3, id); assert.ok(most(d, (s) => s.y) <= 4, id); }
});
test('a wide genre keeps 2 songs per year', () => { assert.ok(most(buildDeck(pool(['pop'])), (s) => s.y) <= 2); });
test('a genre of a few years still has cards for a whole game', () => { for (const id of ['phonk', 'british-invasion', 'new-jack-swing', 'disco']) { const n = buildDeck(pool([id])).length; assert.ok(n >= 25, id + ' ' + n); } });
test('mixed genres share the first cards fairly', () => { let pop = 0; for (let i = 0; i < 40; i++) pop += buildDeck(pool(['rock', 'hu-pop'])).slice(-40).filter((s) => 'hu-pop' in s.cats).length; pop /= 40; assert.ok(pop > 16 && pop < 25, String(pop)); });
test('US charts and the database never disagree', async () => {
  const { normKey } = await import('../scripts/probe/common.mjs'); const m = new Map(db.songs.map((s) => [normKey(s.artist, s.title), s]));
  const bad = JSON.parse(readFileSync(new URL('../data/songs_v1.json', import.meta.url))).filter((c) => { const s = m.get(normKey(c.artist, c.title)); return s && (s.year !== c.year || s.tidalId !== c.tidalId); });
  assert.equal(bad.length, 0, 'run node scripts/db/sync-charts.mjs --write: ' + bad.slice(0, 5).map((c) => c.title));
});
