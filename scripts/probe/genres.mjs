// What to ask each source for, per genre. Adapters read the fields they understand.
//  decades: true -> one extra search per decade ("80s pop hits"), and the probe picks songs evenly per decade.
//    Without it, pop came out as mostly 2019-2025 (the biggest pop playlists are current hits).
//  onePerSong: true -> keep only the most popular version of each song (Christmas: hundreds of covers per song).
export const GENRES = {
  'nu-metal': {
    label: 'Nu-metal',
    years: [1994, 2012],
    queries: ['nu metal', 'nu-metal', 'best of nu metal', 'nu metal classics', '2000s nu metal', 'nu metal hits'],
    tags: ['nu metal', 'nu-metal'],          // MusicBrainz / Wikidata / Wikipedia genre labels
  },
  'christmas': {
    label: 'Christmas',
    years: [1940, 2026],                     // owner 2026-12-15: Christmas may go before 1960
    queries: ['christmas hits', 'christmas classics', 'christmas songs', 'best christmas songs', 'christmas pop'],
    tags: ['Christmas music', 'christmas music', 'Christmas song', 'christmas'],
    onePerSong: true,
  },
  'hip-hop': {
    label: 'Hip-hop',
    years: [1979, 2026],
    queries: ['hip hop classics', 'best hip hop songs', 'hip hop hits', 'rap classics', 'old school hip hop'],
    decadeWord: 'hip hop',
    decades: true,
    tags: ['hip hop', 'hip-hop', 'rap', 'hip hop music'],
  },
  'electronic': {
    label: 'Electronic',
    years: [1977, 2026],
    queries: ['electronic classics', 'best edm songs', 'dance hits', 'house classics', 'electronic music hits', 'eurodance'],
    decadeWord: 'dance',
    decades: true,
    tags: ['electronic', 'electronic dance music', 'house', 'eurodance', 'trance', 'edm', 'electronic music', 'house music'],
  },
  'pop': {
    label: 'Pop',
    years: [1960, 2026],
    queries: ['pop classics', 'best pop songs', 'pop hits'],
    decadeWord: 'pop',
    decades: true,
    tags: ['pop', 'pop music', 'dance-pop', 'teen pop', 'synth-pop'],
  },
  // Not in the first full run (2026-12-15); defined so a sixth genre can be added on top of the database.
  'rock': {
    label: 'Rock',
    years: [1960, 2026],
    queries: ['rock classics', 'best rock songs', 'rock hits', 'classic rock', 'rock anthems'],
    decadeWord: 'rock',
    decades: true,
    tags: ['rock', 'rock music', 'hard rock', 'alternative rock'],
  },
};

// How many candidate songs the full run looks up per genre (it keeps only songs found in 2+ playlists, so a genre
// may end up with fewer). The first full run (2026-12-15) covers these five genres.
export const FULL_RUN = { 'nu-metal': 400, christmas: 500, 'hip-hop': 900, electronic: 900, pop: 1400 };
export const DEFAULT_CANDIDATES = 600;

const decName = (d) => (d < 2000 ? String(d).slice(2) : String(d)) + 's';

/** Decades a genre covers (first full decade from its start year, e.g. hip-hop 1979 -> 1980). */
export function decadesOf(g) {
  const [y0, y1] = g.years ?? [1960, 2026];
  const out = [];
  for (let d = Math.ceil(y0 / 10) * 10; d <= y1; d += 10) out.push(d);
  return out;
}

/** Search plan: [{ q, decade }] with base and decade queries interleaved, so a source that reads only the
 *  first N queries (YouTube's daily search quota) still covers every decade. */
export function queryPlan(g) {
  const base = g.queries.map((q) => ({ q, decade: null }));
  if (!g.decades) return base;
  const dec = decadesOf(g).map((d) => ({ q: `${decName(d)} ${g.decadeWord ?? g.label.toLowerCase()} hits`, decade: d }));
  const out = [];
  for (let i = 0; i < Math.max(base.length, dec.length); i++) { if (dec[i]) out.push(dec[i]); if (base[i]) out.push(base[i]); }
  return out;
}

/** Round-robin over per-query candidate lists: [[a1,a2],[b1],[c1,c2]] -> a1,b1,c1,a2,c2 (max n, no duplicates). */
export function balanced(lists, n, idOf = (x) => x.id) {
  const out = [], seen = new Set();
  for (let i = 0; out.length < n && lists.some((l) => l.length > i); i++) {
    for (const l of lists) {
      if (out.length >= n) break;
      const x = l[i];
      if (x && !seen.has(idOf(x))) { seen.add(idOf(x)); out.push(x); }
    }
  }
  return out;
}
