// Full song database run. Three steps, each resumable, each safe to repeat:
//
//   node scripts/db/run.mjs collect <genre,...|full> [--max N]
//       GitHub (needs the TIDAL / YouTube keys): every source's playlists for the genre -> merged, one version per
//       song (Christmas), decade-balanced candidate list -> data/db/candidates/<genre>.json
//   node scripts/db/run.mjs enrich --worker pc|gh|tidal [--part i/n] [--sources a,b] [--hours H] [--limit N] [--commit]
//       Looks up every candidate song once (a song in three genres is looked up once). One line per song is appended
//       to data/db/enriched/<worker>.jsonl the moment it is done, so a crash or reboot loses at most one song; a
//       restart skips everything already in any enriched file. --part splits the songs between workers by key hash
//       (PC = 0/2 without keys, GitHub = 1/2 with all sources, "tidal" = TIDAL-only pass over the PC's half).
//   node scripts/db/run.mjs build
//       Merges candidates + lookups -> data/db/songs.json (playable, verified songs with per-genre popularity and
//       band), data/db/review.json (everything uncertain: never in the game) and data/db/report.md.
//
// Adding a genre later: `collect <new genre>`, `enrich` (only its new songs are looked up; songs already in the
// database just gain the new genre tag), `build`.
// DB_DIR (default data/db) lets a test run write somewhere else.
import { readFileSync, writeFileSync, appendFileSync, mkdirSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { GENRES, FULL_RUN, DEFAULT_CANDIDATES, decadesOf, childrenOf } from '../probe/genres.mjs';
import { normKey } from '../probe/common.mjs';
import { stayAwake } from '../probe/stayawake.mjs';
import { loadAdapters, newStats, collectAll, mergeTracks, onePerSongByTitle, onePerSongByWork, pickSongs, enrichSong, yearVerdict, ser } from '../probe/lib.mjs';

const DB = process.env.DB_DIR || 'data/db';
const args = process.argv.slice(2);
const cmd = args[0];
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const flag = (k) => args.includes('--' + k);
const readJson = (f, d) => { try { return JSON.parse(readFileSync(f, 'utf8')); } catch { return d; } };
const writeJson = (f, o) => { mkdirSync(join(f, '..'), { recursive: true }); writeFileSync(f, JSON.stringify(o, null, 1)); };
const hashPart = (key, n) => parseInt(createHash('sha1').update(key).digest('hex').slice(0, 8), 16) % n;
const now = () => new Date().toISOString();

function gitCommit(msg) {
  try {
    execFileSync('git', ['add', DB], { stdio: 'ignore' });
    try { execFileSync('git', ['diff', '--cached', '--quiet']); return; } catch { /* something staged */ }
    execFileSync('git', ['commit', '-q', '-m', msg + '\n\nCo-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>'], { stdio: 'ignore' });
    for (let i = 0; i < 3; i++) {
      try { execFileSync('git', ['pull', '--rebase', '--autostash', '-q'], { stdio: 'ignore' }); execFileSync('git', ['push', '-q'], { stdio: 'ignore' }); console.log('committed + pushed:', msg); return; }
      catch (e) { console.log('push failed, retrying:', e.message.split('\n')[0]); }
    }
  } catch (e) { console.log('commit failed (data is safe on disk, next commit retries):', e.message.split('\n')[0]); }
}

// ------------------------------------------------------------------ collect
async function collect() {
  const which = args[1] === 'full' ? Object.keys(FULL_RUN) : String(args[1] || '').split(',').filter(Boolean);
  if (!which.length || which.some((g) => !GENRES[g])) { console.error('collect <genre,...|full>; genres:', Object.keys(GENRES).join(', ')); process.exit(1); }
  stayAwake('throwback DB collect');
  const adapters = await loadAdapters(opt('sources', '') ? opt('sources').split(',') : null);
  for (const genreId of which) {
    const genre = GENRES[genreId];
    const max = +opt('max', FULL_RUN[genreId] ?? DEFAULT_CANDIDATES);
    const stats = newStats(adapters);
    const t = Date.now();
    const raw = await collectAll(genreId, genre, adapters, stats);
    const { songs, ranked: all } = mergeTracks(raw);
    let ranked = all;
    const merged = [];
    if (genre.onePerSong) ranked = onePerSongByTitle(ranked, merged);
    // 2+ playlists (or a song with 10+ Wikipedia languages): one playlist alone is too thin to call it the genre
    const pick = pickSongs(ranked, genre, max, { minPlaylists: 2 });
    const out = {
      genre: genreId, generatedAt: now(), ranOn: process.env.GITHUB_ACTIONS ? 'GitHub Actions' : 'PC',
      merged: songs.size, afterOnePerSong: ranked.length, candidates: pick.length, seconds: Math.round((Date.now() - t) / 1000),
      sources: Object.fromEntries(Object.entries(stats).map(([k, v]) => [k, v.missing.length ? 'skipped' : v.collect])),
      playlists: Object.fromEntries(Object.entries(raw).map(([k, r]) => [k, (r.playlists ?? []).map((p) => ({ id: p.id, title: p.title, decade: p.decade ?? null }))])),
      songs: pick.map((s) => {
        const j = ser(s);
        // per source: how many of its playlists had the song (the playlist ids themselves are not needed later)
        j.bySource = Object.fromEntries(Object.entries(j.bySource).map(([k, b]) => [k, { playlists: b.playlists.length, nPl: b.nPl, bestPos: b.bestPos }]));
        delete j.isrcs; delete j.years; delete j.tags;
        return j;
      }),
    };
    writeJson(join(DB, 'candidates', genreId + '.json'), out);
    console.log(`[${genreId}] ${songs.size} merged -> ${ranked.length} -> ${pick.length} candidates in ${out.seconds} s`);
  }
  if (flag('commit')) gitCommit(`DB collect: ${which.join(', ')}`);
}

// ------------------------------------------------------------------ enrich
// a later re-recording listed under the song's own name: "[2018]", "(2024 Rework)"
const REMADE_RE = /[([][^)\]]*(\b20\d\d\b|rework|re-?record)[^)\]]*[)\]]/i;
// Songs whose playlists carry a later re-recording: the original recording to use instead {key: {isrc, dur, why}}.
// Lookups of another recording do not count, so a pinned song is looked up again and stays out of the game until then.
const PINS = readJson(join(DB, 'recordings.json'), {});
function loadCandidates(genres = null) {
  const dir = join(DB, 'candidates');
  const byKey = new Map();
  if (!existsSync(dir)) return byKey;
  for (const f of readdirSync(dir).filter((f) => f.endsWith('.json'))) {
    const c = readJson(join(dir, f), null);
    if (!c || (genres && c.kind !== 'artists' && !genres.includes(c.genre))) continue;
    if (c.kind === 'artists') { // most popular songs of known artists (artists.mjs): no playlists behind them
      for (const s of c.songs) {
        const of = Object.fromEntries(s.genres.filter((g) => GENRES[g] && (!genres || genres.includes(g))).map((g) => [g, { ...s, genres: undefined, genreAgree: null, playlistCount: 0, bySource: {}, viaArtist: true }]));
        const cur = byKey.get(s.key);
        if (cur) { for (const g in of) cur.genres[g] ??= of[g]; } else if (Object.keys(of).length) byKey.set(s.key, { key: s.key, artist: s.artist, title: s.title, isrc: s.isrc, ids: { ...s.ids }, genres: of });
      }
      continue;
    }
    for (const s of c.songs) {
      const cur = byKey.get(s.key);
      if (cur) {
        if (REMADE_RE.test(cur.title) && !REMADE_RE.test(s.title)) Object.assign(cur, { artist: s.artist, title: s.title, isrc: s.isrc, ids: { ...s.ids } });
        cur.genres[c.genre] = s; continue;
      }
      byKey.set(s.key, { key: s.key, artist: s.artist, title: s.title, isrc: s.isrc, ids: { ...s.ids }, genres: { [c.genre]: s } });
    }
  }
  for (const [k, pin] of Object.entries(PINS)) { const c = byKey.get(k); if (c) Object.assign(c, { isrc: pin.isrc, ids: {}, pin }); }
  return byKey;
}
function loadEnriched() {
  const dir = join(DB, 'enriched');
  const out = {}; // worker -> Map(key -> record)
  if (!existsSync(dir)) return out;
  for (const f of readdirSync(dir).filter((f) => f.endsWith('.jsonl'))) {
    const m = new Map();
    for (const line of readFileSync(join(dir, f), 'utf8').split('\n')) { if (!line.trim()) continue; try { const r = JSON.parse(line); if (!PINS[r.key] || r.isrc === PINS[r.key].isrc) m.set(r.key, r); } catch { /* a half-written last line after a crash */ } }
    out[f.replace(/\.jsonl$/, '')] = m;
  }
  return out;
}

