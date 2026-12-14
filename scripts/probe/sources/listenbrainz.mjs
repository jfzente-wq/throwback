// ListenBrainz popularity adapter (https://api.listenbrainz.org). Docs:
// https://listenbrainz.readthedocs.io/en/latest/users/api/popularity.html. Verified live 2026-12-14:
// POST /popularity/recording works without a token; GET top-recordings-for-artist returned 401 (token required)
// for every call after the first one (see below).
//  - POST /1/popularity/recording {"recording_mbids":[...]} -> [{recording_mbid, total_listen_count, total_user_count}]
//    (order preserved; counts null when there is no data)
//  - GET  /1/popularity/top-recordings-for-artist/{artist_mbid} -> list sorted by total_listen_count desc
// Needs song.ids.mbid (recording) from the musicbrainz adapter, which runs first.
// ListenBrainz maps listens to one canonical recording MBID; if MusicBrainz chose a duplicate MBID it may have
// few listens, so the artist's top list is also matched by normalised title (lbRankMatch: 1 = by MBID, 0 = by title).

import { normKey } from '../common.mjs';

export const name = 'listenbrainz';
export const needs = [];

const API = 'https://api.listenbrainz.org/1';
const OPTS = { gapMs: 300 };

export async function enrich(song, ctx) {
  const mbid = song.ids?.mbid;
  if (!mbid) return null;
  const metrics = {};
  // Ask for the chosen MBID plus musicbrainz's other clean candidates (ids.mbidAlt) in one POST; LB puts all
  // listens on its canonical recording, so the chosen MBID can show ~0 (Wham! "Last Christmas": 23 listens).
  // lbListens/lbListeners = the candidate with most listens; lbListensOwn = the chosen MBID's own count.
  const mbids = [mbid, ...(Array.isArray(song.ids?.mbidAlt) ? song.ids.mbidAlt : [])].slice(0, 25);
  const token = ctx.env?.LISTENBRAINZ_TOKEN;
  const auth = token ? { Authorization: `Token ${token}` } : {};
  let pop = null;
  try {
    pop = await ctx.fetchJson(`${API}/popularity/recording`, {
      ...OPTS, method: 'POST', headers: { 'Content-Type': 'application/json', ...auth },
      body: JSON.stringify({ recording_mbids: mbids }),
    });
  } catch (e) {
    if (!(e instanceof SyntaxError) && !/HTTP 401/.test(e.message)) throw e;
    ctx.log(`popularity/recording unavailable (${e.message.slice(0, 60)})`);
    return null;
  }
  const rows = Array.isArray(pop) ? pop : [];
  const own = rows.find((x) => x.recording_mbid === mbid);
  const best = rows.reduce((a, x) => ((x.total_listen_count ?? 0) > (a?.total_listen_count ?? -1) ? x : a), null);
  metrics.lbListens = best?.total_listen_count ?? 0;
  metrics.lbListeners = best?.total_user_count ?? 0;
  metrics.lbListensOwn = own?.total_listen_count ?? 0;
  const lbMbid = best?.total_listen_count ? best.recording_mbid : mbid;

  const artistMbid = song.ids?.artistMbid;
  if (artistMbid) {
    // Since late 2026 this endpoint answers 401 "you need to provide an Auth token" (anti-scraper), at least after
    // the first anonymous call. Optional env LISTENBRAINZ_TOKEN (user token from listenbrainz.org/settings) is sent
    // as "Authorization: Token ..."; without it the rank is skipped, popularity above still works.
    let top = null;
    try {
      top = await ctx.fetchJson(`${API}/popularity/top-recordings-for-artist/${artistMbid}`, { ...OPTS, headers: auth });
    } catch (e) {
      // 401 = token wall; a SyntaxError = an HTML page (anti-bot challenge) served with HTTP 200. Both were seen
      // intermittently on 2026-12-14; the same URL worked again minutes later. Skip the rank, keep the counts.
      if (!/HTTP 401/.test(e.message) && !(e instanceof SyntaxError)) throw e;
      ctx.log(`top-recordings-for-artist unavailable (${e instanceof SyntaxError ? 'HTML instead of JSON' : 'HTTP 401'})` +
        `${token ? '' : '; set LISTENBRAINZ_TOKEN to get the rank reliably'}`);
    }
    if (Array.isArray(top) && top.length) {
      const sorted = [...top].sort((a, b) => (b.total_listen_count ?? 0) - (a.total_listen_count ?? 0));
      let i = sorted.findIndex((r) => r.recording_mbid === lbMbid || r.recording_mbid === mbid);
      let byMbid = 1;
      if (i < 0) {
        const want = normKey(song.artist, song.title).split('|')[1];
        i = sorted.findIndex((r) => normKey(song.artist, r.recording_name).split('|')[1] === want);
        byMbid = 0;
      }
      metrics.lbArtistTracks = sorted.length;
      if (i >= 0) {
        metrics.lbRankInArtist = i + 1;
        metrics.lbRankMatch = byMbid;
        // the artist list's entry has more listens than any candidate we knew -> use it
        if ((sorted[i].total_listen_count ?? 0) > metrics.lbListens) {
          metrics.lbListens = sorted[i].total_listen_count ?? 0;
          metrics.lbListeners = sorted[i].total_user_count ?? 0;
        }
      }
    }
  }
  return { ids: {}, years: [], tags: [], metrics };
}
