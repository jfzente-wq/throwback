// Wikidata + Wikipedia + Wikimedia pageviews adapter (no key; descriptive User-Agent comes from common.mjs).
// Docs checked 2026-12-14:
//  - WDQS https://query.wikidata.org/sparql (format=json; 60 s timeout; 60 s CPU per minute per UA+IP; 429 + Retry-After)
//    -> SPARQL is run one query at a time (common.mjs throttles per host; adapter awaits each query).
//  - Wikidata action API haswbstatement search, wbgetentities.
//  - Pageviews: https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/{project}/all-access/user/{title}/monthly/{YYYYMMDD00}/{YYYYMMDD00}
// Properties: P1243 ISRC, P4404 MusicBrainz recording ID, P434 MusicBrainz artist ID, P175 performer,
//             P577 publication date, P136 genre, P31 instance of.
// Matching is strict: an item is accepted only when its English label matches the title AND (it was found by ISRC /
// recording MBID, or its performer matches the artist). Otherwise ids come back without qid.

import { normKey } from '../common.mjs';
import { GENRES } from '../genres.mjs';

export const name = 'wiki';
export const needs = [];

const WD_API = 'https://www.wikidata.org/w/api.php';
const WDQS = 'https://query.wikidata.org/sparql';
const PV = 'https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article';
const OPTS = { gapMs: 250 };
// tries: 1 -> at most one retry; a query that times out (HTTP 500 after 60 s) must not be hammered 6 times.
const SPARQL_OPTS = { gapMs: 1000, tries: 1, headers: { Accept: 'application/sparql-results+json' } };
// instance-of values accepted as "a song": single, song, musical work/composition, musical work,
// music track with vocals, music track without lyrics
const SONG_TYPES = ['Q134556', 'Q7366', 'Q105543609', 'Q2188189', 'Q55850593', 'Q55850643'];
const NON_WP = new Set(['commonswiki', 'specieswiki', 'metawiki', 'mediawikiwiki', 'wikidatawiki', 'sourceswiki',
  'wikimaniawiki', 'outreachwiki', 'incubatorwiki', 'foundationwiki', 'wikifunctionswiki', 'testwiki', 'test2wiki',
  'testwikidatawiki', 'officewiki', 'strategywiki', 'login.wikimedia']);