async function enrich() {
  const worker = opt('worker', 'pc');
  const [pi, pn] = String(opt('part', '0/1')).split('/').map(Number);
  const hours = +opt('hours', 1000);
  const limit = +opt('limit', 1e9);
  const only = opt('sources', '') ? opt('sources').split(',') : null;
  const tidalOnly = worker === 'tidal';
  stayAwake(`throwback DB enrich (${worker} ${pi}/${pn})`);
  const adapters = await loadAdapters(tidalOnly ? ['tidal'] : only);
  const usable = adapters.filter((a) => !a.missing.length && a.enrich).map((a) => a.name);
  console.log(`worker ${worker}, part ${pi}/${pn}, sources: ${usable.join(', ')}`);
  if (tidalOnly && !usable.includes('tidal')) { console.error('tidal worker needs TIDAL_CLIENT_SECRET'); process.exit(1); }

  const cands = loadCandidates(opt('genres', '') ? opt('genres').split(',') : null);
  const enriched = loadEnriched();
  // done = in this worker's own file, or (full workers) in any other full worker's file
  // MusicBrainz was down for this song (no year, no tags): look it up again in a later run, three tries at most
  const again = (r) => r.failed?.includes('musicbrainz') && (r.tries ?? 1) < 3;
  const done = new Set([...(enriched[worker] ?? [])].filter(([, r]) => !again(r)).map(([k]) => k));
  if (!tidalOnly) for (const [w, m] of Object.entries(enriched)) if (w !== 'tidal') for (const [k, r] of m) if (!again(r)) done.add(k);
  if (tidalOnly) for (const [w, m] of Object.entries(enriched)) for (const [k, r] of m) if (r.sources?.includes('tidal')) done.add(k);
  const todo = [...cands.values()].filter((s) => hashPart(s.key, pn) === pi && !done.has(s.key));
  // most agreed-on songs first, so a time-boxed run always finishes the important ones
  const agreeOf = (s) => Math.max(...Object.values(s.genres).map((g) => g.genreAgree ?? 0));
  todo.sort((a, b) => agreeOf(b) - agreeOf(a));
  console.log(`${cands.size} candidate songs, ${[...cands.values()].filter((s) => hashPart(s.key, pn) === pi).length} in this part, ${todo.length} still to do`);

  const file = join(DB, 'enriched', worker + '.jsonl');
  mkdirSync(join(DB, 'enriched'), { recursive: true });
  const stats = newStats(adapters);
  const t0 = Date.now();
  let n = 0, lastCommit = Date.now();
  const stopAt = t0 + hours * 3600000;
  for (const c of todo) {
    if (Date.now() > stopAt || n >= limit) break;
    const s = { key: c.key, artist: c.artist, title: c.title, isrc: c.isrc, ids: { ...c.ids }, pin: c.pin, years: [], tags: {}, metrics: {} };
    // one genre's settings are enough: lookups do not depend on the genre
    await enrichSong(s, adapters, GENRES[Object.keys(c.genres)[0]], stats);
    appendFileSync(file, JSON.stringify({ key: s.key, worker, sources: usable, at: now(), isrc: s.isrc, ids: s.ids, years: s.years, tags: Object.fromEntries(Object.entries(s.tags).filter(([k]) => !k.includes('@'))) /* people type e-mail addresses as tags */, metrics: s.metrics, ...(s.failed && { failed: s.failed, tries: (enriched[worker]?.get(c.key)?.tries ?? 0) + 1 }) }) + '\n');
    n++;
    if (n % 25 === 0) console.log(`${now()} ${n}/${todo.length} done (${((Date.now() - t0) / n / 1000).toFixed(1)} s/song)`);
    if (flag('commit') && Date.now() - lastCommit > 20 * 60000) { gitCommit(`DB enrich ${worker}: ${n} more songs`); lastCommit = Date.now(); }
  }
  const remaining = todo.length - n;
  console.log(`finished: ${n} songs in ${((Date.now() - t0) / 60000).toFixed(0)} min, ${remaining} remaining`);
  for (const [k, st] of Object.entries(stats)) if (st.enrich.tried) console.log(`  ${k}: ${st.enrich.found}/${st.enrich.tried} found, ${st.enrich.errors} errors, ${(st.enrich.ms / st.enrich.tried / 1000).toFixed(1)} s/song${st.enrich.firstErrors[0] ? ' - ' + st.enrich.firstErrors[0].slice(0, 120) : ''}`);
  if (flag('commit')) gitCommit(`DB enrich ${worker}: ${n} songs${remaining ? `, ${remaining} remaining` : ', part done'}`);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `remaining=${remaining}\n`);
}

