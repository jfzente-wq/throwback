// "US charts" (data/songs_v1.json) is an older, separate list. A song that is also in the database must have the same year and play
// the same recording in every genre, so year, TIDAL id and length are copied from data/db/songs.json. Songs that are only in the
// old list stay as they are. Run after every build:  node scripts/db/sync-charts.mjs [--write]
import { readFileSync, writeFileSync } from 'node:fs';
import { normKey } from '../probe/common.mjs';

const read = (f) => JSON.parse(readFileSync(f, 'utf8'));
const FILE = 'data/songs_v1.json';
const charts = read(FILE);
const db = new Map(read('data/db/songs.json').songs.map((s) => [normKey(s.artist, s.title), s]));
let years = 0, tracks = 0, both = 0;
for (const c of charts) {
  const s = db.get(normKey(c.artist, c.title));
  if (!s) continue;
  both++;
  if (c.year !== s.year) { years++; c.year = s.year; }
  if (c.tidalId !== s.tidalId) { tracks++; c.tidalId = s.tidalId; c.durationSec = s.durationSec; if (s.clipStartSec != null) c.clipStartSec = s.clipStartSec; }
}
console.log(`US charts: ${charts.length} songs, ${both} also in the database, ${years} years and ${tracks} recordings brought in line`);
if (process.argv.includes('--write')) writeFileSync(FILE, JSON.stringify(charts, null, 2));