const titleKey = (artist, t) => normKey(artist, t).split('|')[1];
const artistKey = (a) => normKey(a, '').split('|')[0];
const qOf = (uri) => String(uri).replace(/^.*\/entity\//, '');
const sparqlStr = (s) => '"' + String(s).replace(/["\\]/g, '\\$&') + '"';

async function sparql(ctx, query) {
  const j = await ctx.fetchJson(`${WDQS}?format=json&query=${encodeURIComponent(query)}`, SPARQL_OPTS);
  return j?.results?.bindings || [];
}

async function wdSearchStatement(ctx, prop, value) {
  const u = `${WD_API}?action=query&list=search&srsearch=${encodeURIComponent(`haswbstatement:${prop}=${value}`)}&srlimit=10&format=json&formatversion=2`;
  const j = await ctx.fetchJson(u, OPTS);
  return (j?.query?.search || []).map((s) => s.title).filter((t) => /^Q\d+$/.test(t));
}

/** Items with this ISRC or MusicBrainz recording id. One small query instead of two searches per song: the action API allows
 *  only a few requests per minute and IP (429, 10-15 s wait, seen 2026-12-17) and most songs have no item. */
async function itemsByCode(ctx, isrc, mbid) {
  if (!isrc && !mbid) return [];
  try {
    const part = (p, v, n) => `{ ?item p:${p}/ps:${p} ${sparqlStr(v)} . BIND(${n} AS ?n) }`;
    const rows = await sparql(ctx, `SELECT DISTINCT ?item ?n WHERE { ${[isrc && part('P1243', isrc, 1), mbid && part('P4404', mbid, 2)].filter(Boolean).join(' UNION ')} } ORDER BY ?n LIMIT 20`);
    return rows.map((r) => qOf(r.item.value)).filter((q) => /^Q\d+$/.test(q));
  } catch {
    return [...(isrc ? await wdSearchStatement(ctx, 'P1243', isrc) : []), ...(mbid ? await wdSearchStatement(ctx, 'P4404', mbid) : [])];
  }
}

async function getEntities(ctx, ids, props = 'labels|claims|sitelinks', langs = 'en|mul') {
  const out = {};
  for (let i = 0; i < ids.length; i += 50) {
    const u = `${WD_API}?action=wbgetentities&ids=${ids.slice(i, i + 50).join('|')}&props=${props}&languages=${langs}&format=json`;
    const j = await ctx.fetchJson(u, OPTS);
    Object.assign(out, j?.entities || {});
  }
  return out;
}

const claimIds = (ent, p) => (ent?.claims?.[p] || []).map((c) => c.mainsnak?.datavalue?.value?.id).filter(Boolean);
// Wikidata moved many names to the language-neutral 'mul' label (The Weeknd has no 'en' label at all, 2026-12)
const enLabel = (ent) => ent?.labels?.en?.value || ent?.labels?.mul?.value || '';
const enAliases = (ent) => [...(ent?.aliases?.en || []), ...(ent?.aliases?.mul || [])].map((a) => a.value);

function earliestYear(ent, p) {
  let best = null;
  for (const c of ent?.claims?.[p] || []) {
    if (c.rank === 'deprecated') continue;
    const v = c.mainsnak?.datavalue?.value;
    if (!v?.time || (v.precision ?? 0) < 9) continue; // need at least year precision
    const m = /^([+-])(\d+)-/.exec(v.time);
    if (!m || m[1] === '-') continue;
    const y = +m[2];
    if (best == null || y < best) best = y;
  }
  return best;
}

/** Verify the item: English label matches title and (trusted id hit or performer matches artist). */
async function verify(ctx, song, ent, trusted) {
  if (!ent || ent.missing !== undefined) return false;
  const want = titleKey(song.artist, song.title);
  const labels = [enLabel(ent), ...enAliases(ent)];
  const sitelinkTitle = (ent.sitelinks?.enwiki?.title || '').replace(/\s*\([^)]*\)\s*$/, '');
  if (!labels.some((l) => titleKey(song.artist, l) === want) && titleKey(song.artist, sitelinkTitle) !== want) return false;
  if (trusted) return true;
  const perf = claimIds(ent, 'P175');
  if (!perf.length) return false;
  const pents = await getEntities(ctx, perf, 'labels|aliases|claims');
  const wantA = artistKey(song.artist);
  return perf.some((q) => {
    const p = pents[q];
    if (song.ids?.artistMbid && (p?.claims?.P434 || []).some((c) => c.mainsnak?.datavalue?.value === song.ids.artistMbid)) return true;
    const names = [enLabel(p), ...enAliases(p)];
    return names.some((n) => artistKey(n) === wantA);
  });
}

async function findItem(ctx, song) {
  // 1. by ISRC / MusicBrainz recording id
  const trustedHits = await itemsByCode(ctx, song.isrc?.toUpperCase(), song.ids?.mbid);
  // A hit by recording id is often a bare "recording" item (no sitelinks, no date); then follow
  // P2550 "recording or performance of" / P361 "part of" to the song item (performer-verified), and keep the
  // bare item only as a last resort.
  let fallback = null;
  for (const q of [...new Set(trustedHits)]) {
    const ent = (await getEntities(ctx, [q], 'labels|aliases|claims|sitelinks'))[q];
    if (!(await verify(ctx, song, ent, true))) continue;
    if (Object.keys(ent.sitelinks || {}).some((k) => /wiki$/.test(k) && !NON_WP.has(k))) return { q, ent, via: 'id' };
    for (const pq of [...claimIds(ent, 'P2550'), ...claimIds(ent, 'P361')]) {
      const pent = (await getEntities(ctx, [pq], 'labels|aliases|claims|sitelinks'))[pq];
      if (!(await verify(ctx, song, pent, false))) continue;
      // a parent without any Wikipedia article (Blinding Lights -> Q96264870) is only a fallback: keep searching
      if (Object.keys(pent.sitelinks || {}).some((k) => /wiki$/.test(k) && !NON_WP.has(k))) return { q: pq, ent: pent, via: 'id-parent' };
      fallback ??= { q: pq, ent: pent, via: 'id-parent-bare' };
    }
    fallback ??= { q, ent, via: 'id-bare' };
  }
  // 2. by performer = artist (MusicBrainz artist id P434), label match
  if (song.ids?.artistMbid) {
    const rows = await sparql(ctx, `SELECT DISTINCT ?item ?label WHERE {
      ?artist wdt:P434 ${sparqlStr(song.ids.artistMbid)} . ?item wdt:P175 ?artist .
      ?item rdfs:label ?label . FILTER(LANG(?label) = "en" || LANG(?label) = "mul") }`);
    const want = titleKey(song.artist, song.title);
    const hits = [...new Set(rows.filter((r) => titleKey(song.artist, r.label.value) === want).map((r) => qOf(r.item.value)))];
    if (hits.length) {
      const ents = await getEntities(ctx, hits, 'labels|aliases|claims|sitelinks');
      // several items (e.g. song + a later re-recording single): prefer one typed as song/single, then most sitelinks
      const scored = hits.map((q) => ({ q, ent: ents[q] })).filter((x) => x.ent)
        .map((x) => ({ ...x, typed: claimIds(x.ent, 'P31').some((t) => SONG_TYPES.includes(t)), links: Object.keys(x.ent.sitelinks || {}).length }))
        .sort((a, b) => (b.typed - a.typed) || (b.links - a.links));
      for (const x of scored) {
        if (!(await verify(ctx, song, x.ent, false))) continue;
        if (x.links) return { q: x.q, ent: x.ent, via: 'artist' };
        fallback ??= { q: x.q, ent: x.ent, via: 'artist-bare' };
      }
    }
  }
  // 3. enwiki search, then performer check on the linked item
  const sr = `${song.title} ${song.artist} song`;
  const j = await ctx.fetchJson(`https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(sr)}&srlimit=5&format=json&formatversion=2`, OPTS);
  const want = titleKey(song.artist, song.title);
  const titles = (j?.query?.search || []).map((s) => s.title)
    .filter((t) => titleKey(song.artist, t.replace(/\s*\([^)]*\)\s*$/, '')) === want);
  if (titles.length) {
    const pp = await ctx.fetchJson(`https://en.wikipedia.org/w/api.php?action=query&prop=pageprops&ppprop=wikibase_item&redirects=1&titles=${encodeURIComponent(titles.join('|'))}&format=json&formatversion=2`, OPTS);
    for (const p of pp?.query?.pages || []) {
      const q = p.pageprops?.wikibase_item;
      if (!q) continue;
      const ent = (await getEntities(ctx, [q], 'labels|aliases|claims|sitelinks'))[q];
      if (await verify(ctx, song, ent, false)) return { q, ent, via: 'enwiki-search' };
    }
  }
  return fallback;
}

/** Last 12 complete months, as pageviews timestamps. */
function last12Months(now = new Date()) {
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 0)); // last day of previous month
  const start = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() - 11, 1));
  const f = (d) => d.toISOString().slice(0, 10).replace(/-/g, '') + '00';
  return [f(start), f(end)];
}