// ------------------------------------------------------------------ build
const PERCENTILE_METRICS = ['genreAgree', 'deezerRank', 'tidalPopularity', 'lbListens', 'youtubeViews', 'pvEn12m', 'wikiLangs'];
function percentiles(values) { // value -> 0..1 rank among the list
  const sorted = [...values].sort((a, b) => a - b);
  return (v) => { let lo = 0, hi = sorted.length; while (lo < hi) { const m = (lo + hi) >> 1; if (sorted[m] < v) lo = m + 1; else hi = m; } return sorted.length > 1 ? lo / (sorted.length - 1) : 1; };
}

// One spelling per artist for duplicate detection (normKey form: lower case, no punctuation, no leading "the")
const ARTIST_ALIAS = { 'tupac': '2pac', 'tupac shakur': '2pac', '2 pac': '2pac', 'makaveli': '2pac', 'biggie': 'notorious b i g', 'biggie smalls': 'notorious b i g',
  'puff daddy': 'diddy', 'p diddy': 'diddy', 'snoop doggy dogg': 'snoop dogg', 'snoop lion': 'snoop dogg', 'yasiin bey': 'mos def', 'ye': 'kanye west',
  'p nk': 'pink', 'mark ronson': 'mark ronson', 'jay z': 'jay z', 'jayz': 'jay z', 'dr dre': 'dr dre', 'dre': 'dr dre', 'mc hammer': 'hammer' };
const canonArtist = (a) => { const k = normKey(a, 'x').split('|')[0]; return ARTIST_ALIAS[k] ?? k; };
// genre g is allowed for song s: not dropped as another version, year inside the genre's range (1960 floor unless pre1960)
// (review by Gemini 15 Dec: duplicate merge and the parent tag skipped this check)
function genreFits(s, g) {
  if (!GENRES[g] || s.genres[g]?.droppedAsVersion) return false;
  const [y0, y1] = GENRES[g].years ?? [1960, 2026];
  return s.year.status !== 'verified' || (s.year.year >= (GENRES[g].pre1960 ? y0 : Math.max(y0, 1960)) && s.year.year <= y1);
}
// Does the song really belong to genre g? Being in 2+ playlists is not enough: big hits sit in mixed "90s party" lists of
// every genre (Gangsta's Paradise in 3 techno lists, 15 hip-hop lists). A genre is dropped when none of the song's genre
// tags support it AND either (a) the song is clearly more at home in an unrelated genre, or (b) it is YouTube
// playlist spam: known only from YouTube playlists, and those are of unrelated genres (one unknown song stuffed into
// Hungarian, country and R&B lists).
const normTag = (t) => t.toLowerCase().replace(/^artist:/, '').replace(/&/g, ' and ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const EXTRA_TAGS = { 'dance-classics': ['euro house', 'eurohouse'], 'nu-metal': ['nü metal', 'rap metal'], 'hip-hop': ['pop rap', 'gangsta rap'], 'drum-and-bass': ['drum n bass'],
  'punk': ['punk pop', 'emocore'], 'hard-rock': ['hairmetal', 'pop metal'], 'classic-rock': ['album rock', 'soft rock', 'folk rock', 'rock and roll'], 'rnb': ['r b', 'neo soul', 'urban soul'],
  'rnb-classic': ['r b', 'urban soul'], 'rnb-modern': ['r b', 'neo soul', 'trap soul'], 'soul': ['pop soul', 'funk soul'], 'reggaeton': ['regueton', 'trap latino', 'latin urban'], 'hungarian': ['hungary'], 'hu-pop': ['hungarian', 'magyar', 'hungary'], 'hu-rock': ['hungarian', 'magyar', 'hungary'],
  'hu-retro': ['hungarian', 'magyar', 'hungary'], 'hu-folk': ['hungarian', 'magyar', 'hungary'], 'hu-dance': ['hungarian', 'magyar', 'hungary'], 'hu-musical': ['hungarian', 'magyar', 'hungary'], 'hu-metal': ['hungarian', 'magyar', 'hungary'], 'hu-punk': ['hungarian', 'magyar', 'hungary'],
  'film-scores': ['soundtrack', 'score', 'orchestral', 'film soundtrack'], 'game-music': ['soundtrack', 'score'] };
