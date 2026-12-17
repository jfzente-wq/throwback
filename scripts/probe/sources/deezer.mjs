// Deezer public API (no key). https://api.deezer.com
//
// Rate limit: documented as 50 requests / 5 s per IP. Measured 2026-12-14: a burst of 80 parallel
// requests gave 56 OK + 24 `{"error":{"type":"Exception","message":"Quota limit exceeded","code":4}}`,
// returned with HTTP 200. So we space calls GAP_MS = 120 ms apart (~42 per 5 s) and treat error
// bodies in a 200 response as failures: they are evicted from the probe cache and retried after a pause.
// "Not found" is also a 200 with `{"error":{"code":800,"message":"no data"}}`; that one is a real
// answer and is returned as null.
//
// Playlist track objects (both /playlist/{id} inline and /playlist/{id}/tracks) currently include
// `isrc` and `rank`; /track/{id} is only called for tracks whose ISRC is missing and that appear in
// >= 2 playlists.

import { createHash } from 'node:crypto';
import { existsSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { CACHE_DIR, normKey, UNWANTED, sameName } from '../common.mjs';
import { GENRES, queryPlan, balanced } from '../genres.mjs';

export const name = 'deezer';
export const needs = [];

const API = 'https://api.deezer.com';
const GAP_MS = 120;
const MAX_PLAYLISTS = 25;
const MAX_TRACKS_PER_PLAYLIST = 200;
const DETAIL_CANDIDATES = 60;      // playlists whose detail (fans) we read before ranking
const CURATOR = /deezer|editor|digster|topsify|filtr|spinnup|universal|sony music|warner|playlists?\b/i;

// Error codes from https://developers.deezer.com/api/errors
const RETRYABLE = new Set([4, 700]);   // QUOTA, SERVICE_BUSY
const NOT_FOUND = 800;                 // DATA_NOT_FOUND

/** Remove the cached copy of a GET url (same key scheme as common.mjs cachedFetch). */
function evictCache(url) {
  const key = createHash('sha1').update('GET ' + url + ' ').digest('hex');
  const file = join(CACHE_DIR, key.slice(0, 2), key + '.json');
  try { if (existsSync(file)) unlinkSync(file); } catch { /* ignore */ }
}

/** GET a Deezer API path; handles 200-with-error bodies. Returns null for "no data". */
async function dz(ctx, path, tries = 6) {
  const url = path.startsWith('http') ? path : API + path;
  for (let i = 0; ; i++) {
    const v = await ctx.fetchJson(url, { gapMs: GAP_MS });
    if (!v || !v.error) return v;
    const code = v.error.code;
    if (code === NOT_FOUND) return null;
    evictCache(url);
    if (!RETRYABLE.has(code) || i >= tries) {
      throw new Error(`Deezer error ${code} ${v.error.type}: ${v.error.message} (${url})`);
    }
    ctx.log(`deezer ${v.error.message} (code ${code}), waiting ${5 * (i + 1)} s`);
    await ctx.sleep(5000 * (i + 1));
  }
}

// ---------- genre matching for playlist titles (also used by youtube.mjs) ----------

const GENERIC = new Set(['best', 'of', 'the', 'classics', 'classic', 'hits', 'hit', 'songs', 'song', 'music',
  'top', 'greatest', 'all', 'time', 'essential', 'essentials', 'playlist', 'mix', 'new', 'old']);
const DECADE = /^(\d{2}|\d{4})s$/;
const JUNK = /\b(karaoke|covers?|lullab(y|ies)|8[\s-]?bit|instrumentals?|piano|acoustic|remix(es)?|tribute|kids|bab(y|ies)|sleep|lo-?fi|orchestral|music box|string quartet|sped up|slowed|nightcore|reggae|bossa|jazz version|ringtones?|workout|study|[kjc][\s-]?pop)\b/i;

const normWords = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/[^a-z0-9]+/g, ' ').trim();

/** Build a predicate: does a playlist title clearly belong to this genre? */
export function genreMatcher(genreKey) {
  const g = GENRES[genreKey];
  if (!g) throw new Error(`unknown genre ${genreKey}`);
  const phrases = new Set();
  if (g.match) for (const m of g.match) phrases.add(normWords(m));
  else for (const q of [...g.queries, ...(g.tags ?? []), g.label]) {
    const core = normWords(q).split(' ').filter((w) => w && !GENERIC.has(w) && !DECADE.test(w)).join(' ');
    if (core) phrases.add(core);
  }
  const res = [...phrases].map((p) => new RegExp(`(^| )${p.replace(/ /g, ' ?')}( |$)`));
  // a junk word that is the genre itself ("reggae" for Reggae) is not junk
  const not = (g.notTitle ?? []).map((w) => new RegExp(`(^| )${normWords(w)}( |$)`));
  const own = new Set([...phrases].join(' ').split(' '));
  const junk = (title) => [...String(title).matchAll(new RegExp(JUNK.source, 'gi'))].some((m) => !normWords(m[0]).split(' ').every((w) => own.has(w)));
  const fn = (title) => {
    if (!title || junk(title) || UNWANTED.test(title)) return false;
    const t = normWords(title);
    return res.some((re) => re.test(t)) && !not.some((re) => re.test(t));
  };
  fn.phrases = [...phrases];
  return fn;
}

