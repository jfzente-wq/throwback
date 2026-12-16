// Collect popular studio tracks per artist from the keyless Deezer API as new candidates.
// Never decides a release year; outputs data/db/candidates/artists.json for the enrich/build pipeline.
//
// Usage:
//   node scripts/db/artists.mjs [--dry] [--limit N] [--min-rank N] [--seeds-only] [--verbose]

import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CACHE_DIR, cleanTitle, fetchJson, normKey, sleep, UNWANTED } from '../probe/common.mjs';
import { GENRES } from '../probe/genres.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const DB = process.env.DB_DIR ? resolve(process.env.DB_DIR) : join(ROOT, 'data/db');
const SEEDS_PATH = join(ROOT, 'scripts/db/seeds.json');
const OUT_PATH = join(DB, 'candidates', 'artists.json');

const API = 'https://api.deezer.com';
const GAP_MS = 130; // <= 8 requests/second
const RETRYABLE = new Set([4, 700]); // QUOTA, SERVICE_BUSY
const NOT_FOUND = 800; // DATA_NOT_FOUND

export const MIN_RANK = 500000;
export const MIN_RANK_HU = 60000;
const MAX_PER_ARTIST = 15;
const MIN_SONGS_IN_GAME = 2;
const GENRE_SHARE_MIN = 0.4;
const RANK_SWEEP = [200000, 300000, 400000, 500000];

const ARTIST_ALIAS = {
  'tupac': '2pac', 'tupac shakur': '2pac', '2 pac': '2pac', 'makaveli': '2pac',
  'biggie': 'notorious b i g', 'biggie smalls': 'notorious b i g',
  'puff daddy': 'diddy', 'p diddy': 'diddy',
  'snoop doggy dogg': 'snoop dogg', 'snoop lion': 'snoop dogg',
  'yasiin bey': 'mos def', 'ye': 'kanye west', 'p nk': 'pink',
  'mark ronson': 'mark ronson', 'jay z': 'jay z', 'jayz': 'jay z',
  'dr dre': 'dr dre', 'dre': 'dr dre', 'mc hammer': 'hammer',
};

const MULTI_ARTIST_RE = /\b(feat\.?|ft\.?|featuring|with|vs\.?|versus)\b/i;
// Christmas has its own genre (one version per song), so an artist's Christmas song is no pop candidate
const EXTRA_JUNK_RE = /\b(christmas|x-?mas|santa|jingle bells?|merry little|winter wonderland|let it snow|silent night|sleigh ride|rudolph|unplugged|inversions|intro|interlude|sped[\s-]?up|remixes|commentary|a\s*capp?ella)\b/i;
const HU_HINT_RE = /[áéíóöőúüű]|\b(nem|vagy|egy|meg|csak|mar|meg|lesz|volt|mint|sziv|elet|utca|penz|vilag|ejszaka|este|hogy|ezt|azt|itt|ott|veled|velem|nekem|neked|minden|semmi|kicsi|nagy|szep|rossz|magyar|budapest|pest|kurva|fasz|csaj|helo|szia)\b/i;

const args = process.argv.slice(2);
const flag = (k) => args.includes('--' + k);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };

const DRY = flag('dry');
const VERBOSE = flag('verbose');
const SEEDS_ONLY = flag('seeds-only');
const LIMIT = opt('limit', null) ? Number(opt('limit', null)) : null;
const ACTIVE_MIN_RANK = opt('min-rank', null) ? Number(opt('min-rank', null)) : MIN_RANK;

/** Normalise full artist name via normKey without splitting band names like "Earth, Wind & Fire". */
function canonArtist(name) {
  const k = normKey('x', name).split('|')[1];
  return ARTIST_ALIAS[k] ?? k;
}

function normTitle(title) {
  return normKey('x', title).split('|')[1];
}

function isMultiArtist(name) {
  const s = String(name ?? '').trim();
  if (!s) return true;
  if (MULTI_ARTIST_RE.test(s)) return true;
  if ((s.match(/&/g) ?? []).length >= 2) return true;
  return false;
}

function isHungarianGenres(genres) {
  return genres.some((g) => g === 'hungarian' || GENRES[g]?.parent === 'hungarian');
}