const TAGS_OF = Object.fromEntries(Object.entries(GENRES).map(([g, x]) => [g, new Set([...x.tags, ...(EXTRA_TAGS[g] ?? []), ...childrenOf(g).filter((c) => !GENRES[c].derived && (GENRES[g].later || !GENRES[c].later)).flatMap((c) => [...GENRES[c].tags, ...(EXTRA_TAGS[c] ?? [])])].map(normTag))]));
const ALL_TAGS = new Set(Object.entries(TAGS_OF).filter(([g]) => !GENRES[g].derived).flatMap(([, s]) => [...s]));
const OLD_TAGS = new Set(Object.entries(TAGS_OF).filter(([g]) => !GENRES[g].derived && !GENRES[g].later).flatMap(([, s]) => [...s])); // genres added `later` do not change the verdict on the older ones
// Magyar pop / rock overlap a lot and their songs are thinly tagged: never rivals of each other
const related = (a, b) => a === b || GENRES[a].parent === b || GENRES[b].parent === a || (GENRES[a].parent === 'hungarian' && GENRES[b].parent === 'hungarian');
// share of each source's playlists, with at least 10 playlists assumed (TIDAL had a single nu-metal list: 1 of 1 = 100 %)
const homeScore = (x) => Object.values(x.bySource ?? {}).reduce((n, b) => n + (b.playlists ? b.playlists / Math.max(10, b.nPl) : 0.05), 0);
const familyOf = (g) => { const p = GENRES[g].parent ?? g; return p === 'metal' ? 'rock' : p; }; // punk + nu-metal is no contradiction
function wrongGenres(cand, tags) {
  const own = new Set(Object.keys(tags).map(normTag));
  const knownAll = [...own].some((t) => ALL_TAGS.has(t)), knownOld = [...own].some((t) => OLD_TAGS.has(t));
  const via = Object.keys(cand.genres).filter((g) => GENRES[g] && cand.genres[g].viaArtist); // the artist's genres: a tag of the song or artist must agree when there are genre tags
  const gs = Object.keys(cand.genres).filter((g) => GENRES[g] && !cand.genres[g].viaArtist);
  const score = Object.fromEntries(gs.map((g) => [g, homeScore(cand.genres[g])]));
  const spam = gs.length > 0 && gs.every((g) => Object.keys(cand.genres[g].bySource ?? {}).every((k) => k === 'youtube')) && new Set(gs.map(familyOf)).size >= (knownAll ? 3 : 2);
  const out = via.filter((g) => (GENRES[g].later ? knownAll : knownOld) && ![...own].some((t) => TAGS_OF[g].has(t)));
  for (const g of gs) {
    if ([...own].some((t) => TAGS_OF[g].has(t))) continue;
    const rival = Math.max(0, ...gs.filter((o) => !related(o, g) && (GENRES[g].later || !GENRES[o].later)).map((o) => score[o]));
    if (spam || ((GENRES[g].later ? knownAll : knownOld) && score[g] < 0.5 * rival)) out.push(g);
  }
  return out;
}
// Songs held back by hand: the year is right for the recording but it is a later re-recording / reissue of an older
// song (both year sources come from the same later album, so the automatic check cannot see it). Review only, the list
// never sets a year. [{ artist, title, reason }]
// The film, game or show a soundtrack song is from (from.json: tidalId -> name), shown with the title in the game.
const FROM = new Map(Object.entries(JSON.parse(readFileSync(new URL('./from.json', import.meta.url), 'utf8'))));
const HOLD = new Map(JSON.parse(readFileSync(new URL('./hold.json', import.meta.url), 'utf8')).map((h) => [normKey(h.artist, h.title), h.reason]));
// Second independent year source for songs stuck on "only one source has a year" (never overrides yearVerdict:
// only supplies documented publication years with verbatim quotes and URLs so yearVerdict still requires agreement).
// [{ artist, title, year, source, url, evidence }]
const CONFIRM = new Map();
for (const x of readJson(new URL('./confirm.json', import.meta.url), [])) {
  const k = normKey(x.artist, x.title);
  if (!CONFIRM.has(k)) CONFIRM.set(k, []);
  CONFIRM.get(k).push(x);
}
// Album before single: the year sources date the single, but the recording was on sale 1-3 years earlier on the album.
// [{ artist, title, year, url, evidence }] counts only when the quoted page names that year AND Deezer or TIDAL has an album of it.
const EARLIER = new Map(readJson(new URL('./earlier.json', import.meta.url), []).map((x) => [normKey(x.artist, x.title), x]));
function albumBeforeSingle(s) {
  const x = EARLIER.get(normKey(s.artist, s.title));
  if (!x || s.year.status !== 'verified' || x.year >= s.year.year || s.year.year - x.year > 3) return;
  if (!x.evidence.includes(String(x.year)) || !s.years.some((y) => y.kind === 'album' && y.year === x.year)) return;
  s.year = { status: 'verified', year: x.year, by: s.year.by, note: 'album before single' };
  s.sources.add(x.url);
}
// yearVerdict trusts MusicBrainz when it is one year before Wikipedia / Wikidata (album before single). But MusicBrainz is often
// simply one year early (The Real Slim Shady 1999, Take Me Out 2003). When the ISRC was given out in the later year too and nothing
// else knows the earlier one (Discogs, an album in a shop, Gemini), the later year is right.
function oneYearEarly(s, masters) {
  if (s.year.status !== 'verified' || s.year.note !== 'album before single' || s.year.year !== s.year.by['first-release']) return;
  const y = s.year.year, m = /^[A-Z]{2}[A-Z0-9]{3}(\d\d)\d{5}$/.exec(s.isrc ?? ''), coded = m && (+m[1] > 26 ? 1900 : 2000) + +m[1];
  if (coded !== y + 1 || HINTS[s.key] === y || (masters ?? []).some((d) => d.year && d.year <= y) || s.years.some((a) => a.kind === 'album' && a.year === y)) return;
  s.year = { status: 'verified', year: y + 1, by: s.year.by, note: 'single year, ISRC agrees' };
}
// Artists that playlists put into a genre they do not belong to (Thrift Shop in swing). { genre: { move, artists } }: the genre is taken
// off their songs; a song that would have no fitting genre left goes to `move` instead.
const NOT_GENRE = Object.entries(readJson(new URL('./not-genre.json', import.meta.url), {})).map(([g, x]) => [g, x.move, new Set(x.artists.map(canonArtist))]);
function dropNoise(s) {
  for (const [g, move, artists] of NOT_GENRE) {
    if (!s.genres[g] || !artists.has(canonArtist(s.artist))) continue;
    const was = s.genres[g]; delete s.genres[g];
    if (!Object.keys(s.genres).some((x) => genreFits(s, x))) s.genres[move] = was;
  }
}
// The year sources date a compilation, a reissue or the album, but the recording was out earlier.
// [{ artist, title, year, url, evidence }] counts only when the quoted page names that year AND a second source fits it: the
// earliest Discogs release, a shop or year source, or the year in the ISRC. A song without that second source is held.
const FIRST = new Map(readJson(new URL('./first-release.json', import.meta.url), []).map((x) => [normKey(x.artist, x.title), x]));
function firstRelease(s, masters) {
  const x = FIRST.get(normKey(s.artist, s.title));
  if (!x || s.year.status !== 'verified' || s.year.year === x.year) return;
  const known = (masters ?? []).map((m) => m.year).filter(Boolean), m = /^[A-Z]{2}[A-Z0-9]{3}(\d\d)\d{5}$/.exec(s.isrc ?? '');
  const coded = m && (+m[1] > 26 ? 1900 : 2000) + +m[1];
  const fits = Math.min(...known) === x.year || s.years.some((y) => y.year === x.year) || (coded && Math.abs(coded - x.year) <= 1);
  if (!x.evidence.includes(String(x.year)) || !fits) { s.year = { ...s.year, status: 'unclear', reason: 'held: first release year unclear' }; return; }
  s.year = { status: 'verified', year: x.year, by: s.year.by, note: 'documented first release' };
  s.sources.add(x.url);
}
// Too obscure even for "Hard" (owner, 2026-12-15): every popularity signal is low. One decent signal keeps the song
// (Deezer ranks a compilation copy low, ListenBrainz hardly knows Hungarian music). Hungarian songs: lower bar.
function tooObscure(s) {
  const m = s.metrics, dz = m.deezerRank, td = m.tidalPopularity, lb = m.lbListens ?? 0, wiki = m.wikiLangs ?? 0;
  if (dz == null || td == null || wiki > 1) return false; // not measured is not the same as unknown
  return s.genres.hungarian || s.genres['hu-pop'] || s.genres['hu-rock'] || Object.keys(s.genres).some((g) => GENRES[g]?.later && GENRES[g].parent === 'hungarian') ? dz < 40000 && td < 0.45 : dz < 250000 && td < 0.4 && lb < 5000;
}
// Discogs as the second year source, only for a song where exactly one source has a year: the EARLIEST Discogs release
// of the song must be that same year. It can confirm a year, never set or change one (later Discogs years are reissues).
// Genres with many versions per song (Christmas): artists re-record their own standards, so an album 2-15 years younger may
// hold a newer recording (Sinatra's Jingle Bells: 1946 single, the 1957 album plays). Those stay in review.
function discogsConfirms(s, masters, genreIds) {
  if (s.year.status === 'verified' || s.year.reason !== 'only one source has a year') return;
  const year = Object.values(s.year.by)[0], known = (masters ?? []).map((m) => m.year).filter(Boolean);
  if (!known.length || Math.min(...known) !== year) return;
  const albums = s.years.filter((y) => y.kind === 'album').map((y) => y.year), gap = Math.min(...albums) - year;
  if (albums.some((y) => y < year && y >= year - 3)) return; // on an album before the single: both sources date the single
  if (gap >= 2 && gap <= 15 && genreIds.some((g) => GENRES[g]?.onePerSong)) return;
  s.year = { status: 'verified', year, by: s.year.by, note: 'one source + first Discogs release' };
  s.sources.add('discogs');
}
// Hungarian songs (owner, 2026-12-16): the sources are thin, one date is enough. One year source, unless an album is older;
// without any, the shops' release date when Deezer and TIDAL agree, from 2010 on (older dates there are often reissues).
// hungarian-years.json: the true first year of songs whose only source gave a reissue; the quote must contain the year.
const HU_YEARS = new Map(readJson(new URL('./hungarian-years.json', import.meta.url), []).filter((x) => x.evidence.includes(String(x.year))).map((x) => [normKey(x.artist, x.title), x]));
function hungarianSingle(s, genreIds) {
  if (s.year.status === 'verified' || !genreIds.some((g) => g === 'hungarian' || GENRES[g]?.parent === 'hungarian')) return;
  const doc = HU_YEARS.get(normKey(s.artist, s.title));
  if (doc) { s.year = { status: 'verified', year: doc.year, by: s.year.by, note: 'documented year (Hungarian)' }; s.sources.add(doc.url); return; }
  const albums = s.years.filter((y) => y.kind === 'album').map((y) => y.year), first = Math.min(...albums);
  if (s.year.reason === 'only one source has a year') {
    const year = Object.values(s.year.by)[0];
    if (first >= year) s.year = { status: 'verified', year, by: s.year.by, note: 'single source (Hungarian)' };
  } else if (s.year.reason === 'no year from any source' && albums.length >= 2 && first >= 2010 && first === Math.max(...albums)) {
    s.year = { status: 'verified', year: first, by: { album: first }, note: 'shop release date (Hungarian)' };
  }
}
// Derived subgenres (GENRES[..].derived): a playable song of the parent genre gets the subgenre when two independent
// signs agree. One stray user tag is not enough (it put Eminem in West Coast and AC/DC in blues). Signs:
//   1 a genre tag of the song itself   2 the same tag from both MusicBrainz and Wikidata   3 the style of its Discogs single (data/db/discogs.json)
//   4 the artist: tagged so as an artist, or (only where the artist defines the style, `byArtist`: a region, a band's kind of
//     metal) at least half of their OTHER songs here (2 or more) carry a sign 1-3. Song styles like dance-pop do not get
//     this: it pulled in every ballad of a dance-pop singer.
// `not`: a song that is already in one of these genres is not this one. `notArtists`: from another region.
function deriveGenres(playable, discogs) {
  const own = new Map(playable.map((s) => [s, { song: new Set(Object.keys(s.tags).filter((t) => !/^artist:/i.test(t)).map(normTag)), both: s.tagsBoth,
    artist: new Set(Object.keys(s.tags).filter((t) => /^artist:/i.test(t)).map(normTag)), dc: new Set((discogs[s.key] ?? []).filter((m) => m.kind !== 'album').flatMap((m) => m.styles ?? []).map(normTag)) }]));
  const added = {};
  for (const [gid, g] of Object.entries(GENRES)) {
    if (!g.derived) continue;
    const tags = new Set(g.tags.map(normTag)), styles = new Set((g.styles ?? []).map(normTag));
    const no = new Set((g.notArtists ?? []).map(canonArtist));
    const inParent = playable.filter((s) => s.okGenres.includes(g.parent) && !g.not?.some((x) => s.okGenres.includes(x)) && !no.has(canonArtist(s.artist)));
    const hits = new Map(inParent.map((s) => { const o = own.get(s), any = (set, want) => [...set].some((t) => want.has(t)); return [s, [any(o.song, tags), any(o.both, tags), any(o.dc, styles)].filter(Boolean).length]; }));
    const byArtist = {};
    for (const [s, n] of hits) { const a = (byArtist[canonArtist(s.artist)] ??= [0, 0]); a[0]++; if (n) a[1]++; }
    for (const [s, n] of hits) {
      const [all, yes] = byArtist[canonArtist(s.artist)];
      const others = yes - (n ? 1 : 0); // without this song, or its own sign would count twice
      const artist = (g.byArtist && all >= 3 && others / (all - 1) >= 0.5) || [...own.get(s).artist].some((t) => tags.has(t));
      if (n + (artist ? 1 : 0) < 2 || s.okGenres.includes(gid) || !genreFits({ ...s, genres: {} , year: s.year }, gid)) continue;
      s.okGenres.push(gid); s.genres[gid] = { genreAgree: null, playlists: 0, derived: true };
      added[gid] = (added[gid] ?? 0) + 1;
    }
  }
  return added;
}
// A smaller subgenre stays out of the menu until a collect run finds it more songs; its songs stay in the parent genre.
const MIN_SUBGENRE = 60;
function hideSmall(playable) {
  const hidden = {};
  for (const [gid, g] of Object.entries(GENRES)) {
    const inG = g.parent ? playable.filter((s) => s.okGenres.includes(gid)) : [];
    if (!inG.length || inG.length >= MIN_SUBGENRE) continue;
    for (const s of inG) { delete s.genres[gid]; s.okGenres = s.okGenres.filter((x) => x !== gid); }
    hidden[gid] = inG.length;
  }
  return hidden;
}
// Years Gemini remembers (data/db/gemini-years.json, scripts/db/gemini.mjs). They never set a year. They only keep a song out when
// it is new (all its genres were added `later`) and the sources' year is 3 or more years off: then the sources probably date
// a reissue or a later re-recording. A documented first release (first-release.json) settles it.
const HINTS = readJson(join(DB, 'gemini-years.json'), {});
function hintDisagrees(s) {
  const h = HINTS[s.key];
  if (!h || s.year.status !== 'verified' || s.year.note === 'documented first release' || !Object.keys(s.genres).length || !Object.keys(s.genres).every((g) => GENRES[g].later)) return;
  if (Math.abs(h - s.year.year) >= 3) s.year = { ...s.year, status: 'unclear', reason: 'year in doubt (Gemini remembers another)' };
}
const maxAgree = (s) => Math.max(0, ...Object.values(s.genres).map((g) => g.genreAgree ?? 0));

