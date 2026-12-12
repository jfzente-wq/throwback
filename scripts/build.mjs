// Song database builder (runs in GitHub Actions).
//   node scripts/build.mjs <global|hungary> [years e.g. "1985" or "1959-2025"]
// 1. chart rows from Wikipedia year-end pages  2. release year from each song's own article
// 3. TIDAL track match (client credentials)    4. recognisability signals + score + band
// Verified songs → data/<category>.json, uncertain → data/review.json (with reason).
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import * as cheerio from 'cheerio';
import { api, pageHTML, existing, getJSON, UA } from './wiki.mjs';
import { SOURCES } from './sources.mjs';

const [category = 'global', yearArg = ''] = process.argv.slice(2);
const src = SOURCES[category];
if (!src) throw new Error('unknown category ' + category);
const TIDAL_CLIENT_ID = '0W8VCsfIB0ZSXzvj';
const COUNTRY = 'HU'; // the owner's TIDAL account country: availability is per country
const PER_YEAR = 50;
const log = (...a) => console.log(...a);

// ---------- 1. chart rows ----------
async function chartRows(years) {
  const rows = [];
  for (const y of years) {
    const got = await src.rows(y);
    if (!got) { log(`${y}: no chart page`); continue; }
    rows.push(...got.slice(0, PER_YEAR));
    log(`${y}: ${got.length} rows (${Math.min(got.length, PER_YEAR)} used)`);
  }
  return rows;
}

// ---------- 2. song articles: release year, sitelinks ----------
const yearIn = (s) => { const m = String(s ?? '').match(/\b(19[0-9]{2}|20[0-9]{2})\b/); return m ? +m[1] : null; };
// Infobox "released" field: drop refs, comments and citation templates, then take the earliest year (first release).
const infoboxYear = (s) => {
  const t = String(s ?? '').replace(/<!--[\s\S]*?-->/g, '').replace(/<ref[^>]*\/>/gi, '').replace(/<ref[\s\S]*?(<\/ref>|$)/gi, '').replace(/\{\{\s*(cite|citation|efn|refn|sfn)[^}]*\}\}/gi, '');
  const ys = [...t.matchAll(/\b(19[0-9]{2}|20[0-9]{2})\b/g)].map((m) => +m[1]);
  return ys.length ? Math.min(...ys) : null;
};

function infobox(wikitext) {
  const start = wikitext.search(/\{\{\s*Infobox\s+(song|single|musical composition)/i);
  if (start < 0) return null;
  let depth = 0, i = start;
  for (; i < wikitext.length; i++) {
    if (wikitext.startsWith('{{', i)) { depth++; i++; } else if (wikitext.startsWith('}}', i)) { depth--; i++; if (!depth) break; }
  }
  const box = wikitext.slice(start, i);
  const rel = box.match(/\|\s*(released|release_date|published)\s*=([\s\S]*?)(?=\n\s*\|\s*[a-z_ ]+=|\}\}$|$)/i);
  return { type: box.match(/Infobox\s+([a-z ]+)/i)[1].trim().toLowerCase(), released: rel ? rel[2] : null };
}

async function articleInfo(lang, titles) {
  const info = new Map();
  for (let i = 0; i < titles.length; i += 50) {
    const chunk = titles.slice(i, i + 50);
    const j = await api(lang, { action: 'query', titles: chunk.join('|'), redirects: 1, prop: 'revisions|pageprops', rvprop: 'content', rvslots: 'main', ppprop: 'wikibase_item' });
    const norm = new Map((j.query.normalized ?? []).map((r) => [r.from, r.to]));
    const redir = new Map((j.query.redirects ?? []).map((r) => [r.from, { to: r.to, frag: r.tofragment }]));
    const pages = new Map(j.query.pages.map((p) => [p.title, p]));
    for (const t of chunk) {
      const n = norm.get(t) ?? t, r = redir.get(n), final = r?.to ?? n, p = pages.get(final);
      if (!p || p.missing) { info.set(t, null); continue; }
      const text = p.revisions?.[0]?.slots?.main?.content ?? '';
      info.set(t, { title: final, redirectFragment: r?.frag ?? null, qid: p.pageprops?.wikibase_item ?? null, box: infobox(text) });
    }
  }
  // Wikidata: publication date (P577) and number of Wikipedia editions
  const qids = [...new Set([...info.values()].filter(Boolean).map((x) => x.qid).filter(Boolean))];
  const wd = new Map();
  for (let i = 0; i < qids.length; i += 50) {
    const u = `https://www.wikidata.org/w/api.php?action=wbgetentities&format=json&props=sitelinks|claims&ids=${qids.slice(i, i + 50).join('|')}`;
    const j = await getJSON(u);
    for (const [q, e] of Object.entries(j.entities ?? {})) {
      const sl = Object.keys(e.sitelinks ?? {}).filter((k) => /wiki$/.test(k) && !/^(commons|species|meta|wikidata|mediawiki|sources|outreach)wiki$/.test(k));
      const years = (e.claims?.P577 ?? []).map((c) => yearIn(c.mainsnak?.datavalue?.value?.time)).filter(Boolean);
      wd.set(q, { langs: sl.length, huTitle: e.sitelinks?.huwiki?.title ?? null, enTitle: e.sitelinks?.enwiki?.title ?? null, wdYear: years.length ? Math.min(...years) : null });
    }
  }
  for (const v of info.values()) if (v) Object.assign(v, wd.get(v.qid) ?? { langs: 1, wdYear: null });
  return info;
}