async function pageviews12m(ctx, project, title) {
  const [s, e] = last12Months();
  const t = encodeURIComponent(title.replace(/ /g, '_'));
  const j = await ctx.fetchJson(`${PV}/${project}/all-access/user/${t}/monthly/${s}/${e}`, { gapMs: 100 });
  if (!j?.items) return 0;
  return j.items.reduce((a, it) => a + (it.views || 0), 0);
}

/** Pull infobox blocks ({{Infobox song|single ...}}) and their params out of wikitext. */
function infoboxes(wt) {
  const out = [];
  const re = /\{\{\s*Infobox\s+(song|single|musical composition)\b/gi;
  let m;
  while ((m = re.exec(wt))) {
    let i = m.index, depth = 0;
    for (; i < wt.length; i++) {
      if (wt.startsWith('{{', i)) { depth++; i++; } else if (wt.startsWith('}}', i)) { depth--; i++; if (depth === 0) break; }
    }
    const body = wt.slice(m.index + 2, i - 1);
    // split params at top-level pipes
    const params = {};
    let d = 0, cur = '', parts = [];
    for (let k = 0; k < body.length; k++) {
      const two = body.substr(k, 2);
      if (two === '{{' || two === '[[') { d++; cur += two; k++; continue; }
      if (two === '}}' || two === ']]') { d--; cur += two; k++; continue; }
      if (body[k] === '|' && d === 0) { parts.push(cur); cur = ''; continue; }
      cur += body[k];
    }
    parts.push(cur);
    for (const p of parts.slice(1)) {
      const eq = p.indexOf('=');
      if (eq > 0) params[p.slice(0, eq).trim().toLowerCase()] = p.slice(eq + 1).trim();
    }
    out.push(params);
  }
  return out;
}

function cleanWikitext(s) {
  let t = String(s)
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<ref[^>]*\/>/gi, ' ')
    .replace(/<ref[^>]*>[\s\S]*?<\/ref>/gi, ' ');
  // drop cite/footnote templates (repeat for nesting)
  for (let i = 0; i < 4; i++) t = t.replace(/\{\{\s*(cite|citation|efn|sfn|refn|r|ref|harvnb|webarchive|dead link|citation needed|cn|better source)[^{}]*\}\}/gi, ' ');
  return t;
}

function infoboxYear(wt, song, ownRecording) {
  const boxes = infoboxes(wt);
  if (!boxes.length) return null;
  const wantA = artistKey(song.artist);
  const plain = (v) => cleanWikitext(v).replace(/\[\[(?:[^|\]]*\|)?([^\]]*)\]\]/g, '$1').replace(/\{\{[^{}]*\|([^{}|]*)\}\}/g, '$1');
  let box = boxes.find((b) => b.artist && artistKey(plain(b.artist)) === wantA);
  // Covers: the article's first infobox is the ORIGINAL (Dean Martin's "Let It Snow" -> 1945 song). Only use a box
  // that names this artist. A box without an artist field is about the SONG (Jingle Bells 1857, Winter Wonderland
  // 1934) unless the article is this artist's own recording (Wikidata performer = this artist).
  if (!box && ownRecording) box = boxes.find((b) => !b.artist);
  if (!box) return null;
  const rel = box.released ?? box.published ?? null;
  if (!rel) return null;
  const years = [...cleanWikitext(rel).matchAll(/(?<![\d])(1[89]\d\d|20\d\d)(?![\d])/g)].map((x) => +x[1]);
  return years.length ? Math.min(...years) : null;
}