function build() {
  const cands = loadCandidates();
  const enriched = loadEnriched();
  const discogs = readJson(join(DB, 'discogs.json'), { songs: {} }).songs;
  const songs = [];
  const review = [];
  for (const c of cands.values()) {
    const recs = Object.values(enriched).map((m) => m.get(c.key)).filter(Boolean);
    if (!recs.some((r) => r.worker !== 'tidal')) continue; // not looked up yet
    // Title, code and shop ids come from the recording that was looked up: a later collect can list another version
    // of the same song first (Dracula / Dracula with JENNIE), and then the card would name one and play the other
    const looked = recs.find((r) => r.worker !== 'tidal' && r.isrc)?.isrc;
    const rec = [c, ...Object.values(c.genres)].find((x) => x.isrc && x.isrc === looked) ?? c;
    const s = { key: c.key, artist: rec.artist ?? c.artist, title: rec.title ?? c.title, isrc: rec.isrc, ids: { ...(rec.ids ?? c.ids) }, years: [], tags: {}, metrics: {}, sources: new Set(), tagsBoth: new Set() };
    for (const g of Object.values(c.genres)) for (const [m, v] of Object.entries(g.metrics ?? {})) if (v != null && v !== -Infinity) s.metrics[m] = Math.max(s.metrics[m] ?? -Infinity, v);
    for (const r of recs) {
      for (const [k, v] of Object.entries(r.ids ?? {})) if (v != null && s.ids[k] == null) s.ids[k] = v;
      if (!s.isrc && r.isrc) s.isrc = r.isrc;
      for (const y of r.years ?? []) if (!s.years.some((x) => x.kind === y.kind && x.source === y.source && x.year === y.year)) s.years.push(y);
      for (const [t, n] of Object.entries(r.tags ?? {})) s.tags[t] = (s.tags[t] ?? 0) + n;
      // MusicBrainz tags are lower case and unique: a count of 2 within one lookup means Wikidata named it too
      const low = {}; for (const [t, n] of Object.entries(r.tags ?? {})) { const k = t.toLowerCase(); low[k] = (low[k] ?? 0) + n; if (low[k] >= 2) s.tagsBoth.add(normTag(k)); }
      for (const [m, v] of Object.entries(r.metrics ?? {})) if (v != null) s.metrics[m] = m === 'deezerRank' ? Math.max(s.metrics[m] ?? 0, v) : v;
      for (const x of r.sources ?? []) s.sources.add(x);
    }
    for (const h of CONFIRM.get(normKey(s.artist, s.title)) ?? []) {
      const src = 'confirm:' + h.source;
      if (!s.years.some((x) => x.kind === 'publication' && x.source === src && x.year === h.year)) {
        s.years.push({ kind: 'publication', source: src, year: h.year });
      }
      s.sources.add(src);
    }
    s.year = yearVerdict(s);
    oneYearEarly(s, discogs[s.key]);
    discogsConfirms(s, discogs[s.key], Object.keys(c.genres));
    albumBeforeSingle(s);
    s.genres = Object.fromEntries(Object.entries(c.genres).map(([g, x]) => [g, { genreAgree: x.genreAgree, playlists: x.playlistCount, ...(x.viaArtist && { viaArtist: true }) }]));
    s.wrongGenres = wrongGenres(c, s.tags);
    for (const g of s.wrongGenres) delete s.genres[g];
    dropNoise(s);
    hungarianSingle(s, Object.keys(s.genres));
    firstRelease(s, discogs[s.key]);
    hintDisagrees(s);
    songs.push(s);
  }

  // One version per song (Christmas) by MusicBrainz work, within each such genre
  for (const [gid, g] of Object.entries(GENRES)) {
    if (!g.onePerSong) continue;
    const inG = songs.filter((s) => s.genres[gid]);
    const keep = new Set(onePerSongByWork(inG.map((s) => ({ ...s, metrics: { ...s.metrics, genreAgree: s.genres[gid].genreAgree }, genreAgree: s.genres[gid].genreAgree }))).map((s) => s.key));
    for (const s of inG) if (!keep.has(s.key)) { s.genres[gid].droppedAsVersion = true; }
  }

  // Playable = verified year, on TIDAL, inside the genre's year range (1960 floor except where the genre says so)
  const playable = [];
  for (const s of songs) {
    const reasons = [];
    if (s.year.status !== 'verified') reasons.push(s.year.reason);
    const held = HOLD.get(normKey(s.artist, s.title));
    if (held) reasons.push('held: ' + held);
    if (!s.ids.tidal) reasons.push(s.sources.has('tidal') ? 'not on TIDAL' : 'TIDAL not checked yet');
    const okGenres = Object.keys(s.genres).filter((g) => genreFits(s, g));

    if (!Object.keys(s.genres).length) reasons.push('genre unclear');
    else if (!okGenres.length) reasons.push(Object.values(s.genres).every((g) => g.droppedAsVersion) ? 'another version of this song is used' : 'outside the genre years');
    s.deep = tooObscure(s); // only fans know it: Fan difficulty, never Hard
    if (reasons.length) { review.push({ artist: s.artist, title: s.title, genres: [...Object.keys(s.genres), ...(Object.keys(s.genres).length ? [] : s.wrongGenres)], reasons, years: s.year.by, isrc: s.isrc, tidal: s.ids.tidal ?? null }); continue; }
    s.okGenres = okGenres;
    playable.push(s);
  }

  // Same recording twice (same ISRC, or the same title under another spelling of the artist: 2Pac / Tupac) ->
  // one card with every genre of both.
  // Grouped first, merged after: A and B can be linked only through C (A shares C's ISRC, B shares C's name).
  const root = new Map(playable.map((s) => [s, s]));
  const find = (s) => { while (root.get(s) !== s) s = root.get(s); return s; };
  const firstWith = new Map();
  for (const s of playable) {
    for (const k of [s.isrc && 'isrc:' + s.isrc, 'name:' + canonArtist(s.artist) + '|' + normKey('x', s.title).split('|')[1]].filter(Boolean)) {
      if (firstWith.has(k)) root.set(find(s), find(firstWith.get(k))); else firstWith.set(k, s);
    }
  }
  const keptOf = new Map(); // group -> the card that stays: most year sources, then most playlists
  for (const s of [...playable].sort((a, b) => b.year.by.length - a.year.by.length || maxAgree(b) - maxAgree(a))) {
    const keep = keptOf.get(find(s));
    if (!keep) { keptOf.set(find(s), s); continue; }
    for (const g of s.okGenres) {
      if (!keep.okGenres.includes(g)) { if (keep.genres[g]?.droppedAsVersion || !genreFits({ ...keep, genres: { [g]: s.genres[g] } }, g)) continue; keep.okGenres.push(g); keep.genres[g] = s.genres[g]; }
      else keep.genres[g].genreAgree = Math.max(keep.genres[g].genreAgree ?? 0, s.genres[g].genreAgree ?? 0);
    }
    s.duplicateOf = keep;
    review.push({ artist: s.artist, title: s.title, genres: s.okGenres, reasons: [`duplicate of ${keep.artist} – ${keep.title}`], years: s.year.by, isrc: s.isrc, tidal: s.ids.tidal ?? null });
  }
  for (let i = playable.length - 1; i >= 0; i--) if (playable[i].duplicateOf) playable.splice(i, 1);

  // Subgenre songs also belong to the parent genre (picking "Electronic" in the game = all electronic subgenres)
  for (const s of playable) {
    for (const g of [...s.okGenres]) {
      const p = GENRES[g]?.parent;
      if (!p) continue;
      if (!s.okGenres.includes(p)) { if (s.genres[p]?.droppedAsVersion || !genreFits({ ...s, genres: { [p]: {} } }, p)) continue; s.okGenres.push(p); s.genres[p] = { genreAgree: 0, playlists: 0, viaSubgenre: true }; }
      if (s.genres[p].viaSubgenre) s.genres[p].genreAgree = Math.max(s.genres[p].genreAgree, s.genres[g].genreAgree ?? 0);
    }
  }

  const derived = deriveGenres(playable, discogs);
  console.log('derived subgenres:', JSON.stringify(derived));
  console.log('too small for the menu:', JSON.stringify(hideSmall(playable)));
  // a song whose only genre was hidden (and too old for the parent genre) has no genre left: no card without a genre
  for (let i = playable.length - 1; i >= 0; i--) if (!playable[i].okGenres.length) { const s = playable[i]; review.push({ artist: s.artist, title: s.title, genres: Object.keys(s.genres), reasons: ['genre too small for the menu'], years: s.year.by, isrc: s.isrc, tidal: s.ids.tidal ?? null }); playable.splice(i, 1); }

  // Popularity within each genre: mean percentile of the signals the song has (needs 2+), then band per genre and
  // decade: easy = top 30 %, normal = top 70 %, hard = all. Songs found through their artist (no playlist) do not move these
  // borders: they join a level when they score as high as its songs, else they are `fan`. Too obscure = always fan.
  const out = [];
  const perGenre = {};
  for (const gid of new Set(playable.flatMap((s) => s.okGenres))) {
    const inG = playable.filter((s) => s.okGenres.includes(gid));
    const val = (s, m) => (m === 'genreAgree' ? s.genres[gid].genreAgree : s.metrics[m]);
    const pct = Object.fromEntries(PERCENTILE_METRICS.map((m) => [m, percentiles(inG.map((s) => val(s, m)).filter((v) => v != null && v > -Infinity))]));
    for (const s of inG) {
      const ps = PERCENTILE_METRICS.map((m) => val(s, m)).map((v, i) => (v != null && v > -Infinity ? pct[PERCENTILE_METRICS[i]](v) : null)).filter((v) => v != null);
      s.genres[gid].score = ps.length >= 2 ? +(ps.reduce((a, b) => a + b, 0) / ps.length).toFixed(3) : 0;
    }
    for (const d of decadesOf({ years: [1900, 2030] })) {
      const inD = inG.filter((s) => Math.floor(s.year.year / 10) * 10 === d).sort((a, b) => b.genres[gid].score - a.genres[gid].score);
      const core = inD.filter((s) => !s.deep && !s.genres[gid].viaArtist);
      core.forEach((s, i) => { const q = i / core.length; /* 0 = the decade's top song (always easy) */ s.genres[gid].band = q <= 0.3 ? 'easy' : q <= 0.7 ? 'normal' : 'hard'; });
      const low = (b) => Math.min(...core.filter((s) => s.genres[gid].band === b).map((s) => s.genres[gid].score));
      const cut = { easy: low('easy'), normal: low('normal'), hard: core.length ? core[Math.floor(core.length * 0.85)].genres[gid].score : Infinity };
      for (const s of inD) if (!core.includes(s)) { const x = s.genres[gid].score; s.genres[gid].band = s.deep ? 'fan' : x >= cut.easy ? 'easy' : x >= cut.normal ? 'normal' : x >= cut.hard ? 'hard' : 'fan'; }
    }
    perGenre[gid] = inG.length;
  }
  for (const s of playable) {
    const dur = s.metrics.tidalDur ?? null;
    out.push({
      id: s.isrc || s.key, artist: s.artist, title: s.title, year: s.year.year, yearNote: s.year.note ?? null,
      isrc: s.isrc, tidalId: s.ids.tidal, durationSec: dur, clipStartSec: dur ? Math.round(Math.min(45, dur * 0.3)) : 30,
      genres: Object.fromEntries(s.okGenres.map((g) => [g, { score: s.genres[g].score, band: s.genres[g].band }])),
      yearSources: s.year.by, ...(FROM.has(String(s.ids.tidal)) && { from: FROM.get(String(s.ids.tidal)) }),
    });
  }
  out.sort((a, b) => a.year - b.year || a.artist.localeCompare(b.artist));
  writeJson(join(DB, 'songs.json'), { version: 2, generatedAt: now(), genres: Object.fromEntries(Object.keys(perGenre).map((g) => [g, {
    label: GENRES[g]?.label ?? g, years: GENRES[g]?.years, songs: perGenre[g],
    // shown in the game: the year span the playable songs actually cover
    span: [Math.min(...out.filter((s) => s.genres[g]).map((s) => s.year)), Math.max(...out.filter((s) => s.genres[g]).map((s) => s.year))],
    parent: GENRES[g]?.parent ?? null, children: childrenOf(g).filter((c) => perGenre[c]),
  }])), songs: out });
  // what the game downloads: same songs, only the fields it uses, no whitespace
  const gameMeta = readJson(join(DB, 'songs.json'), {}).genres;
  writeFileSync(join(DB, 'game.json'), JSON.stringify({ version: 2, generatedAt: now(), genres: gameMeta,
    songs: out.map((s) => ({ artist: s.artist, title: s.title, ...(s.from && { from: s.from }), year: s.year, tidalId: s.tidalId, genres: Object.fromEntries(Object.entries(s.genres).map(([g, x]) => [g, { band: x.band, score: x.score }])) })) }));
  writeJson(join(DB, 'review.json'), { generatedAt: now(), songs: review });

  // report
  const reasons = {};
  for (const r of review) for (const x of r.reasons) { const k = x.replace(/^duplicate of .*/, 'duplicate').replace(/^held: .*/, 'held by hand'); reasons[k] = (reasons[k] ?? 0) + 1; }
  let md = `# Song database\n\nBuilt ${now()} from ${cands.size} candidate songs (${songs.length} looked up so far).\n\n- Playable: **${out.length}**\n- Review (never in the game): ${review.length}: ${Object.entries(reasons).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${v} × ${k}`).join(', ')}\n\n## Per genre and decade (playable songs)\n\n| Genre | Total | ${decadesOf({ years: [1940, 2026] }).map((d) => d + 's').join(' | ')} |\n|---|---|${decadesOf({ years: [1940, 2026] }).map(() => '---').join('|')}|\n`;
  for (const g of Object.keys(perGenre)) md += `| ${GENRES[g]?.label ?? g} | ${perGenre[g]} | ${decadesOf({ years: [1940, 2026] }).map((d) => out.filter((s) => s.genres[g] && Math.floor(s.year / 10) * 10 === d).length || '').join(' | ')} |\n`;
  // overlap = two genres that are not parent and subgenre of each other
  const multi = out.filter((s) => { const gs = Object.keys(s.genres); return gs.some((a) => gs.some((b) => a < b && GENRES[a]?.parent !== b && GENRES[b]?.parent !== a)); });
  md += `\nSongs in more than one genre: ${multi.length}${multi.length ? ' (e.g. ' + multi.slice(0, 6).map((s) => `${s.artist} – ${s.title}: ${Object.keys(s.genres).join(' + ')}`).join('; ') + ')' : ''}\n`;
  for (const g of Object.keys(perGenre)) {
    md += `\n### ${GENRES[g]?.label ?? g}: top 15 by popularity in the genre\n\n${out.filter((s) => s.genres[g]).sort((a, b) => b.genres[g].score - a.genres[g].score).slice(0, 15).map((s, i) => `${i + 1}. ${s.artist} – ${s.title} (${s.year}, ${s.genres[g].band})`).join('\n')}\n`;
  }
  writeFileSync(join(DB, 'report.md'), md);
  console.log(md.slice(0, 2500));
  if (flag('commit')) gitCommit(`DB build: ${out.length} playable songs, ${review.length} to review`);
}

// ------------------------------------------------------------------ status (for the waiting script and the owner)
function status() {
  const cands = loadCandidates();
  const enriched = loadEnriched();
  const full = new Set(); for (const [w, m] of Object.entries(enriched)) if (w !== 'tidal') for (const k of m.keys()) full.add(k);
  const genres = {};
  for (const c of cands.values()) for (const g of Object.keys(c.genres)) { genres[g] ??= [0, 0]; genres[g][0]++; if (full.has(c.key)) genres[g][1]++; }
  console.log(`${[...cands.keys()].filter((k) => full.has(k)).length}/${cands.size} songs looked up; ` + Object.entries(enriched).map(([w, m]) => `${w}: ${m.size}`).join(', '));
  for (const [g, [a, b]] of Object.entries(genres)) console.log(`  ${g}: ${b}/${a}`);
}

if (cmd === 'collect') await collect();
else if (cmd === 'enrich') await enrich();
else if (cmd === 'build') build();
else if (cmd === 'status') status();
else { console.log('usage: run.mjs collect <genres|full> | enrich --worker pc|gh|tidal --part i/n | build | status'); process.exitCode = 1; }