// ---------- 3. TIDAL ----------
let tidalToken = null;
async function tidal(path, params) {
  if (!tidalToken) {
    const secret = process.env.TIDAL_CLIENT_SECRET;
    if (!secret) throw new Error('TIDAL_CLIENT_SECRET missing');
    const r = await fetch('https://auth.tidal.com/v1/oauth2/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Authorization: 'Basic ' + Buffer.from(`${TIDAL_CLIENT_ID}:${secret}`).toString('base64') },
      body: 'grant_type=client_credentials',
    });
    if (!r.ok) throw new Error('TIDAL token ' + r.status + ' ' + (await r.text()));
    tidalToken = (await r.json()).access_token;
  }
  const u = new URL('https://openapi.tidal.com/v2' + path);
  for (const [k, v] of Object.entries(params)) for (const x of [].concat(v)) u.searchParams.append(k, x);
  return getJSON(u, 8, { Authorization: 'Bearer ' + tidalToken, Accept: 'application/vnd.api+json' });
}
const norm = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/&/g, ' and ').replace(/\(.*?\)|\[.*?\]/g, ' ').replace(/\b(feat|ft|featuring|with|x)\b.*$/, ' ')
  .replace(/[^a-z0-9]+/g, ' ').trim();
const isoSec = (d) => { const m = /PT(?:(\d+)H)?(?:(\d+)M)?(?:([\d.]+)S)?/.exec(d || ''); return m ? (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0) : 0; };

async function tidalMatch(song) {
  const s = await tidal('/searchResults', { 'filter[query]': `${song.a} ${song.t}`, countryCode: COUNTRY, explicitFilter: 'INCLUDE', include: 'tracks' });
  const ids = (s?.data?.[0]?.relationships?.tracks?.data ?? []).map((x) => x.id).slice(0, 10);
  const inc = new Map((s?.included ?? []).filter((x) => x.type === 'tracks').map((x) => [x.id, x.attributes ?? {}]));
  const nt = norm(song.t), na = norm(song.a.split(/,| and | featuring | feat\. /i)[0]);
  const cands = ids.filter((id) => { const t = norm(inc.get(id)?.title ?? ''); return t && (t === nt || t.startsWith(nt) || nt.startsWith(t)); }).slice(0, 5);
  const ok = [];
  for (const id of cands) {
    const d = await tidal(`/tracks/${id}`, { include: ['artists', 'albums'], countryCode: COUNTRY });
    if (!d) continue;
    const names = (d.included ?? []).filter((x) => x.type === 'artists').map((x) => norm(x.attributes?.name ?? ''));
    if (!names.some((n) => n && (na.includes(n) || n.includes(na)))) continue;
    const alb = (d.included ?? []).find((x) => x.type === 'albums')?.attributes ?? {};
    const a = d.data.attributes;
    ok.push({ tid: id, isrc: a.isrc, dur: Math.round(isoSec(a.duration)), version: a.version || '', albumYear: yearIn(alb.releaseDate), album: alb.title });
  }
  if (!ok.length) return null;
  // Prefer the original: no "live/remix" version, album from the release year, else the earliest album.
  ok.sort((x, y) => (!!x.version - !!y.version) || (Math.abs((x.albumYear ?? 3000) - song.y) - Math.abs((y.albumYear ?? 3000) - song.y)));
  return ok[0];
}