export async function enrich(song, ctx) {
  const hit = await findItem(ctx, song);
  if (!hit) { ctx.log(`no wikidata item for ${song.artist} - ${song.title}`); return { ids: {}, years: [], tags: [], metrics: {} }; }
  const { q, ent } = hit;
  const ids = { qid: q };
  const years = [];
  const tags = [];
  const metrics = {};
  // P577 on an item about a SONG (composition) is the song's date, not this recording's: only trust it when the item's
  // performers are just this artist (one or two performers, one of them matching). Standards list many performers.
  const perf = claimIds(ent, 'P175');
  let ownRecording = hit.via === 'id' || hit.via === 'id-bare';   // found by this recording's ISRC / MusicBrainz id
  if (!ownRecording && perf.length && perf.length <= 2) {
    const pents = await getEntities(ctx, perf, 'labels|aliases');
    const wantA = artistKey(song.artist);
    ownRecording = perf.some((p) => [enLabel(pents[p]), ...enAliases(pents[p])].some((n) => artistKey(n) === wantA));
  }
  const y = earliestYear(ent, 'P577');
  if (y && ownRecording) years.push({ year: y, kind: 'publication', ref: `wd:${q}` });
  else if (y) metrics.wikiSongYear = y;   // kept for the report, not used as the recording year

  const genres = claimIds(ent, 'P136');
  if (genres.length) {
    const gents = await getEntities(ctx, genres, 'labels');
    for (const g of genres) { const l = enLabel(gents[g]); if (l) tags.push(l); }
  }
  const sl = ent.sitelinks || {};
  metrics.wikiLangs = Object.keys(sl).filter((k) => /wiki$/.test(k) && !NON_WP.has(k)).length;

  if (sl.enwiki) {
    ids.enwiki = sl.enwiki.title;
    const j = await ctx.fetchJson(`https://en.wikipedia.org/w/api.php?action=query&prop=revisions&rvprop=content&rvslots=main&redirects=1&titles=${encodeURIComponent(sl.enwiki.title)}&format=json&formatversion=2`, OPTS);
    // A sitelink that redirects into another article (e.g. "Smooth Criminal (Alien Ant Farm song)" -> Michael Jackson's
    // "Smooth Criminal#Alien Ant Farm version") has meaningless pageviews: record them as unknown, not as low.
    if (j?.query?.redirects?.length) metrics.wikiRedirect = 1;
    else metrics.pvEn12m = await pageviews12m(ctx, 'en.wikipedia.org', sl.enwiki.title);
    const wt = j?.query?.pages?.[0]?.revisions?.[0]?.slots?.main?.content;
    const iy = wt ? infoboxYear(wt, song, ownRecording) : null;
    if (iy) years.push({ year: iy, kind: 'infobox', ref: `enwiki:${sl.enwiki.title}` });
  }
  if (sl.huwiki) {
    ids.huwiki = sl.huwiki.title;
    metrics.pvHu12m = await pageviews12m(ctx, 'hu.wikipedia.org', sl.huwiki.title);
  }
  return { ids, years, tags, metrics, matchedVia: hit.via };
}