// ---------- collect ----------

export async function collect(genre, ctx) {
  const g = GENRES[genre];
  if (!g) throw new Error(`unknown genre ${genre}`);
  const matches = genreMatcher(genre);
  ctx.log(`genre phrases: ${matches.phrases.join(' | ')}`);

  // 1. playlist search per query. Search order favours fresh user playlists with ~0 fans; the editorial
  //    ones (Deezer editors, Digster, Topsify, ... with 1k-200k fans) sit further down, so read 100
  //    results per query and put curator-looking owners first before spending detail calls.
  //    Each search keeps its own list and picks are made round-robin across searches, so one search's big
  //    playlists (pop: current hits with 100k+ fans) cannot take every slot; decade searches tag their playlists.
  const plan = queryPlan(g);
  // full database run (PROBE_WIDE=1): twice the playlists per search, for a deeper song pool
  const wide = process.env.PROBE_WIDE === '1' ? 2 : 1;
  const maxPl = Math.max(MAX_PLAYLISTS, 3 * wide * plan.length);
  const perQuery = [];
  const decadeOf = new Map();
  for (const { q, decade } of plan) {
    const res = await dz(ctx, `/search/playlist?q=${encodeURIComponent(q)}&limit=100`);
    const list = [];
    (res?.data ?? []).forEach((p, i) => {
      if (!p.public || (p.nb_tracks ?? 0) < 10 || !matches(p.title)) return;
      list.push({ p, score: (CURATOR.test(p.user?.name ?? '') ? 1000 : 0) - i });
      if (decade && !decadeOf.has(p.id)) decadeOf.set(p.id, decade);
    });
    perQuery.push(list.sort((a, b) => b.score - a.score).map((x) => x.p));
  }
  const ordered = balanced(perQuery, Math.max(DETAIL_CANDIDATES, 4 * wide * plan.length));
  ctx.log(`${ordered.length} candidate playlists from ${plan.length} searches`);

  // 2. details (fans + up to 400 inline tracks); per search ranked by fans then size, picked round-robin
  const detail = new Map();
  for (const p of ordered) {
    const d = await dz(ctx, `/playlist/${p.id}`);
    if (d) detail.set(p.id, d);
  }
  const byFans = (a, b) => (b.fans ?? 0) - (a.fans ?? 0) || (b.nb_tracks ?? 0) - (a.nb_tracks ?? 0);
  const details = balanced(perQuery.map((l) => l.map((p) => detail.get(p.id)).filter(Boolean).sort(byFans)), detail.size);
  // drop near-copies (users duplicating the same playlist would inflate cross-playlist counts)
  const chosen = [];
  const sets = [];
  for (const d of details) {
    if (chosen.length >= maxPl) break;
    const ids = new Set((d.tracks?.data ?? []).map((t) => t.id));
    const dup = sets.some((s) => {
      let n = 0; for (const id of ids) if (s.has(id)) n++;
      return ids.size && n / Math.max(ids.size, s.size) >= 0.8;
    });
    if (dup) { ctx.log(`skip near-duplicate playlist ${d.id} "${d.title}"`); continue; }
    chosen.push(d); sets.push(ids);
  }

  // 3. tracks
  const playlists = [];
  const raw = [];   // { t, playlistId, position }
  for (const d of chosen) {
    const want = Math.min(d.nb_tracks ?? 0, MAX_TRACKS_PER_PLAYLIST);
    const list = (d.tracks?.data ?? []).slice(0, want);
    while (list.length < want) {
      const page = await dz(ctx, `/playlist/${d.id}/tracks?index=${list.length}&limit=100`);
      const got = page?.data ?? [];
      if (!got.length) break;
      list.push(...got.slice(0, want - list.length));
    }
    playlists.push({ id: String(d.id), title: d.title, url: d.link, owner: d.creator?.name ?? null,
      trackCount: d.nb_tracks ?? list.length, fans: d.fans ?? null, decade: decadeOf.get(d.id) ?? null });
    list.forEach((t, i) => raw.push({ t, playlistId: String(d.id), position: i + 1 }));
  }

  // 4. ISRC fallback only for multi-playlist tracks
  const plCount = new Map();
  for (const { t, playlistId } of raw) {
    if (!plCount.has(t.id)) plCount.set(t.id, new Set());
    plCount.get(t.id).add(playlistId);
  }
  const isrcById = new Map();
  for (const { t } of raw) if (t.isrc) isrcById.set(t.id, t.isrc);
  let lookups = 0;
  for (const [id, pls] of plCount) {
    if (isrcById.has(id) || pls.size < 2) continue;
    const full = await dz(ctx, `/track/${id}`);
    lookups++;
    if (full?.isrc) isrcById.set(id, full.isrc);
  }

  const tracks = [];
  let skipped = 0;
  for (const { t, playlistId, position } of raw) {
    if (t.type && t.type !== 'track') { skipped++; continue; }
    const full = `${t.title ?? ''} ${t.title_version ?? ''}`;
    if (!t.title || !t.artist?.name || UNWANTED.test(full)) { skipped++; continue; }
    tracks.push({
      artist: t.artist.name,
      title: t.title_short || t.title,
      isrc: isrcById.get(t.id) ?? null,
      sourceId: String(t.id),
      playlistId, position,
      metrics: { deezerRank: t.rank ?? null },
    });
  }
  ctx.log(`${playlists.length} playlists, ${tracks.length} tracks (${skipped} skipped as unwanted), ${lookups} ISRC lookups`);
  return { playlists, tracks };
}