function evictCache(url) {
  const key = createHash('sha1').update('GET ' + url + ' ').digest('hex');
  const file = join(CACHE_DIR, key.slice(0, 2), key + '.json');
  try { if (existsSync(file)) unlinkSync(file); } catch { /* ignore */ }
}

/** GET a Deezer API path; handles 200-with-error bodies like scripts/probe/sources/deezer.mjs. */
async function dz(path, tries = 6) {
  const url = path.startsWith('http') ? path : API + path;
  for (let i = 0; ; i++) {
    const v = await fetchJson(url, { gapMs: GAP_MS });
    if (!v || !v.error) return v;
    const code = v.error.code;
    if (code === NOT_FOUND) return null;
    evictCache(url);
    if (!RETRYABLE.has(code) || i >= tries) {
      throw new Error(`Deezer error ${code} ${v.error.type}: ${v.error.message} (${url})`);
    }
    console.log(`[deezer] ${v.error.message} (code ${code}), waiting ${5 * (i + 1)} s`);
    await sleep(5000 * (i + 1));
  }
}

function loadExistingKeys() {
  const keys = new Set();
  const canonKeys = new Set();
  const isrcs = new Set();

  const songsData = JSON.parse(readFileSync(join(DB, 'songs.json'), 'utf8'));
  for (const s of songsData.songs ?? []) {
    keys.add(normKey(s.artist, s.title));
    canonKeys.add(canonArtist(s.artist) + '|' + normTitle(s.title));
    if (s.isrc) isrcs.add(s.isrc);
  }

  const candDir = join(DB, 'candidates');
  if (existsSync(candDir)) {
    for (const f of readdirSync(candDir)) {
      if (!f.endsWith('.json') || f === 'artists.json') continue;
      const c = JSON.parse(readFileSync(join(candDir, f), 'utf8'));
      for (const s of c.songs ?? []) {
        if (s.key) keys.add(s.key);
        if (s.artist && s.title) {
          keys.add(normKey(s.artist, s.title));
          canonKeys.add(canonArtist(s.artist) + '|' + normTitle(s.title));
        }
        if (s.isrc) isrcs.add(s.isrc);
      }
    }
  }
  return { songs: songsData.songs ?? [], keys, canonKeys, isrcs };
}

