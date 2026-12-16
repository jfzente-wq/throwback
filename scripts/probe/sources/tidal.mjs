// TIDAL catalogue (OpenAPI v2, client-credentials token). Runs only in GitHub Actions (secret not on disk).
// collect: public playlists found by search -> their tracks. enrich: the playable track for a song,
// matched by ISRC first, else search + ARTIST CHECK (the old builder skipped the artist check -> wrong songs).
import { normKey, sameName, UNWANTED } from '../common.mjs';
import { queryPlan, balanced } from '../genres.mjs';
import { genreMatcher } from './deezer.mjs';

export const name = 'tidal';
export const needs = ['TIDAL_CLIENT_SECRET'];
const COUNTRY = 'HU'; // availability is per country: match where the owner's account is
const API = 'https://openapi.tidal.com/v2';
const CLIENT_ID = process.env.TIDAL_CLIENT_ID || '0W8VCsfIB0ZSXzvj';

let token = null;
async function auth() {
  if (token) return token;
  const r = await fetch('https://auth.tidal.com/v1/oauth2/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Authorization: 'Basic ' + Buffer.from(`${CLIENT_ID}:${process.env.TIDAL_CLIENT_SECRET}`).toString('base64') },
    body: 'grant_type=client_credentials',
  });
  if (!r.ok) throw new Error('TIDAL token HTTP ' + r.status);
  token = (await r.json()).access_token;
  return token;
}
async function get(ctx, path, params = {}) {
  const u = new URL(API + path);
  u.searchParams.set('countryCode', COUNTRY);
  for (const [k, v] of Object.entries(params)) for (const x of [].concat(v)) u.searchParams.append(k, x);
  return ctx.fetchJson(u.toString(), { gapMs: 350, headers: { Authorization: 'Bearer ' + (await auth()), Accept: 'application/vnd.api+json' } });
}
const isoSec = (d) => { const m = /PT(?:(\d+)H)?(?:(\d+)M)?(?:([\d.]+)S)?/.exec(d || ''); return m ? (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0) : 0; };

/** Full track records (title, isrc, popularity, artists, album) for up to 20 ids per call. */
async function tracksById(ctx, ids) {
  const out = new Map();
  for (let i = 0; i < ids.length; i += 20) {
    const j = await get(ctx, '/tracks', { 'filter[id]': ids.slice(i, i + 20), include: ['artists', 'albums'] });
    const inc = new Map((j?.included ?? []).map((x) => [x.type + ':' + x.id, x.attributes ?? {}]));
    for (const t of j?.data ?? []) {
      const a = t.attributes ?? {};
      const artists = (t.relationships?.artists?.data ?? []).map((r) => inc.get('artists:' + r.id)?.name).filter(Boolean);
      const alb = inc.get('albums:' + t.relationships?.albums?.data?.[0]?.id) ?? {};
      out.set(String(t.id), { id: String(t.id), title: a.title, version: a.version || '', isrc: a.isrc || null, popularity: a.popularity ?? null,
        explicit: !!a.explicit, dur: Math.round(isoSec(a.duration)), artists, albumYear: +String(alb.releaseDate || '').slice(0, 4) || null });
    }
  }
  return out;
}
const artistOk = (song, t) => {
  const want = normKey(song.artist, 'x').split('|')[0];
  return t.artists.some((n) => { const h = normKey(n, 'x').split('|')[0]; return h && (h === want || h.includes(want) || want.includes(h) || sameName(song.artist, n)); });
};
const titleOk = (song, t) => normKey('x', song.title).split('|')[1] === normKey('x', t.title).split('|')[1];