// ---------- 4. signals ----------
const ymd = (d) => d.toISOString().slice(0, 10).replace(/-/g, '');
async function pageviews(project, title) {
  if (!title) return 0;
  const end = new Date(); end.setUTCDate(0); // last day of previous month
  const start = new Date(Date.UTC(end.getUTCFullYear() - 1, end.getUTCMonth() + 1, 1));
  const u = `https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/${project}/all-access/user/${encodeURIComponent(title.replace(/ /g, '_'))}/monthly/${ymd(start)}/${ymd(end)}`;
  const j = await getJSON(u);
  return (j?.items ?? []).reduce((n, x) => n + x.views, 0);
}
async function lastfm(artist, track) {
  const key = process.env.LASTFM_API_KEY;
  if (!key) return null;
  const u = `https://ws.audioscrobbler.com/2.0/?method=track.getInfo&format=json&autocorrect=1&api_key=${key}&artist=${encodeURIComponent(artist)}&track=${encodeURIComponent(track)}`;
  try { const j = await getJSON(u); return j?.track ? +j.track.listeners || 0 : 0; } catch { return null; }
}

// ---------- scoring (over the whole category file) ----------
const W = { pv: 0.35, lfm: 0.35, langs: 0.2, rank: 0.1 };
function score(songs) {
  const groups = new Map();
  for (const s of songs) { const k = Math.floor(s.y / 10) * 10; (groups.get(k) ?? groups.set(k, []).get(k)).push(s); }
  for (const g of groups.values()) {
    const pct = (key, val) => {
      const vals = g.map(val).filter((v) => v != null).sort((a, b) => a - b);
      for (const s of g) {
        const v = val(s);
        if (v == null || vals.length < 2) { s.bd[key] = null; continue; }
        const lo = vals.findIndex((x) => x >= v), hi = vals.length - 1 - [...vals].reverse().findIndex((x) => x <= v);
        s.bd[key] = +(((lo + hi) / 2) / (vals.length - 1)).toFixed(3);
      }
    };
    for (const s of g) s.bd = {};
    pct('pv', (s) => Math.log10(1 + (s.pv ?? 0)));
    pct('lfm', (s) => (s.lfm == null ? null : Math.log10(1 + s.lfm)));
    pct('langs', (s) => s.langs ?? 1);
    pct('rank', (s) => -s.cr);
    for (const s of g) {
      let sum = 0, w = 0;
      for (const [k, wt] of Object.entries(W)) if (s.bd[k] != null) { sum += wt * s.bd[k]; w += wt; }
      s.score = w ? +(sum / w).toFixed(3) : 0;
    }
  }
  const byYear = new Map();
  for (const s of songs) (byYear.get(s.y) ?? byYear.set(s.y, []).get(s.y)).push(s);
  for (const list of byYear.values()) {
    list.sort((a, b) => b.score - a.score);
    list.forEach((s, i) => { s.band = i < 10 ? 'easy' : i < 25 ? 'normal' : 'hard'; });
  }
}

// ---------- main ----------
function parseYears(arg, covered) {
  if (!arg) return covered;
  const [a, b] = arg.split('-').map(Number);
  return covered.filter((y) => y >= a && y <= (b || a));
}

const years = parseYears(yearArg, await src.years());
log(`Category ${category}, years: ${years[0]}–${years.at(-1)} (${years.length})`);
const rows = await chartRows(years);

// group rows by song article (a song can chart in two years; keep the best rank / first chart year)
const review = [];
const bySong = new Map();
for (const r of rows) {
  if (!r.article) { review.push({ ...r, reason: r.problem || 'no Wikipedia article linked for this song' }); continue; }
  const k = r.article;
  const cur = bySong.get(k);
  bySong.set(k, cur ? { ...cur, chartYear: Math.min(r.chartYear, cur.chartYear), rank: Math.min(r.rank, cur.rank) } : r);
}
const info = await articleInfo(src.lang, [...bySong.keys()]);

const verified = [];
for (const [k, r] of bySong) {
  const ai = info.get(k);
  const base = { a: r.artist, t: r.title, cy: r.chartYear, cr: r.rank, wiki: ai?.title ?? k };
  if (!ai) { review.push({ ...base, reason: 'linked article does not exist' }); continue; }
  if (!ai.box) { review.push({ ...base, reason: ai.redirectFragment ? `song link redirects to a section (${ai.title}#${ai.redirectFragment}), no song infobox` : 'article has no song/single infobox' }); continue; }
  const yi = infoboxYear(ai.box.released), yw = ai.wdYear;
  // A 1-year gap is usually Wikidata holding the album date: trust the song infobox (single release).
  if (yi && yw && Math.abs(yi - yw) > 1) { review.push({ ...base, yInfobox: yi, yWikidata: yw, reason: `release year conflict: infobox ${yi}, Wikidata ${yw}` }); continue; }
  const y = yi ?? yw;
  if (!y) { review.push({ ...base, reason: 'no release year in article or Wikidata' }); continue; }
  if (y > r.chartYear) { review.push({ ...base, y, reason: `release year ${y} is after chart year ${r.chartYear}` }); continue; }
  if (r.chartYear - y > 2) { review.push({ ...base, y, reason: `released ${y} but charted ${r.chartYear}: cover version or re-release? (article may be about the original)` }); continue; }
  verified.push({ ...base, y, langs: ai.langs ?? 1, huWiki: ai.huTitle ?? null, enWiki: ai.enTitle ?? (src.lang === 'en' ? ai.title : null) });
}
log(`Articles checked: ${verified.length} verified so far, ${review.length} to review`);