function buildArtistList(songs) {
  const byCanon = new Map();
  const skippedInput = [];

  // Group all songs.json entries by canonical artist name
  for (const s of songs) {
    if (isMultiArtist(s.artist)) {
      skippedInput.push({ name: s.artist, reason: 'multi-artist credit' });
      continue;
    }
    const canon = canonArtist(s.artist);
    if (!canon) continue;
    let rec = byCanon.get(canon);
    if (!rec) {
      rec = {
        canon,
        spellings: new Map(),
        songCount: 0,
        nonXmasCount: 0,
        titles: new Set(),
        genreCounts: new Map(),
        seedGenres: new Set(),
        inGame: false,
      };
      byCanon.set(canon, rec);
    }
    rec.spellings.set(s.artist, (rec.spellings.get(s.artist) ?? 0) + 1);
    rec.songCount++;
    rec.titles.add(normTitle(s.title));
    let hasNonXmas = false;
    for (const g of Object.keys(s.genres ?? {})) {
      if (g === 'christmas' || GENRES[g]?.derived) continue;
      if (!GENRES[g]) continue;
      hasNonXmas = true;
      rec.genreCounts.set(g, (rec.genreCounts.get(g) ?? 0) + 1);
    }
    if (hasNonXmas) rec.nonXmasCount++;
  }

  // Keep artists with >= MIN_SONGS_IN_GAME songs
  const artists = new Map();
  if (!SEEDS_ONLY) {
    for (const [canon, rec] of byCanon) {
      if (rec.songCount < MIN_SONGS_IN_GAME) continue;
      const displayName = [...rec.spellings.entries()].sort((a, b) => b[1] - a[1])[0][0];
      const genres = new Set();
      if (rec.nonXmasCount > 0) {
        for (const [g, n] of rec.genreCounts) {
          if (n / rec.nonXmasCount >= GENRE_SHARE_MIN) genres.add(g);
        }
      }
      rec.inGame = true;
      artists.set(canon, {
        canon,
        name: displayName,
        songCount: rec.songCount,
        titles: rec.titles,
        genres,
        seedGenres: new Set(),
        inGame: true,
      });
    }
  }

  // Add seed artists
  const seeds = JSON.parse(readFileSync(SEEDS_PATH, 'utf8'));
  for (const [genreId, names] of Object.entries(seeds)) {
    if (!GENRES[genreId]) throw new Error(`Unknown genre in seeds.json: ${genreId}`);
    for (const name of names) {
      const canon = canonArtist(name);
      if (!canon) continue;
      let a = artists.get(canon);
      if (a) {
        a.genres.add(genreId);
        a.seedGenres.add(genreId);
      } else {
        const single = byCanon.get(canon);
        artists.set(canon, {
          canon,
          name,
          songCount: single?.songCount ?? 0,
          titles: single?.titles ?? new Set(),
          genres: new Set([genreId]),
          seedGenres: new Set([genreId]),
          inGame: (single?.songCount ?? 0) >= MIN_SONGS_IN_GAME,
        });
      }
    }
  }

  // Drop non-seed artists with no eligible genres (e.g. Christmas-only)
  const skippedNoGenre = [];
  for (const [canon, a] of [...artists.entries()]) {
    if (a.genres.size === 0) {
      skippedNoGenre.push({ name: a.name, songCount: a.songCount, reason: 'no eligible non-derived non-christmas genre (>=40%)' });
      artists.delete(canon);
    }
  }

  // Deterministic order: seeds first if limiting? No, sort by songCount desc then name so top artists are always first,
  // or keep seeds included when testing with --limit.
  const list = [...artists.values()].sort((a, b) => b.songCount - a.songCount || a.name.localeCompare(b.name));
  return { list, skippedNoGenre, multiSkippedCount: skippedInput.length };
}