export async function collect(genre, ctx) {
  const tracks = [];
  const plan = queryPlan(ctx.genre);
  const matches = genreMatcher(genre);
  const perQuery = [];
  for (const { q, decade } of plan) {
    const s = await get(ctx, '/searchResults', { 'filter[query]': q, include: 'playlists' });
    const list = [];
    for (const p of (s?.included ?? []).filter((x) => x.type === 'playlists')) {
      const title = p.attributes?.name || p.attributes?.title || '';
      // same title check as Deezer / YouTube (missing until 2026-12-15: "2020 Hip-Hop Hits" fed electronic)
      if (!matches(title)) continue;
      list.push({ id: p.id, title, url: p.attributes?.externalLinks?.[0]?.href ?? null, owner: p.attributes?.playlistType ?? null, trackCount: p.attributes?.numberOfItems ?? null, decade });
    }
    perQuery.push(list);
  }
  // round-robin across searches (see deezer.mjs): every decade search gets its share of the playlists
  const playlists = balanced(perQuery, Math.max(20, (process.env.PROBE_WIDE === '1' ? 4 : 2) * plan.length));
  ctx.log(`${playlists.length} playlists`);
  for (const p of playlists) {
    const ids = [];
    let next = `/playlists/${p.id}/relationships/items`, guard = 0;
    while (next && ids.length < 200 && guard++ < 10) {
      const j = await get(ctx, next.replace(/^https?:\/\/[^/]+\/v2/, '').split('?')[0], next.includes('?') ? Object.fromEntries(new URLSearchParams(next.split('?')[1])) : {});
      for (const it of j?.data ?? []) if (it.type === 'tracks') ids.push(String(it.id));
      next = j?.links?.next ?? null;
    }
    const full = await tracksById(ctx, ids);
    ids.forEach((id, pos) => {
      const t = full.get(id);
      if (!t || UNWANTED.test(t.title + ' ' + t.version)) return;
      tracks.push({ artist: t.artists[0] ?? '', title: t.title, isrc: t.isrc, sourceId: id, playlistId: p.id, position: pos + 1, metrics: { tidalPopularity: t.popularity } });
    });
  }
  return { playlists, tracks };
}

export async function enrich(song, ctx) {
  let cands = [];
  if (song.isrc) {
    const j = await get(ctx, '/tracks', { 'filter[isrc]': song.isrc });
    cands = [...(await tracksById(ctx, (j?.data ?? []).map((t) => String(t.id)))).values()];
  }
  if (!cands.some((t) => artistOk(song, t))) {
    const s = await get(ctx, '/searchResults', { 'filter[query]': `${song.artist} ${song.title}`, include: 'tracks' });
    const ids = (s?.data?.relationships?.tracks?.data ?? s?.data?.[0]?.relationships?.tracks?.data ?? []).map((x) => String(x.id)).slice(0, 10);
    cands = [...(await tracksById(ctx, ids)).values()];
  }
  // a pinned song (data/db/recordings.json) only accepts that recording: same code, or the same length
  const pinOk = (t) => !song.pin || t.isrc === song.pin.isrc || Math.abs(t.dur - song.pin.dur) <= 4;
  const ok = cands.filter((t) => artistOk(song, t) && titleOk(song, t) && pinOk(t) && !UNWANTED.test(t.title + ' ' + t.version));
  if (!ok.length) return { ids: {}, years: [], tags: [], metrics: { tidalFound: 0 } };
  // prefer: same ISRC, no version tag, highest popularity
  ok.sort((a, b) => ((b.isrc && b.isrc === song.isrc) - (a.isrc && a.isrc === song.isrc)) || (!!a.version - !!b.version) || ((b.popularity ?? 0) - (a.popularity ?? 0)));
  const t = ok[0];
  return {
    ids: { tidal: t.id, isrc: t.isrc },
    years: t.albumYear ? [{ year: t.albumYear, kind: 'album', ref: 'tidal:' + t.id }] : [],
    tags: [],
    metrics: { tidalFound: 1, tidalPopularity: t.popularity, tidalDur: t.dur, tidalExplicit: t.explicit ? 1 : 0, tidalCandidates: ok.length },
  };
}
