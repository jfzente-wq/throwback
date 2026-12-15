// YouTube Data API v3 (needs YOUTUBE_API_KEY). NOT run live: the key only exists as a GitHub Actions secret.
//
// Docs checked 2026-12-14 (developers.google.com/youtube/v3):
//   - search.list: since the 2026-06-01 revision it is charged to its own bucket - default 100 calls/day,
//     1 unit per call (older docs: 100 units from the 10,000/day pool). Either way we keep <= 6 calls per genre.
//   - playlistItems.list and videos.list: 1 unit each, from the default 10,000 units/day.
//   - playlistItems maxResults 0..50; private/deleted items have title "Private video"/"Deleted video" and no
//     videoOwnerChannelTitle. videos.list takes up to 50 comma-separated ids; unavailable ids are just missing.
//   - Errors: 403 quotaExceeded / rateLimitExceeded, 400 badRequest ("API key not valid").
// The key is sent in the X-Goog-Api-Key header (verified 2026-12-14 that the API reads it: an invalid key in
// the header gives 400 "API key not valid"), so it never appears in URLs, logs or the probe cache files
// (common.mjs stores the URL in every cache file).
//
// YouTube has no ISRC: artist/title are parsed from the video title and channel name; items that cannot be
// parsed confidently are dropped.

import { normKey, UNWANTED } from '../common.mjs';
import { GENRES, queryPlan, balanced } from '../genres.mjs';
import { genreMatcher } from './deezer.mjs';

export const name = 'youtube';
export const needs = ['YOUTUBE_API_KEY'];

const API = 'https://www.googleapis.com/youtube/v3';
const GAP_MS = 200;
// search.list costs 100 of the 10,000 daily units: run.mjs sets PROBE_YT_SEARCHES so a many-genre collect fits
const MAX_SEARCH_CALLS = Math.max(1, +(process.env.PROBE_YT_SEARCHES || 10));
const MAX_PLAYLISTS = 15;
const MAX_PAGES = 4;

const mask = (s) => String(s).replace(/key=[^&\s]+/gi, 'key=***');

async function yt(ctx, path, params) {
  const key = ctx.env.YOUTUBE_API_KEY;
  if (!key) throw new Error('YOUTUBE_API_KEY not set');
  const qs = new URLSearchParams(params).toString();
  try {
    return await ctx.fetchJson(`${API}/${path}?${qs}`, { gapMs: GAP_MS, headers: { 'X-Goog-Api-Key': key } });
  } catch (e) {
    // never let the key leak through an error message
    throw new Error(mask(e.message).split(key).join('***'));
  }
}

const isQuotaError = (e) => /quotaExceeded|dailyLimitExceeded|rateLimitExceeded/.test(e?.message ?? '');

// ---------- title parsing ----------

const DECOR = [
  /\((?:[^)]*\b(?:official|video|audio|lyrics?|lyric video|visuali[sz]er|hd|hq|4k|remaster(?:ed)?|explicit|clean|uncensored|music video|mv|clip|full song|from [^)]*)\b[^)]*)\)/gi,
  /\[(?:[^\]]*\b(?:official|video|audio|lyrics?|visuali[sz]er|hd|hq|4k|remaster(?:ed)?|explicit|clean|uncensored|music video|mv|clip|full song)\b[^\]]*)\]/gi,
  /\s[|│]\s.*$/,                                         // "Title | Official Video" / "| Napster"
  /\s+-\s+(?:official|lyrics?|audio|video|hd|hq|remaster).*$/i,
  /\b(?:official\s+(?:music\s+)?video|official\s+audio|lyric\s+video|with\s+lyrics|music\s+video)\b.*$/i,
  /#\w+/g,
];
const NOT_A_SONG = /\b(full album|playlist|compilation|top \d+|best of|greatest hits|megamix|non[- ]?stop|mix 20|reaction|tutorial|lesson|drum cam|guitar cover|bass cover|behind the scenes|interview|documentary|making of|trailer|teaser|medley|mashup)\b/i;
const OFFICIAL = /\bofficial\b/i;
const SEP =/\s+[-–—~]\s+|\s+-(?=\S)|(?<=\S)-\s+/;

