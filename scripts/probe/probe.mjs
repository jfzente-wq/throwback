// Source probe: ask every source about one genre, merge into songs, enrich the top ones, report.
//   node scripts/probe/probe.mjs <genre> [--top 120] [--sources deezer,tidal,...]
// Writes probe-out/<genre>/ (full data, uploaded as an Actions artifact) and data/probe/report-<genre>.md (committed).
// The pipeline steps live in lib.mjs (shared with the full database run, scripts/db/run.mjs).
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { GENRES } from './genres.mjs';
import { stayAwake } from './stayawake.mjs';
import { loadAdapters, newStats, collectAll, mergeTracks, onePerSongByTitle, onePerSongByWork, pickSongs, enrichSong, ser } from './lib.mjs';
export { yearVerdict } from './lib.mjs';

const args = process.argv.slice(2);
const genreId = args[0];
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const TOP = +opt('top', 120);
const only = opt('sources', '') ? opt('sources').split(',') : null;
const genre = GENRES[genreId];
if (!genre) { console.error('unknown genre', genreId, 'choose from', Object.keys(GENRES).join(', ')); process.exit(1); }

stayAwake(); // the PC must not sleep mid-run (Windows only, ends with this process)
const adapters = await loadAdapters(only);
const stats = newStats(adapters);
const t0 = Date.now();
const secs = (t) => ((Date.now() - t) / 1000).toFixed(0) + ' s';

const raw = await collectAll(genreId, genre, adapters, stats);
const { songs, ranked: all } = mergeTracks(raw);
let ranked = all;
console.log(`merged ${songs.size} songs from ${Object.keys(raw).length} sources in ${secs(t0)}`);
const merged = [];
if (genre.onePerSong) { ranked = onePerSongByTitle(ranked, merged); console.log(`one version per song: ${songs.size} -> ${ranked.length}`); }
let pick = pickSongs(ranked, genre, TOP);
for (const s of pick) await enrichSong(s, adapters, genre, stats);
if (genre.onePerSong) pick = onePerSongByWork(pick, merged);

// ---------- write output + report ----------
const outDir = join('probe-out', genreId);
mkdirSync(outDir, { recursive: true });
mkdirSync('data/probe', { recursive: true });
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