async function genreItems(ctx, labels) {
  const vals = labels.map((l) => `${sparqlStr(l)}@en`).join(' ');
  const rows = await sparql(ctx, `SELECT DISTINCT ?g WHERE {
    VALUES ?l { ${vals} } ?g rdfs:label|skos:altLabel ?l .
    ?g wdt:P31/wdt:P279* wd:Q188451 . }`);
  return [...new Set(rows.map((r) => qOf(r.g.value)))];
}

export async function collect(genre, ctx) {
  const g = GENRES[genre] || {};
  const [y0, y1] = g.years || [0, 9999];
  const gq = await genreItems(ctx, g.tags || [genre]);
  ctx.log(`genre items for ${genre}: ${gq.join(', ') || 'none'}`);
  if (!gq.length) return { playlists: [], tracks: [] };
  // Step A (SPARQL, ids only): one query that joins labels/performers/sitelink counts timed out (60 s) or hit a
  // Blazegraph StackOverflowError when tested, while the id-only query takes ~1 s. Genre subclasses are expanded
  // first (?sub wdt:P279* genre), then items with P136 = any of them. Big genres (pop: ~50 s) may time out ->
  // fall back to the direct genre only.
  // (adding `?item wikibase:sitelinks ?links ... ORDER BY` also timed out, so ranking happens client-side)
  const build = (sub) => `SELECT DISTINCT ?item WHERE {
        VALUES ?g { ${gq.map((x) => 'wd:' + x).join(' ')} }
        ${sub ? '?sub wdt:P279* ?g . ?item wdt:P136 ?sub .' : '?item wdt:P136 ?g .'}
        VALUES ?type { ${SONG_TYPES.map((x) => 'wd:' + x).join(' ')} }
        ?item wdt:P31 ?type . } LIMIT 3000`;
  let rows;
  try { rows = await sparql(ctx, build(true)); } catch (e) {
    ctx.log(`subclass query failed (${String(e.message).slice(0, 80)}), retrying direct genre only`);
    rows = await sparql(ctx, build(false));
  }
  const qids = [...new Set(rows.map((r) => qOf(r.item.value)))];
  // Step B (action API, 50 per call): labels, performer, ISRC, P577, sitelinks (exact Wikipedia-only count).
  const ents = await getEntities(ctx, qids, 'labels|claims|sitelinks');
  const perfIds = [...new Set(qids.flatMap((q) => claimIds(ents[q], 'P175')))];
  const perfs = await getEntities(ctx, perfIds, 'labels');
  const tracks = [];
  for (const q of qids) {
    const ent = ents[q];
    const title = enLabel(ent);
    if (!title) continue;
    const year = earliestYear(ent, 'P577');
    if (year && (year < y0 || year > y1)) continue;
    const isrc = (ent.claims?.P1243 || []).map((c) => c.mainsnak?.datavalue?.value).find(Boolean) || null;
    tracks.push({
      artist: claimIds(ent, 'P175').map((p) => enLabel(perfs[p])).filter(Boolean).join(' & '),
      title,
      isrc,
      sourceId: q,
      playlistId: null,
      position: null,
      metrics: { wikiLangs: Object.keys(ent.sitelinks || {}).filter((k) => /wiki$/.test(k) && !NON_WP.has(k)).length },
      year,
    });
  }
  tracks.sort((a, b) => b.metrics.wikiLangs - a.metrics.wikiLangs);
  return { playlists: [], tracks: tracks.slice(0, 500) };
}
