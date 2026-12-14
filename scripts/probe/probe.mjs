// Source probe: ask every source about one genre, merge into songs, enrich the top ones, report.
//   node scripts/probe/probe.mjs <genre> [--top 120] [--sources deezer,tidal,...]
// Writes probe-out/<genre>/ (full data, uploaded as an Actions artifact) and data/probe/report-<genre>.md (committed).
import { readdirSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { GENRES, decadesOf } from './genres.mjs';
import { makeCtx, normKey, cleanTitle } from './common.mjs';
import { stayAwake } from './stayawake.mjs';

const args = process.argv.slice(2);
const genreId = args[0];
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const TOP = +opt('top', 120);
const only = opt('sources', '') ? opt('sources').split(',') : null;
const genre = GENRES[genreId];
if (!genre) { console.error('unknown genre', genreId, 'choose from', Object.keys(GENRES).join(', ')); process.exit(1); }

stayAwake(); // the PC must not sleep mid-run (Windows only, ends with this process)
const here = dirname(fileURLToPath(import.meta.url));
// enrich order matters: later sources use ids found by earlier ones (ISRC -> MBID -> Wikidata ...)
const ORDER = ['tidal', 'deezer', 'musicbrainz', 'listenbrainz', 'wiki', 'apple', 'youtube'];
const NO_COLLECT = new Set(['musicbrainz']);
const adapters = [];
for (const f of readdirSync(join(here, 'sources')).filter((f) => f.endsWith('.mjs'))) {
  const m = await import(pathToFileURL(join(here, 'sources', f)).href);
  if (only && !only.includes(m.name)) continue;
  const missing = (m.needs ?? []).filter((k) => !process.env[k]);
  adapters.push({ ...m, missing });
}
adapters.sort((a, b) => ORDER.indexOf(a.name) - ORDER.indexOf(b.name));
const stats = {};
const t0 = Date.now();
const secs = (t) => ((Date.now() - t) / 1000).toFixed(0) + ' s';

// ---------- 1. collect ----------
const raw = {};
for (const a of adapters) {
  stats[a.name] = { missing: a.missing, collect: null, enrich: { tried: 0, found: 0, errors: 0, firstErrors: [] } };
  // MusicBrainz tag search added only obscure songs in the nu-metal test (3 of the top 120): used for years only.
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

// ---------- 2. merge into songs ----------
const songs = new Map(); // key -> song
const isrcKey = new Map();
for (const [src, r] of Object.entries(raw)) {
  const nPl = Math.max(1, r.playlists?.length ?? 0);
  const plDecade = new Map((r.playlists ?? []).filter((p) => p.decade).map((p) => [String(p.id), p.decade]));
  for (const t of r.tracks ?? []) {
    let k = (t.isrc && isrcKey.get(t.isrc)) || normKey(t.artist, t.title);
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
// genre agreement: share of each source's playlists containing the song, summed over sources (0..#sources)
for (const s of songs.values()) {
  s.sourceCount = Object.keys(s.bySource).length;
  // playlist sources: share of that source's playlists containing the song; tag sources (MusicBrainz/Wikidata, no playlists): small fixed vote
  s.genreAgree = +Object.values(s.bySource).reduce((n, b) => n + (b.playlists.size ? b.playlists.size / b.nPl : 0.05), 0).toFixed(3);
  s.isrc = Object.entries(s.isrcs).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}
let ranked = [...songs.values()].sort((a, b) => b.genreAgree - a.genreAgree || b.sourceCount - a.sourceCount);
console.log(`merged ${songs.size} songs from ${Object.keys(raw).length} sources in ${secs(t0)}`);

// Collect-time popularity, to pick the most popular version of a song (onePerSong) before anything is enriched.
const collectPop = (s) => s.genreAgree * 2 + (s.metrics.deezerRank ?? 0) / 1e6 + (s.metrics.tidalPopularity ?? 0);
const titleOnly = (s) => normKey('x', s.title).split('|')[1];
const merged = [];   // [{ kept, dropped, via }] for the report
if (genre.onePerSong) {
  // pass 1 (before enrich): same cleaned title = same song; keep the most popular version. Pass 2 after enrich
  // checks the survivors against MusicBrainz's song (work) id.
  const best = new Map();
  for (const s of ranked) {
    const k = titleOnly(s);
    const cur = best.get(k);
    if (!cur) { best.set(k, s); continue; }
    const [keep, drop] = collectPop(s) > collectPop(cur) ? [s, cur] : [cur, s];
    best.set(k, keep);
    (keep.versions ??= []).push(`${drop.artist}`, ...(drop.versions ?? []));
    merged.push({ kept: keep, dropped: drop, via: 'title' });
  }
  ranked = ranked.filter((s) => best.get(titleOnly(s)) === s);
  console.log(`one version per song: ${songs.size} -> ${ranked.length}`);
}

// Which songs to enrich. Decade genres: an equal share per decade (by the songs' decade hints), the rest by
// overall agreement; otherwise pop is all 2019-2025 because the biggest pop playlists are current hits.
let pick = ranked.slice(0, TOP);
if (genre.decades) {
  const decs = decadesOf(genre);
  const per = Math.floor((TOP * 0.8) / decs.length);
  const topDecade = (s) => +Object.entries(s.decadeHints ?? {}).sort((a, b) => b[1] - a[1])[0]?.[0] || null;
  const chosen = new Set();
  for (const d of decs) ranked.filter((s) => topDecade(s) === d).slice(0, per).forEach((s) => chosen.add(s));
  for (const s of ranked) { if (chosen.size >= TOP) break; chosen.add(s); }
  pick = ranked.filter((s) => chosen.has(s));
  console.log(`decade quota ${per} x ${decs.length}: ${decs.map((d) => d + ':' + pick.filter((s) => topDecade(s) === d).length).join(' ')}`);
}

// ---------- 3. enrich the picked songs ----------
for (const s of pick) {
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
      if (st.firstErrors.length < 3) st.firstErrors.push(`${s.artist} - ${s.title}: ${err.message}`);
    } finally { st.ms = (st.ms ?? 0) + Date.now() - te; }
  }
  s.year = yearVerdict(s);
}

// onePerSong pass 2: survivors that MusicBrainz says perform the same song (work) -> keep the most popular.
const fullPop = (s) => collectPop(s) + Math.log10(1 + (s.metrics.lbListens ?? 0)) / 7;
if (genre.onePerSong) {
  const byWork = new Map();
  for (const s of pick) {
    const w = s.ids.mbWork; if (!w) continue;
    const cur = byWork.get(w);
    if (!cur) { byWork.set(w, s); continue; }
    const [keep, drop] = fullPop(s) > fullPop(cur) ? [s, cur] : [cur, s];
    byWork.set(w, keep);
    (keep.versions ??= []).push(drop.artist);
    merged.push({ kept: keep, dropped: drop, via: 'MusicBrainz work' });
    drop.droppedAsVersionOf = keep.key;
  }
  pick = pick.filter((s) => !s.droppedAsVersionOf);
}

// Release year rule (owner, 2026-12-14): the FIRST PUBLIC RELEASE of the exact recording that plays.
// MusicBrainz gives the recording's first release; Wikidata/Wikipedia usually give the single date.
//  - all agree                                  -> verified
//  - MusicBrainz exactly 1 year earlier         -> verified with MB year (album came out before the single)
//  - MB + one other agree, third 1 year later   -> verified with MB year
//  - MusicBrainz 2+ years earlier               -> review (e.g. Seether "Broken": 2002 original, 2004 duet re-recording)
//  - MusicBrainz later than the others          -> review (the played recording may be a later re-recording)
//  - anything else                              -> review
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

// ---------- 4. write output + report ----------
const outDir = join('probe-out', genreId);
mkdirSync(outDir, { recursive: true });
mkdirSync('data/probe', { recursive: true });
const ser = (s) => ({ ...s, bySource: Object.fromEntries(Object.entries(s.bySource).map(([k, b]) => [k, { ...b, playlists: [...b.playlists] }])) });
writeFileSync(join(outDir, 'songs.json'), JSON.stringify(ranked.map(ser), null, 1));
writeFileSync(join(outDir, 'playlists.json'), JSON.stringify(Object.fromEntries(Object.entries(raw).map(([k, r]) => [k, r.playlists ?? []])), null, 1));

const top = pick;
const fmt = (v) => (v == null || v === -Infinity ? '–' : typeof v === 'number' && v >= 1e4 ? (v / 1e6 >= 1 ? (v / 1e6).toFixed(1) + 'M' : Math.round(v / 1e3) + 'k') : v);
let md = `# Probe: ${genre.label}\n\nGenerated ${new Date().toISOString()} · ${songs.size} songs merged · top ${top.length} enriched · total ${secs(t0)} · ran on ${process.env.GITHUB_ACTIONS ? 'GitHub Actions' : 'PC'}\n\n## Sources\n\n| Source | Collect | Playlists | Tracks | Enrich found / tried | Enrich time (per song) | Errors |\n|---|---|---|---|---|---|---|\n`;
for (const [n, st] of Object.entries(stats)) {
  const c = st.collect;
  md += `| ${n} | ${st.missing.length ? 'skipped (no ' + st.missing.join(', ') + ')' : c ? (c.error ? 'FAILED: ' + c.error.slice(0, 80) : c.time) : 'n/a'} | ${c?.playlists ?? '–'} | ${c?.tracks ?? '–'} | ${st.enrich.found} / ${st.enrich.tried} | ${st.enrich.tried ? Math.round((st.enrich.ms ?? 0) / 1000) + ' s (' + ((st.enrich.ms ?? 0) / st.enrich.tried / 1000).toFixed(1) + ' s)' : '–'} | ${st.enrich.errors}${st.enrich.firstErrors.length ? ': ' + st.enrich.firstErrors[0].slice(0, 100) : ''} |\n`;
}
md += `\n## How much the sources agree (top ${top.length})\n\n`;
for (const n of Object.keys(raw)) md += `- ${n}: in ${top.filter((s) => s.bySource[n]).length} of the top ${top.length}\n`;
const yv = top.reduce((m, s) => ((m[s.year?.status ?? 'none'] = (m[s.year?.status ?? 'none'] ?? 0) + 1), m), {});
md += `\nRelease year: ${Object.entries(yv).map(([k, v]) => `${v} ${k}`).join(', ')}. Review reasons: ${Object.entries(top.filter((s) => s.year?.status === 'review').reduce((m, s) => ((m[s.year.reason] = (m[s.year.reason] ?? 0) + 1), m), {})).map(([k, v]) => `${v} × ${k}`).join(', ') || 'none'}\n`;
md += `\n## Top ${Math.min(60, top.length)} by genre agreement\n\n| # | Song | Year | Year evidence (MB / WD / WP) | Sources | Agree | TIDAL pop | Deezer rank | LB listens | YT views | WP views | Langs |\n|---|---|---|---|---|---|---|---|---|---|---|---|\n`;
top.slice(0, 60).forEach((s, i) => {
  const y = s.year ?? {};
  md += `| ${i + 1} | ${s.artist} – ${s.title} | ${y.status === 'verified' ? y.year : '⚠ ' + (y.reason ?? '')} | ${y.by?.['first-release'] ?? '–'} / ${y.by?.publication ?? '–'} / ${y.by?.infobox ?? '–'} | ${Object.keys(s.bySource).join(', ')} | ${s.genreAgree} | ${s.metrics.tidalPopularity != null ? s.metrics.tidalPopularity.toFixed(2) : '–'} | ${fmt(s.metrics.deezerRank)} | ${fmt(s.metrics.lbListens)} | ${fmt(s.metrics.youtubeViews)} | ${fmt(s.metrics.pvEn12m)} | ${fmt(s.metrics.wikiLangs)} |\n`;
});
// per decade, by the card year (verified) or, if not verified, the decade hint
const decOf = (s) => (s.year?.status === 'verified' ? Math.floor(s.year.year / 10) * 10 : +Object.entries(s.decadeHints ?? {}).sort((a, b) => b[1] - a[1])[0]?.[0] || null);
const decList = [...new Set(top.map(decOf))].sort((a, b) => (a ?? 9999) - (b ?? 9999));
md += `\n## Per decade (${top.length} songs)\n\n| Decade | Songs | Verified | Top songs |\n|---|---|---|---|\n`;
for (const d of decList) {
  const inD = top.filter((s) => decOf(s) === d);
  md += `| ${d ? d + 's' : 'unknown'} | ${inD.length} | ${inD.filter((s) => s.year?.status === 'verified').length} | ${inD.slice(0, 8).map((s) => `${s.artist} – ${s.title}`).join('; ')} |\n`;
}
if (merged.length) {
  md += `\n## One version per song: ${merged.length} versions dropped\n\n| Kept | Dropped | Matched by |\n|---|---|---|\n`;
  for (const m of merged.filter((m) => pick.includes(m.kept)).slice(0, 80)) md += `| ${m.kept.artist} – ${m.kept.title} | ${m.dropped.artist} – ${m.dropped.title} | ${m.via} |\n`;
}
for (const n of Object.keys(raw)) {
  const mine = ranked.filter((s) => s.bySource[n]).sort((a, b) => b.bySource[n].playlists.size - a.bySource[n].playlists.size || b.bySource[n].hits - a.bySource[n].hits).slice(0, 30);
  md += `\n### Top 30 in ${n} alone\n\n${mine.map((s, i) => `${i + 1}. ${s.artist} – ${s.title} (${s.bySource[n].playlists.size || s.bySource[n].hits})`).join('\n')}\n`;
}
writeFileSync(`data/probe/report-${genreId}.md`, md);
console.log(md.slice(0, 4000));