async function main() {
  const t0 = Date.now();
  const { songs, keys: existingKeys, canonKeys: existingCanonKeys, isrcs: existingIsrcs } = loadExistingKeys();
  const { list: allArtists, skippedNoGenre } = buildArtistList(songs);

  let workList = allArtists;
  if (LIMIT != null && LIMIT > 0) {
    // When testing with --limit, take a mix: 2/3 from songs.json artists, 1/3 from seed-only artists
    const inGame = allArtists.filter((a) => a.inGame);
    const seedOnly = allArtists.filter((a) => !a.inGame);
    if (SEEDS_ONLY) {
      workList = seedOnly.slice(0, LIMIT);
    } else {
      const nSeed = Math.min(seedOnly.length, Math.floor(LIMIT / 3));
      const nGame = Math.min(inGame.length, LIMIT - nSeed);
      workList = [...inGame.slice(0, nGame), ...seedOnly.slice(0, nSeed)];
    }
  }

  console.log(`Loaded ${songs.length} songs, ${existingKeys.size} existing candidate/song keys.`);
  console.log(`Processing ${workList.length} of ${allArtists.length} artists (${skippedNoGenre.length} skipped: no eligible genre).`);

  const skipped = [...skippedNoGenre];
  const doubtfulSeeds = [];
  const rawCandidates = new Map(); // key -> candidate object (before rank filter)
  let matchedArtists = 0;
  let apiErrors = 0;

  for (let idx = 0; idx < workList.length; idx++) {
    const a = workList[idx];
    if (idx > 0 && idx % 100 === 0) {
      const elapsed = ((Date.now() - t0) / 1000).toFixed(0);
      console.log(`Progress: ${idx}/${workList.length} artists (${elapsed}s, ${rawCandidates.size} pre-rank candidates)`);
    }

    let searchRes;
    try {
      searchRes = await dz(`/search/artist?q=${encodeURIComponent(a.name)}&limit=50`);
    } catch (e) {
      apiErrors++;
      skipped.push({ name: a.name, songCount: a.songCount, seed: [...a.seedGenres], reason: `API error: ${e.message}` });
      continue;
    }

    const exact = (searchRes?.data ?? []).filter((cand) => canonArtist(cand.name) === a.canon);
    if (!exact.length) {
      skipped.push({ name: a.name, songCount: a.songCount, seed: [...a.seedGenres], reason: 'no exact Deezer artist match' });
      continue;
    }
    exact.sort((x, y) => (y.nb_fan ?? 0) - (x.nb_fan ?? 0));
    const match = exact[0];

    let topRes;
    try {
      topRes = await dz(`/artist/${match.id}/top?limit=50`);
    } catch (e) {
      apiErrors++;
      skipped.push({ name: a.name, songCount: a.songCount, seed: [...a.seedGenres], reason: `API error on top: ${e.message}` });
      continue;
    }

    const topTracks = topRes?.data ?? [];
    if (!topTracks.length) {
      skipped.push({ name: a.name, songCount: a.songCount, seed: [...a.seedGenres], deezerId: match.id, reason: 'no top tracks on Deezer' });
      continue;
    }

    // Confirm identity for artists already in songs.json (>=2 songs)
    if (a.inGame) {
      const confirmed = topTracks.some((t) => {
        const nt1 = normTitle(t.title_short || t.title);
        const nt2 = normTitle(t.title);
        return a.titles.has(nt1) || a.titles.has(nt2);
      });
      if (!confirmed) {
        skipped.push({
          name: a.name,
          songCount: a.songCount,
          seed: [...a.seedGenres],
          deezerId: match.id,
          deezerName: match.name,
          fans: match.nb_fan ?? 0,
          sampleTop: topTracks.slice(0, 3).map((t) => t.title_short || t.title),
          reason: 'none of songs.json titles found in Deezer top 50',
        });
        continue;
      }
    }

    // Filter to main artist, clean, non-junk, deduplicated by key
    const perArtist = new Map();
    const perArtistIsrc = new Set();
    const sortedTop = [...topTracks].sort((x, y) => (y.rank ?? 0) - (x.rank ?? 0));
    for (const t of sortedTop) {
      if (t.type && t.type !== 'track') continue;
      if (String(t.artist?.id) !== String(match.id)) continue;
      const rawTitle = t.title_short || t.title;
      const fullCheck = `${t.title ?? ''} ${t.title_version ?? ''}`;
      if (!rawTitle || !t.artist?.name || UNWANTED.test(fullCheck) || EXTRA_JUNK_RE.test(fullCheck)) continue;
      const title = cleanTitle(rawTitle);
      const key = normKey(t.artist.name, title);
      if (!key || key.startsWith('|') || key.endsWith('|')) continue;
      if (perArtist.has(key)) continue;
      if (t.isrc && perArtistIsrc.has(t.isrc)) continue;
      perArtist.set(key, {
        key,
        artist: t.artist.name,
        title,
        isrc: t.isrc ?? null,
        ids: { deezer: String(t.id) },
        metrics: { deezerRank: t.rank ?? 0 },
        genres: [...a.genres].sort(),
      });
      if (t.isrc) perArtistIsrc.add(t.isrc);
    }

    const top15 = [...perArtist.values()].slice(0, MAX_PER_ARTIST);
    matchedArtists++;

    // Sanity check seed-only artists
    if (a.seedGenres.size > 0 && !a.inGame) {
      const concerns = [];
      const topRank = top15[0]?.metrics?.deezerRank ?? 0;
      const titles15 = top15.map((t) => t.title);
      if (top15.length === 0) concerns.push('0 clean main-artist tracks');
      if (a.seedGenres.has('hu-rap')) {
        if ((match.nb_fan ?? 0) < 500) concerns.push(`low fans (${match.nb_fan ?? 0})`);
        if (topRank < MIN_RANK_HU) concerns.push(`low top rank (${topRank})`);
        const huMatches = titles15.filter((t) => HU_HINT_RE.test(t)).length;
        if (titles15.length > 0 && huMatches === 0) concerns.push('no Hungarian characters/words in top 15 titles');
      } else {
        if ((match.nb_fan ?? 0) < 10000) concerns.push(`low fans (${match.nb_fan ?? 0})`);
        if (topRank < 250000) concerns.push(`low top rank (${topRank})`);
      }
      if (a.titles.size > 0) {
        const hit1 = topTracks.some((t) => a.titles.has(normTitle(t.title_short || t.title)) || a.titles.has(normTitle(t.title)));
        if (!hit1) concerns.push('1 existing song in songs.json not in top 50');
      }
      if (concerns.length) {
        doubtfulSeeds.push({
          name: a.name,
          seedGenres: [...a.seedGenres],
          deezerId: match.id,
          deezerName: match.name,
          fans: match.nb_fan ?? 0,
          topRank,
          sampleTop: titles15.slice(0, 5),
          concerns,
        });
      }
    }

    // Drop already-existing candidates or songs.json tracks
    for (const s of top15) {
      const ck = canonArtist(s.artist) + '|' + normTitle(s.title);
      if (existingKeys.has(s.key) || existingCanonKeys.has(ck) || (s.isrc && existingIsrcs.has(s.isrc))) continue;
      const prev = rawCandidates.get(s.key);
      if (prev) {
        const mergedGenres = new Set([...prev.genres, ...s.genres]);
        prev.genres = [...mergedGenres].sort();
        if ((s.metrics.deezerRank ?? 0) > (prev.metrics.deezerRank ?? 0)) {
          prev.metrics.deezerRank = s.metrics.deezerRank;
          prev.ids.deezer = s.ids.deezer;
          if (s.isrc) prev.isrc = s.isrc;
        }
      } else {
        rawCandidates.set(s.key, s);
      }
    }
  }

  const allNew = [...rawCandidates.values()];

  // Threshold sweep
  console.log('\n--- Rank Threshold Sweep (HU fixed at ' + MIN_RANK_HU + ') ---');
  for (const thr of RANK_SWEEP) {
    let hu = 0, intl = 0;
    for (const s of allNew) {
      const rank = s.metrics.deezerRank ?? 0;
      if (isHungarianGenres(s.genres)) {
        if (rank >= MIN_RANK_HU) hu++;
      } else {
        if (rank >= thr) intl++;
      }
    }
    console.log(`  MIN_RANK=${thr}: ${hu + intl} total (${intl} international, ${hu} Hungarian)`);
  }

  // Final selection using ACTIVE_MIN_RANK
  const finalSongs = allNew
    .filter((s) => {
      const rank = s.metrics.deezerRank ?? 0;
      return isHungarianGenres(s.genres) ? rank >= MIN_RANK_HU : rank >= ACTIVE_MIN_RANK;
    })
    .sort((a, b) => (b.metrics.deezerRank ?? 0) - (a.metrics.deezerRank ?? 0) || a.key.localeCompare(b.key));

  const elapsedSec = ((Date.now() - t0) / 1000).toFixed(1);
  console.log(`\nDone in ${elapsedSec} s.`);
  console.log(`Artists processed: ${workList.length}, matched: ${matchedArtists}, skipped: ${skipped.length}, API errors: ${apiErrors}`);
  console.log(`New candidates (MIN_RANK=${ACTIVE_MIN_RANK}, MIN_RANK_HU=${MIN_RANK_HU}): ${finalSongs.length} (from ${allNew.length} before rank filter)`);
  console.log(`Doubtful seeds: ${doubtfulSeeds.length}`);

  if (VERBOSE) {
    console.log('\nSkipped artists:');
    for (const s of skipped) console.log(' ', JSON.stringify(s));
    console.log('\nDoubtful seeds:');
    for (const d of doubtfulSeeds) console.log(' ', JSON.stringify(d));
  }

  if (DRY) {
    console.log('--dry specified: did not write', OUT_PATH);
    return;
  }

  mkdirSync(dirname(OUT_PATH), { recursive: true });
  const lines = [
    '{',
    ` "kind": "artists",`,
    ` "generatedAt": ${JSON.stringify(new Date().toISOString())},`,
    ` "candidates": ${finalSongs.length},`,
    ` "songs": [`,
    ...finalSongs.map((s, i) => '  ' + JSON.stringify(s) + (i < finalSongs.length - 1 ? ',' : '')),
    ' ]',
    '}',
    '',
  ];
  writeFileSync(OUT_PATH, lines.join('\n'));
  console.log(`Wrote ${finalSongs.length} candidates to ${OUT_PATH}`);
}

await main();