// ---------- enrich ----------

// One ISRC is often attached to several Deezer tracks (original album, compilations, greatest hits);
// /track/isrc:X returns an arbitrary one (measured: Mariah Carey USSM19400325 -> a 2000 compilation copy
// with rank 8197 while the main copy has rank 986710). So the ISRC hit is only used to pin the recording;
// a search then picks the highest-ranked Deezer track carrying the same ISRC.
async function findTrack(song, ctx) {
  let byIsrc = null;
  if (song.isrc) {
    byIsrc = await dz(ctx, `/track/isrc:${encodeURIComponent(song.isrc)}`);
    if (!byIsrc?.id) byIsrc = null;
  }
  const artist = song.artist || byIsrc?.artist?.name;
  const title = song.title || byIsrc?.title_short || byIsrc?.title;
  if (!artist || !title) return byIsrc;
  const key = normKey(artist, title);
  const queries = [
    `artist:"${artist}" track:"${title}"`,
    `${artist} ${title}`,
  ];
  for (const q of queries) {
    const res = await dz(ctx, `/search?q=${encodeURIComponent(q)}&limit=25`);
    // Search results carry no ISRC, so "same recording" = same artist|title key, same length (±3 s), no version tag.
    // (Filtering on t.isrc matched nothing and left the arbitrary ISRC copy: Duality rank 197k vs ~800k.)
    const hits = (res?.data ?? []).filter((t) => (normKey(t.artist?.name, t.title) === key || (sameName(artist, t.artist?.name) && normKey('x', t.title) === normKey('x', title)))
      && !UNWANTED.test(`${t.title} ${t.title_version ?? ''} ${t.album?.title ?? ''}`)
      && (!byIsrc?.duration || Math.abs((t.duration ?? 0) - byIsrc.duration) <= 3));
    if (byIsrc && !hits.some((h) => h.id === byIsrc.id)) hits.push(byIsrc);
    if (hits.length) {
      hits.sort((a, b) => (b.rank ?? 0) - (a.rank ?? 0));
      if (hits[0] === byIsrc) return byIsrc;
      return (await dz(ctx, `/track/${hits[0].id}`)) ?? hits[0];
    }
  }
  return null;
}

export async function enrich(song, ctx) {
  const t = await findTrack(song, ctx);
  if (!t) return null;
  const artist = t.artist?.id ? await dz(ctx, `/artist/${t.artist.id}`) : null;
  const ids = { deezer: String(t.id) };
  if (t.isrc) ids.isrc = t.isrc;
  const years = [];
  const rd = t.album?.release_date;   // often a remaster/compilation date; recorded as-is
  const y = rd ? Number(rd.slice(0, 4)) : NaN;
  if (y > 1800) years.push({ year: y, kind: 'album', ref: `deezer:album:${t.album.id}` });
  return {
    ids,
    years,
    tags: [],
    metrics: { deezerRank: t.rank ?? null, deezerArtistFans: artist?.nb_fan ?? null },
  };
}
