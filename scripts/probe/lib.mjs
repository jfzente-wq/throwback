// Shared pipeline steps for the probe (scripts/probe/probe.mjs) and the full database run (scripts/db/run.mjs):
// load adapters -> collect -> merge -> one version per song -> pick (decade balance) -> enrich -> year verdict.
import { readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { decadesOf } from './genres.mjs';
import { makeCtx, normKey, cleanTitle } from './common.mjs';

const here = dirname(fileURLToPath(import.meta.url));
// enrich order matters: later sources use ids found by earlier ones (ISRC -> MBID -> Wikidata ...)
export const ORDER = ['tidal', 'deezer', 'musicbrainz', 'listenbrainz', 'wiki', 'apple', 'youtube'];
// MusicBrainz tag search added only obscure songs in the nu-metal test (3 of the top 120): used for years only.
const NO_COLLECT = new Set(['musicbrainz']);

export async function loadAdapters(only = null) {
  const adapters = [];
  for (const f of readdirSync(join(here, 'sources')).filter((f) => f.endsWith('.mjs'))) {
    const m = await import(pathToFileURL(join(here, 'sources', f)).href);
    if (only && !only.includes(m.name)) continue;
    adapters.push({ ...m, missing: (m.needs ?? []).filter((k) => !process.env[k]) });
  }
  return adapters.sort((a, b) => ORDER.indexOf(a.name) - ORDER.indexOf(b.name));
}

export const newStats = (adapters) => Object.fromEntries(adapters.map((a) => [a.name, { missing: a.missing, collect: null, enrich: { tried: 0, found: 0, errors: 0, firstErrors: [], ms: 0 } }]));
const secs = (t) => ((Date.now() - t) / 1000).toFixed(0) + ' s';

export async function collectAll(genreId, genre, adapters, stats) {
  const raw = {};
  for (const a of adapters) {
    if (a.missing.length || !a.collect || NO_COLLECT.has(a.name)) continue;
    const t = Date.now();
    try {
      const r = await a.collect(genreId, makeCtx(genre, a.name));
      raw[a.name] = r;
      stats[a.name].collect = { playlists: r.playlists?.length ?? 0, tracks: r.tracks?.length ?? 0, time: secs(t) };
    } catch (e) {
      stats[a.name].collect = { error: e.message, time: secs(t) };
      console.log(`[${a.name}] collect failed:`, e.message);
    }
  }
  return raw;
}

/** Merge every source's tracks into songs (ISRC first, then artist|title), with genre agreement and decade hints. */
export function mergeTracks(raw) {
  const songs = new Map();
  const isrcKey = new Map();
  for (const [src, r] of Object.entries(raw)) {
    const nPl = Math.max(1, r.playlists?.length ?? 0);
    const plDecade = new Map((r.playlists ?? []).filter((p) => p.decade).map((p) => [String(p.id), p.decade]));
    for (const t of r.tracks ?? []) {
      const k = (t.isrc && isrcKey.get(t.isrc)) || normKey(t.artist, t.title);
      if (!k || k.startsWith('|') || k.endsWith('|')) continue;
      if (!songs.has(k)) songs.set(k, { key: k, artist: t.artist, title: cleanTitle(t.title), rawTitle: t.title, isrcs: {}, bySource: {}, ids: {}, years: [], tags: {}, metrics: {} });
      const s = songs.get(k);
      if (t.isrc) { s.isrcs[t.isrc] = (s.isrcs[t.isrc] ?? 0) + 1; isrcKey.set(t.isrc, k); }
      const b = (s.bySource[src] ??= { playlists: new Set(), hits: 0, bestPos: null, nPl });
      b.hits++;
      if (t.playlistId) b.playlists.add(t.playlistId);
      if (t.position) b.bestPos = Math.min(b.bestPos ?? 1e9, t.position);
      for (const [m, v] of Object.entries(t.metrics ?? {})) if (v != null) s.metrics[m] = Math.max(s.metrics[m] ?? -Infinity, v);
      // decade hint: from a decade playlist ("80s pop hits") or a year the source already knows (Wikidata collect)
      const d = t.year ? Math.floor(t.year / 10) * 10 : plDecade.get(String(t.playlistId));
      if (d) (s.decadeHints ??= {})[d] = (s.decadeHints[d] ?? 0) + (t.year ? 3 : 1);
    }
  }
  for (const s of songs.values()) {
    s.sourceCount = Object.keys(s.bySource).length;
    // playlist sources: share of that source's playlists containing the song; tag sources (no playlists): small fixed vote
    s.genreAgree = +Object.values(s.bySource).reduce((n, b) => n + (b.playlists.size ? b.playlists.size / b.nPl : 0.05), 0).toFixed(3);
    s.playlistCount = Object.values(s.bySource).reduce((n, b) => n + b.playlists.size, 0);
    s.isrc = Object.entries(s.isrcs).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  }
  const ranked = [...songs.values()].sort((a, b) => b.genreAgree - a.genreAgree || b.sourceCount - a.sourceCount);
  return { songs, ranked };
}

// Collect-time popularity, to pick the most popular version of a song (onePerSong) before anything is enriched.
export const collectPop = (s) => s.genreAgree * 2 + (s.metrics.deezerRank ?? 0) / 1e6 + (s.metrics.tidalPopularity ?? 0);
export const fullPop = (s) => collectPop(s) + Math.log10(1 + (s.metrics.lbListens ?? 0)) / 7;
const titleOnly = (s) => normKey('x', s.title).split('|')[1];
export const topDecade = (s) => +Object.entries(s.decadeHints ?? {}).sort((a, b) => b[1] - a[1])[0]?.[0] || null;

/** onePerSong pass 1 (before enrich): same cleaned title = same song; keep the most popular version. */
export function onePerSongByTitle(ranked, merged = []) {
  const best = new Map();
  for (const s of ranked) {
    const k = titleOnly(s);
    const cur = best.get(k);
    if (!cur) { best.set(k, s); continue; }
    const [keep, drop] = collectPop(s) > collectPop(cur) ? [s, cur] : [cur, s];
    best.set(k, keep);
    (keep.versions ??= []).push(drop.artist, ...(drop.versions ?? []));
    merged.push({ kept: keep, dropped: drop, via: 'title' });
  }
  return ranked.filter((s) => best.get(titleOnly(s)) === s);
}

/** onePerSong pass 2 (after enrich): songs MusicBrainz says perform the same work -> keep the most popular. */
export function onePerSongByWork(list, merged = []) {
  const byWork = new Map();
  for (const s of list) {
    const w = s.ids?.mbWork; if (!w) continue;
    const cur = byWork.get(w);
    if (!cur) { byWork.set(w, s); continue; }
    const [keep, drop] = fullPop(s) > fullPop(cur) ? [s, cur] : [cur, s];
    byWork.set(w, keep);
    (keep.versions ??= []).push(drop.artist);
    merged.push({ kept: keep, dropped: drop, via: 'MusicBrainz work' });
    drop.droppedAsVersionOf = keep.key;
  }
  return list.filter((s) => !s.droppedAsVersionOf);
}

/** Which songs to enrich: decade genres get an equal share per decade (shareOfN of n), the rest by agreement. */
export function pickSongs(ranked, genre, n, { shareOfN = 0.8, minPlaylists = 0 } = {}) {
  const pool = minPlaylists ? ranked.filter((s) => s.playlistCount >= minPlaylists || s.metrics.wikiLangs >= 10) : ranked;
  if (!genre.decades) return pool.slice(0, n);
  const decs = decadesOf(genre);
  const per = Math.floor((n * shareOfN) / decs.length);
  const chosen = new Set();
  for (const d of decs) pool.filter((s) => topDecade(s) === d).slice(0, per).forEach((s) => chosen.add(s));
  for (const s of pool) { if (chosen.size >= n) break; chosen.add(s); }
  return pool.filter((s) => chosen.has(s));
}

/** Ask every enrich adapter about one song; merges ids/years/tags/metrics into s. */
export async function enrichSong(s, adapters, genre, stats) {
  for (const a of adapters) {
    if (a.missing.length || !a.enrich) continue;
    const st = stats[a.name].enrich;
    st.tried++;
    const te = Date.now();
    try {
      const e = await a.enrich({ artist: s.artist, title: s.title, isrc: s.isrc, ids: { ...s.ids } }, makeCtx(genre, a.name));
      if (!e) continue;
      st.found++;
      for (const [k, v] of Object.entries(e.ids ?? {})) if (v != null && s.ids[k] == null) s.ids[k] = v;
      if (!s.isrc && e.ids?.isrc) s.isrc = e.ids.isrc;
      for (const y of e.years ?? []) s.years.push({ ...y, source: a.name });
      for (const tg of e.tags ?? []) s.tags[tg] = (s.tags[tg] ?? 0) + 1;
      // deezerRank: best copy wins (playlists may hold a compilation copy, the enrich search may too)
      for (const [m, v] of Object.entries(e.metrics ?? {})) if (v != null) s.metrics[m] = m === 'deezerRank' ? Math.max(s.metrics[m] ?? 0, v) : v;
    } catch (err) {
      st.errors++;
      (s.failed ??= []).push(a.name);
      if (st.firstErrors.length < 3) st.firstErrors.push(`${s.artist} - ${s.title}: ${err.message}`);
    } finally { st.ms += Date.now() - te; }
  }
  s.year = yearVerdict(s);
  return s;
}

// Release year rule (owner, 2026-12-14): the FIRST PUBLIC RELEASE of the exact recording that plays.
// MusicBrainz gives the recording's first release; Wikidata/Wikipedia usually give the single date.
//  - all agree                                  -> verified
//  - MusicBrainz exactly 1 year earlier         -> verified with MB year (album came out before the single)
//  - MB + one other agree, third 1 year later   -> verified with MB year
//  - MB alone + an album date (Deezer/TIDAL) in exactly that year -> verified (covers, album tracks)
//  - MusicBrainz 2+ years earlier               -> review (e.g. Seether "Broken": 2002 original, 2004 duet re-recording)
//  - MusicBrainz later than the others          -> review (the played recording may be a later re-recording)
//  - anything else                              -> review
// A remaster/remix of the same performance keeps the original year (owner agreed 2026-12-15).
export function yearVerdict(s) {
  const by = {};
  for (const y of s.years) if (['first-release', 'publication', 'infobox'].includes(y.kind)) by[y.kind] = Math.min(by[y.kind] ?? 9999, y.year);
  const mb = by['first-release'], others = [by.publication, by.infobox].filter((v) => v != null);
  if (mb == null && !others.length) return { status: 'review', reason: 'no year from any source', by };
  if (mb == null) return others.length === 2 && others[0] === others[1]
    ? { status: 'verified', year: others[0], by, note: 'no MusicBrainz recording' }
    : { status: 'review', reason: others.length === 1 ? 'only one source has a year' : 'sources disagree', by };
  // Second recording-level source (covers, album tracks without an article): the album that Deezer/TIDAL play the
  // track from. Album dates are often later (compilations, remasters), so only an EXACT match with MB confirms.
  const albumYears = s.years.filter((y) => y.kind === 'album').map((y) => y.year);
  if (!others.length) return albumYears.includes(mb)
    ? { status: 'verified', year: mb, by, note: 'MusicBrainz + album date' }
    : { status: 'review', reason: 'only one source has a year', year: mb, by };
  const lo = Math.min(...others), hi = Math.max(...others);
  if (lo === mb && hi === mb) return { status: 'verified', year: mb, by };
  if (lo === hi && lo - mb === 1) return { status: 'verified', year: mb, by, note: 'album before single' };
  // MB's first release confirmed by another source, the third only 1 year later (the single): still the first release
  if (lo === mb && hi - mb === 1) return { status: 'verified', year: mb, by, note: 'single a year later' };
  if (mb > hi) return { status: 'review', reason: 'played recording may be a later re-recording', by };
  return { status: 'review', reason: 'sources disagree', by };
}

/** JSON-safe copy of a song (Sets -> arrays). */
export const ser = (s) => ({ ...s, bySource: Object.fromEntries(Object.entries(s.bySource ?? {}).map(([k, b]) => [k, { ...b, playlists: [...(b.playlists ?? [])] }])) });