function cleanTitle(s) {
  let t = String(s ?? '');
  for (const re of DECOR) t = t.replace(re, ' ');
  return t.replace(/^["'“”‘’]+|["'“”‘’]+$/g, '').replace(/\s+/g, ' ').trim().replace(/[\s\-–—:|]+$/, '').trim();
}

function channelArtist(channel) {
  const c = String(channel ?? '').trim();
  let m = c.match(/^(.+?)\s+-\s+Topic$/i);
  if (m) return { name: m[1].trim(), strong: true, topic: true };
  m = c.match(/^(.+?)\s*VEVO$/i);
  if (m) {
    const base = m[1];
    // "LinkinParkVEVO" -> "Linkin Park"; an all-lowercase squashed name can't be split reliably
    const split = /[a-z][A-Z]/.test(base) ? base.replace(/([a-z])([A-Z])/g, '$1 $2') : base;
    return { name: split.trim(), strong: /\s/.test(split) || /^[A-Z][a-z]+$/.test(split), vevo: true };
  }
  m = c.match(/^(.+?)\s*(?:official|- official|music|official channel|tv|records)?$/i);
  return { name: (m ? m[1] : c).trim(), strong: false };
}

const loose = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/^the\s+/, '').replace(/[^a-z0-9]+/g, '');

/**
 * Parse "Artist - Title (Official Video)" style YouTube titles.
 * @returns {{artist: string, title: string} | null}  null when not confident.
 */
export function parseVideoTitle(videoTitle, channelTitle) {
  const raw = String(videoTitle ?? '').trim();
  if (!raw || /^(private|deleted) video$/i.test(raw)) return null;
  if (UNWANTED.test(raw) || NOT_A_SONG.test(raw)) return null;
  const ch = channelArtist(channelTitle);

  // Auto-generated "Artist - Topic" uploads: the video title is the song title.
  if (ch.topic) {
    const title = cleanTitle(raw);
    return title ? { artist: ch.name, title } : null;
  }

  let artist = null; let title = null;
  const parts = raw.split(SEP);
  if (parts.length >= 2) {
    const a = parts[0].trim();
    const b = parts.slice(1).join(' - ').trim();
    // swap "Title - Artist" when the channel says the right side is the artist
    const chKey = loose(ch.name);
    const la = loose(cleanTitle(a)); const lb = loose(cleanTitle(b));
    const chMatches = (x) => chKey.length >= 2 && x.length >= 2 && (x.includes(chKey) || chKey.includes(x));
    if (chKey && lb === chKey && la !== chKey) { artist = cleanTitle(b); title = a; }
    else if (chMatches(la) || ch.vevo || OFFICIAL.test(raw)) { artist = a; title = b; }
    else return null;   // third-party upload (lyrics channels etc.): order "Artist - Title" vs "Title - Artist" unknown
  } else {
    // Artist "Title"  /  Artist 'Title'
    const q = raw.match(/^(.+?)\s+["“'‘](.+?)["”'’](.*)$/);
    if (q) { artist = q[1]; title = q[2]; }
    else if (ch.vevo && ch.strong) { artist = ch.name; title = raw; }
    else return null;
  }
  artist = cleanTitle(artist).replace(/\s+(?:feat\.?|ft\.?|featuring)\s.*$/i, '').trim();
  title = cleanTitle(title);
  if (!artist || !title) return null;
  if (artist.length > 60 || title.length > 100) return null;
  if (/^\d+$/.test(artist) || /^(track|song)\s*\d+$/i.test(title)) return null;
  if (normKey(artist, title).split('|').some((x) => !x)) return null;
  return { artist, title };
}

// ---------- collect ----------

export async function collect(genre, ctx) {
  const g = GENRES[genre];
  if (!g) throw new Error(`unknown genre ${genre}`);
  const matches = genreMatcher(genre);
  const playlists = [];
  const items = [];   // { videoId, artist, title, playlistId, position }
  try {
    // queryPlan interleaves decade searches, so the first MAX_SEARCH_CALLS still cover every decade;
    // playlists are then picked round-robin across searches (see deezer.mjs)
    const perQuery = [];
    const plan = queryPlan(g);
    for (const { q, decade } of plan.slice(0, MAX_SEARCH_CALLS)) {
      const res = await yt(ctx, 'search', { part: 'snippet', type: 'playlist', maxResults: '10', q });
      perQuery.push((res?.items ?? []).filter((it) => it.id?.playlistId && matches(it.snippet?.title))
        .map((it) => ({ id: it.id.playlistId, sn: it.snippet, decade })));
    }
    const picked = balanced(perQuery, Math.max(MAX_PLAYLISTS, Math.min(plan.length, MAX_SEARCH_CALLS) * 2));
    ctx.log(`${picked.length} matching playlists from search`);

    for (const { id: pid, sn, decade } of picked) {
      let pageToken; let total = null; let n = 0;
      for (let page = 0; page < MAX_PAGES; page++) {
        const params = { part: 'snippet,contentDetails', playlistId: pid, maxResults: '50' };
        if (pageToken) params.pageToken = pageToken;
        const res = await yt(ctx, 'playlistItems', params);
        if (!res) break;
        total ??= res.pageInfo?.totalResults ?? null;
        for (const it of res.items ?? []) {
          n++;
          const s = it.snippet ?? {};
          const videoId = it.contentDetails?.videoId ?? s.resourceId?.videoId;
          if (!videoId || !s.videoOwnerChannelTitle) continue;   // private / deleted
          const p = parseVideoTitle(s.title, s.videoOwnerChannelTitle);
          if (p) items.push({ videoId, ...p, playlistId: pid, position: (s.position ?? n - 1) + 1 });
        }
        pageToken = res.nextPageToken;
        if (!pageToken) break;
      }
      playlists.push({ id: pid, title: sn.title, url: `https://www.youtube.com/playlist?list=${pid}`,
        owner: sn.channelTitle ?? null, trackCount: total ?? n, decade });
    }
  } catch (e) {
    if (!isQuotaError(e)) throw e;
    ctx.log(`quota/rate limit hit, returning partial results: ${e.message.slice(0, 160)}`);
  }

  // view counts, 50 ids per call
  const views = new Map();
  const ids = [...new Set(items.map((i) => i.videoId))];
  try {
    for (let i = 0; i < ids.length; i += 50) {
      const res = await yt(ctx, 'videos', { part: 'snippet,statistics', id: ids.slice(i, i + 50).join(','), maxResults: '50' });
      for (const v of res?.items ?? []) views.set(v.id, v.statistics?.viewCount != null ? Number(v.statistics.viewCount) : null);
    }
  } catch (e) {
    if (!isQuotaError(e)) throw e;
    ctx.log(`quota hit during videos.list; some view counts missing`);
  }

  const tracks = items.map((i) => ({
    artist: i.artist, title: i.title, isrc: null, sourceId: i.videoId, playlistId: i.playlistId,
    position: i.position, metrics: { youtubeViews: views.get(i.videoId) ?? null },
  }));
  ctx.log(`${playlists.length} playlists, ${tracks.length} parsed tracks, ${views.size} with view counts`);
  return { playlists, tracks };
}

// ---------- enrich ----------

export async function enrich(song, ctx) {
  const vid = song?.ids?.youtube;
  if (!vid) return null;   // per-song search would cost a search.list call each
  const res = await yt(ctx, 'videos', { part: 'statistics', id: String(vid) });
  const v = res?.items?.[0];
  if (!v) return null;
  return {
    ids: { youtube: String(vid) },
    years: [],
    tags: [],
    metrics: { youtubeViews: v.statistics?.viewCount != null ? Number(v.statistics.viewCount) : null },
  };
}