// TIDAL + signals
const final = [];
const haveTidal = !!process.env.TIDAL_CLIENT_SECRET;
if (!haveTidal) log('WARNING: TIDAL_CLIENT_SECRET not set → songs cannot be verified on TIDAL; all go to review');
for (const s of verified) {
  let m = null;
  if (haveTidal) { try { m = await tidalMatch(s); } catch (e) { log('TIDAL error', s.a, s.t, e.message); } }
  if (!m) { review.push({ ...s, reason: haveTidal ? 'not found on TIDAL (title + artist match)' : 'TIDAL check skipped (no client secret)' }); continue; }
  const pvTitle = category === 'hungary' ? s.huWiki : s.enWiki;
  const [pv, lfm] = await Promise.all([pageviews(category === 'hungary' ? 'hu.wikipedia' : 'en.wikipedia', pvTitle), lastfm(s.a, s.t)]);
  final.push({ ...s, tid: m.tid, isrc: m.isrc, dur: m.dur, st: Math.round(Math.min(60, Math.max(15, m.dur * 0.3))), tidalAlbum: m.album, pv, lfm });
}

// merge into the category file (keep other years), re-score everything
mkdirSync('data', { recursive: true });
const file = `data/${category}.json`;
const old = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')).songs : [];
const songs = [...old.filter((s) => !years.includes(s.cy)), ...final];
score(songs);
songs.sort((a, b) => a.y - b.y || b.score - a.score);
writeFileSync(file, JSON.stringify({ category, generated: new Date().toISOString(), country: COUNTRY, weights: W, songs }, null, 0).replace(/\},\{/g, '},\n{'));

const rv = existsSync('data/review.json') ? JSON.parse(readFileSync('data/review.json', 'utf8')) : {};
rv[category] = [...(rv[category] ?? []).filter((s) => !years.includes(s.cy ?? s.chartYear)), ...review];
writeFileSync('data/review.json', JSON.stringify(rv, null, 1));
if (!existsSync('data/blocklist.json')) writeFileSync('data/blocklist.json', '[]\n');

// human-readable report
const yrs = [...new Set(songs.map((s) => s.y))].sort();
let md = `# ${category} — build report\n\nGenerated ${new Date().toISOString()} · Last.fm: ${process.env.LASTFM_API_KEY ? 'yes' : 'NO KEY'} · TIDAL: ${haveTidal ? 'yes' : 'NO SECRET'}\n\n`;
md += `This run: chart years ${years[0]}–${years.at(-1)}, ${rows.length} chart rows → ${final.length} verified, ${review.length} to review.\n\n`;
md += `Review reasons:\n${Object.entries(review.reduce((m, r) => ((m[r.reason.replace(/\d{4}/g, 'YYYY').replace(/\(.*\)/, '(…)')] = (m[r.reason.replace(/\d{4}/g, 'YYYY').replace(/\(.*\)/, '(…)')] || 0) + 1), m), {})).map(([k, v]) => `- ${v} × ${k}`).join('\n')}\n\n`;
for (const y of yrs.filter((y) => years.includes(y) || years.length <= 3)) {
  md += `## Release year ${y}\n\n| # | Song | Score | Band | Views 12 mo | Last.fm listeners | Wikipedias | Chart rank | pct views/lfm/langs/rank |\n|---|---|---|---|---|---|---|---|---|\n`;
  songs.filter((s) => s.y === y).forEach((s, i) => {
    md += `| ${i + 1} | ${s.a} – ${s.t} | ${s.score} | ${s.band} | ${s.pv} | ${s.lfm ?? '–'} | ${s.langs} | ${s.cr} (${s.cy}) | ${['pv', 'lfm', 'langs', 'rank'].map((k) => s.bd[k] ?? '–').join(' / ')} |\n`;
  });
  md += '\n';
}
writeFileSync(`data/report-${category}.md`, md);
log(md.slice(0, 3000));
