// Apple Music "most played" song charts (Apple Marketing Tools RSS, no key) as a "popular right now" signal.
//
// Status checked 2026-12-14 from the dev PC:
//   - rss.applemarketingtools.com now redirects to rss.marketingtools.apple.com (same /api/v2 paths).
//   - https://rss.marketingtools.apple.com/api/v2/{cc}/music/most-played/100/songs.json works for hu and us
//     (100 results, 0.4-3 s), but the gateway is flaky: roughly 1 request in 6 returned 502, or 504 after ~30 s.
//     common.mjs retries 502/504, so we just allow a few tries.
//   - Fallback if the feed stays down: the legacy iTunes Store feed
//     https://itunes.apple.com/{cc}/rss/topsongs/limit=100/json (worked every time; ~88 entries; it is the
//     iTunes *purchase* chart, not Apple Music plays), reported under separate keys itunesChartHU/US so the
//     two signals are never mixed.
// Charts change daily, so they are fetched with cache:false and memoised per process instead.

import { normKey } from '../common.mjs';

export const name = 'apple';
export const needs = [];

const COUNTRIES = { HU: 'hu', US: 'us' };
const memo = new Map();   // cc -> Promise<{ kind: 'apple'|'itunes'|null, pos: Map<normKey, {pos, id}> }>

async function loadChart(ctx, cc) {
  const opts = { cache: false, gapMs: 1000, tries: 4 };
  try {
    const j = await ctx.fetchJson(`https://rss.marketingtools.apple.com/api/v2/${cc}/music/most-played/100/songs.json`, opts);
    const res = j?.feed?.results;
    if (Array.isArray(res) && res.length) {
      const pos = new Map();
      res.forEach((r, i) => { const k = normKey(r.artistName, r.name); if (!pos.has(k)) pos.set(k, { pos: i + 1, id: r.id }); });
      ctx.log(`apple most-played ${cc}: ${res.length} songs`);
      return { kind: 'apple', pos };
    }
    ctx.log(`apple most-played ${cc}: empty response`);
  } catch (e) {
    ctx.log(`apple most-played ${cc} failed: ${e.message.slice(0, 120)}; trying iTunes Store feed`);
  }
  try {
    const j = await ctx.fetchJson(`https://itunes.apple.com/${cc}/rss/topsongs/limit=100/json`, opts);
    const entries = j?.feed?.entry ?? [];
    const pos = new Map();
    entries.forEach((e, i) => {
      const k = normKey(e['im:artist']?.label, e['im:name']?.label);
      if (!pos.has(k)) pos.set(k, { pos: i + 1, id: e.id?.attributes?.['im:id'] ?? null });
    });
    ctx.log(`itunes topsongs ${cc}: ${entries.length} songs (fallback)`);
    return { kind: entries.length ? 'itunes' : null, pos };
  } catch (e) {
    ctx.log(`itunes topsongs ${cc} failed too: ${e.message.slice(0, 120)}`);
    return { kind: null, pos: new Map() };
  }
}

function chart(ctx, cc) {
  if (!memo.has(cc)) memo.set(cc, loadChart(ctx, cc));
  return memo.get(cc);
}

export async function enrich(song, ctx) {
  const key = normKey(song.artist, song.title);
  const metrics = {};
  const ids = {};
  for (const [suffix, cc] of Object.entries(COUNTRIES)) {
    const c = await chart(ctx, cc);
    const hit = c.pos.get(key);
    if (c.kind === 'itunes') {
      metrics['itunesChart' + suffix] = hit?.pos ?? null;
      metrics['appleChart' + suffix] = null;
    } else {
      metrics['appleChart' + suffix] = c.kind ? (hit?.pos ?? null) : null;
    }
    if (hit?.id && c.kind === 'apple') ids.apple = String(hit.id);
  }
  return { ids, years: [], tags: [], metrics };
}
