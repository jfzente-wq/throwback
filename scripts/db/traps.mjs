// Year traps: songs whose card year is probably a reissue or a later re-recording. Run after a build, before going live.
//   node scripts/db/traps.mjs [--live <songs.json of the live game>] [--write]
// A song is caught when its card year is 2+ years after
//   - the year in its ISRC (the recording was registered earlier; reissues often keep the old code), or
//   - the earliest Discogs release of the same artist and title (data/db/discogs.json).
// Only songs that are not in the live game yet are checked (live songs were checked when they went in).
// --write: adds the caught songs to scripts/db/hold.json (review only, never a year), so the next build leaves them out.
// A documented first release (first-release.json) or a later Gemini proof can bring a song back.
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { normKey } from '../probe/common.mjs';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const readJson = (f) => JSON.parse(readFileSync(f, 'utf8'));
const songs = readJson('data/db/songs.json').songs;
const live = opt('live') ? readJson(opt('live')).songs
  : JSON.parse(execFileSync('git', ['show', 'origin/main:data/db/songs.json'], { maxBuffer: 1 << 30 })).songs;
const liveKeys = new Set(live.flatMap((s) => [s.isrc, normKey(s.artist, s.title)]));
const discogs = readJson('data/db/discogs.json').songs;
const isrcYear = (isrc) => { const m = /^[A-Z]{2}[A-Z0-9]{3}(\d\d)\d{5}$/.exec(isrc ?? ''); return m ? (+m[1] > 26 ? 1900 : 2000) + +m[1] : null; };

const caught = [];
for (const s of songs) {
  const key = normKey(s.artist, s.title);
  if (liveKeys.has(s.isrc) || liveKeys.has(key) || s.yearNote === 'documented first release') continue;
  const why = [];
  const iy = isrcYear(s.isrc);
  // before 1950 or 25+ years off: a label's own numbering, not a year (Hungaroton codes read as 1937)
  if (iy && iy >= 1950 && iy <= s.year - 2 && iy > s.year - 25) why.push(`ISRC ${iy}`);
  const dy = Math.min(...(discogs[key] ?? []).map((m) => m.year).filter(Boolean));
  if (Number.isFinite(dy) && dy <= s.year - 2) why.push(`Discogs ${dy}`);
  if (why.length) caught.push({ artist: s.artist, title: s.title, year: s.year, why, genres: Object.keys(s.genres) });
}
console.log(`${songs.length} playable, ${songs.filter((s) => !liveKeys.has(s.isrc) && !liveKeys.has(normKey(s.artist, s.title))).length} not live yet, ${caught.length} caught`);
const by = {}; for (const c of caught) for (const g of c.genres) by[g] = (by[g] ?? 0) + 1;
console.log('per genre:', JSON.stringify(Object.fromEntries(Object.entries(by).sort((a, b) => b[1] - a[1]))));
for (const c of caught.slice(0, +opt('show', 40))) console.log(`  ${c.artist} - ${c.title}: ${c.year} (${c.why.join(', ')})`);
if (args.includes('--write')) {
  const hold = readJson('scripts/db/hold.json');
  const have = new Set(hold.map((h) => normKey(h.artist, h.title)));
  const add = caught.filter((c) => !have.has(normKey(c.artist, c.title))).map((c) => ({ artist: c.artist, title: c.title, reason: `year trap: card ${c.year}, ${c.why.join(', ')}` }));
  writeFileSync('scripts/db/hold.json', '[\n' + [...hold, ...add].map((h) => '  ' + JSON.stringify(h)).join(',\n') + '\n]\n');
  console.log(`hold.json: ${add.length} added`);
}
