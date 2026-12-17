// Shared plumbing for the source probe: polite cached fetching + the record shapes every adapter returns.
//
// ADAPTER CONTRACT (every file in scripts/probe/sources/ exports some of these):
//   export const name = 'deezer';                // short source id
//   export const needs = ['YOUTUBE_API_KEY'];    // env vars required (adapter is skipped if missing)
//   export async function collect(genre, ctx)    // optional: find songs for a genre
//     -> { playlists: [Playlist], tracks: [Track] }
//   export async function enrich(song, ctx)      // optional: facts about one known song
//     -> Enrichment | null
//
//   Playlist   = { id, title, url, owner, trackCount }
//   Track      = { artist, title, isrc|null, sourceId, playlistId|null, position|null, metrics: {..numbers..} }
//   Song (input to enrich) = { artist, title, isrc|null, ids: {...known ids from other sources} }
//   Enrichment = { ids: {mbid?, qid?, deezer?, tidal?, youtube?...},
//                  years: [{ year, kind, ref }],   // kind: 'first-release' | 'publication' | 'infobox' | 'album' ...
//                  tags: [string],                 // genre labels as the source names them
//                  metrics: {..numbers..} }        // popularity numbers, e.g. { deezerRank: 812345 }
//
// ctx = { genre, env, log(...), fetchJson(url, opts), fetchText(url, opts), sleep(ms) }
//   opts: { headers, method, body, gapMs (min ms between calls to this host, default 300), cache (default true) }
//   fetchJson returns null on HTTP 404; throws after retries on other errors.

import { createHash } from 'node:crypto';
import { mkdirSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const UA = 'ThrowbackSongDB/0.2 (open-source party game; https://github.com/jfzente-wq/throwback)';
export const CACHE_DIR = process.env.PROBE_CACHE_DIR || '.cache/probe';
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const nextSlot = new Map();
async function throttle(host, gapMs) {
  const now = Date.now();
  const t = Math.max(now, nextSlot.get(host) ?? 0);
  nextSlot.set(host, t + gapMs);
  if (t > now) await sleep(t - now);
}

async function cachedFetch(url, opts = {}, parse) {
  const { headers = {}, method = 'GET', body, gapMs = 300, cache = true, tries = 6 } = opts;
  const key = createHash('sha1').update(method + ' ' + url + ' ' + (body ?? '')).digest('hex');
  const file = join(CACHE_DIR, key.slice(0, 2), key + '.json');
  if (cache && existsSync(file)) return JSON.parse(readFileSync(file, 'utf8')).v;
  const host = new URL(url).host;
  for (let i = 0; ; i++) {
    await throttle(host, gapMs);
    let r;
    try {
      r = await fetch(url, { method, body, headers: { 'User-Agent': UA, ...headers }, signal: AbortSignal.timeout(60000) }); // a dead connection must not block a worker
    } catch (e) {
      if (i >= tries) throw e;
      await sleep(1000 * 2 ** Math.min(i, 5));
      continue;
    }
    if (r.ok) {
      const v = await parse(r);
      if (cache) { mkdirSync(join(CACHE_DIR, key.slice(0, 2)), { recursive: true }); writeFileSync(file, JSON.stringify({ url, v })); }
      return v;
    }
    if (r.status === 404) return null;
    if (i >= tries || ![429, 500, 502, 503, 504].includes(r.status)) {
      throw new Error(`HTTP ${r.status} ${url.replace(/key=[^&]+/, 'key=***')}: ${(await r.text()).slice(0, 200)}`);
    }
    const ra = +r.headers.get('retry-after');
    await sleep(ra > 0 ? ra * 1000 : 1500 * 2 ** Math.min(i, 5));
  }
}

export const fetchJson = (url, opts) => cachedFetch(url, opts, (r) => r.json());
export const fetchText = (url, opts) => cachedFetch(url, opts, (r) => r.text());

/** Normalised "artist|title" key for matching across sources (drops feat., brackets, punctuation, accents). */
export function normKey(artist, title) {
  const n = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/я/g, 'r').replace(/\$/g, 's') // stylised names: KoЯn, Ke$ha
    .replace(/&/g, ' and ').replace(/\(.*?\)|\[.*?\]/g, ' ')
    .replace(/\s-\s.*(remaster|version|edit|mix|live|mono|stereo).*$/i, ' ')
    .replace(/\b(feat|ft|featuring|with)\b\.?.*$/, ' ')
    .replace(/^the\s+/, '').replace(/[^a-z0-9]+/g, ' ').trim();
  const firstArtist = String(artist ?? '').split(/,|\s+(?:&|and|x|feat\.?|ft\.?|featuring|with)\s+/i)[0];
  return n(firstArtist) + '|' + n(title);
}

/** Same artist name in either order: Hungarian names are listed as "Máté Péter" and "Péter Máté". */
export function sameName(a, b) {
  const k = (s) => normKey(s, 'x').split('|')[0].split(' ').sort().join(' ');
  return k(a) !== '' && k(a) === k(b);
}

/** Titles that are not the original studio recording. */
// Title for the card: drop release/version tags that say nothing about the song, keep real subtitles
// ("My Own Summer (Shove It)", "Rollin' (Air Raid Vehicle)"). "Alive (Chris Lord-Alge Mix)" -> "Alive".
const VERSION_TAG = /\s*(?:[([]([^)\]]*\b(?:remaster(?:ed)?|mix|edit|version|mono|stereo|single|explicit|clean|bonus track|deluxe|anniversary)\b[^)\]]*)[)\]]|\s+-\s+.*\b(?:remaster(?:ed)?|mix|edit|version|mono|stereo|single)\b.*$)/gi;
export function cleanTitle(t) {
  const c = String(t ?? '').replace(VERSION_TAG, '').replace(/\s{2,}/g, ' ').trim();
  return c || String(t ?? '').trim();
}

export const UNWANTED =/\b(live|remix|karaoke|instrumental|cover|re-?recorded|tribute|acoustic|sped up|slowed|nightcore|8-?bit|lullaby|made famous|in the style of)\b/i;

export function makeCtx(genre, sourceName) {
  return {
    genre,
    env: process.env,
    log: (...a) => console.log(`[${sourceName}]`, ...a),
    fetchJson, fetchText, sleep,
  };
}
