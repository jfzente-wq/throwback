// Gemini as a helper for the song database (runs on the PC only: it talks to the Antigravity app, no key needed).
// Gemini suggests, the sources decide: nothing Gemini says about a year ever becomes a card year.
//
//   node scripts/db/gemini.mjs genres [--out file]
//       Ideas for genres the game does not have yet (JSON on screen or in a file). A person adds the good ones to genres.mjs.
//   node scripts/db/gemini.mjs songs <genre,...|later> [--n 100] [--jobs 3]
//       Well-known songs per genre, half the genre's years per question. Each one must exist on Deezer under that artist and
//       title; what is found goes to data/db/candidates/suggested.json, then the normal enrich + build.
//       In the build a suggested song also needs a genre tag that fits (when the song has genre tags at all).
//   node scripts/db/gemini.mjs years [--genres a,b|later] [--jobs 3]
//       Blind check after a build: asks Gemini for the release year of every playable song of these genres without showing
//       ours -> data/db/gemini-years.json. The next build keeps new songs out when the two are 3+ years apart.
//   node scripts/db/gemini.mjs proof [--genres later] [--max 400] [--jobs 3]
//       Songs with one year source or a year in doubt: Gemini looks for a web page that names the year and copies the
//       sentence. This script opens the page itself and only keeps quotes that are really there and contain the year
//       -> confirm.json (second source) or first-release.json (year in doubt).
// Every answer is kept in .cache/gemini, so a run that stops can be started again without asking twice.
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { GENRES } from '../probe/genres.mjs';
import { stayAwake } from '../probe/stayawake.mjs';
import { cleanTitle,fetchJson, fetchText, normKey, sameName, UNWANTED } from '../probe/common.mjs';

const DB = process.env.DB_DIR || 'data/db';
const ASK = process.env.GEMINI_ASK || join(homedir(), '.claude', 'gemini', 'ask-gemini.ps1');
const BRAIN = join(homedir(), '.gemini', 'antigravity', 'brain');
const CACHE = join('.cache', 'gemini');
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const MODEL = opt('model', 'gemini-4-neon-medium');
const JOBS = +opt('jobs', 3);
const readJson = (f, d) => { try { return JSON.parse(readFileSync(f, 'utf8')); } catch { return d; } };
const writeJson = (f, o) => writeFileSync(f, JSON.stringify(o, null, 1) + '\n');
const genreList = (v) => (v === 'later' ? Object.keys(GENRES).filter((g) => GENRES[g].later) : String(v || '').split(',').filter(Boolean));
const NO_TOOLS = 'Do not use tools and do not touch any file, answer from your knowledge only. ';

// ------------------------------------------------------------------ asking
// Weekly Gemini quota used up: the app never answers, its log says "Individual quota reached ... Resets in 112h54m54s". Until
// then only answers from the cache count (each question would otherwise wait 15 minutes for nothing).
const QUOTA = join(CACHE, 'quota-until.txt');
const APP_LOG = join(process.env.APPDATA ?? '', 'Antigravity', 'logs', 'language_server.log');
function quotaEmpty(since = null) {
  if (since) {
    try {
      const last = readFileSync(APP_LOG, 'utf8').split('\n').filter((l) => l.includes('Individual quota reached')).at(-1);
      const at = /E(\d\d)(\d\d) (\d\d):(\d\d):(\d\d)/.exec(last ?? ''), m = /Resets in (?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?/.exec(last ?? '');
      const when = at && new Date(new Date().getFullYear(), at[1] - 1, +at[2], +at[3], +at[4], +at[5]).getTime();
      if (m && when >= since - 1000) writeFileSync(QUOTA, new Date(when + ((+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0)) * 1000).toISOString());
    } catch { /* no log */ }
  }
  try { return new Date(readFileSync(QUOTA, 'utf8').trim()) > new Date(); } catch { return false; }
}
/** One question, answered with a JSON array. The short transcript cuts long answers, the full one does not. */
async function ask(prompt, title, { timeout = 900 } = {}) {
  mkdirSync(CACHE, { recursive: true });
  const id = createHash('sha1').update(MODEL + prompt).digest('hex');
  const hit = join(CACHE, id + '.json');
  if (existsSync(hit)) return JSON.parse(readFileSync(hit, 'utf8'));
  if (quotaEmpty()) return null;
  const file = join(tmpdir(), `throwback-gemini-${id}.txt`);
  writeFileSync(file, prompt);
  for (let i = 1; i <= 3; i++) {
    const asked = Date.now();
    const out = await new Promise((done) => {
      let o = '';
      const p = spawn('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', ASK, '-PromptFile', file, '-Model', MODEL, '-TimeoutSec', String(timeout), '-StuckSec', '300', '-Title', title]);
      p.stdout.on('data', (d) => { o += d; }); p.stderr.on('data', (d) => { o += d; }); p.on('close', () => done(o));
    });
    const conv = /conversation ([0-9a-f-]{36})/.exec(out)?.[1];
    try {
      const steps = readFileSync(join(BRAIN, conv, '.system_generated', 'logs', 'transcript_full.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
      const text = steps.filter((s) => s.source === 'MODEL' && s.type === 'PLANNER_RESPONSE').map((s) => s.content ?? '').filter((c) => c.includes('[')).at(-1);
      const v = JSON.parse(text.slice(text.indexOf('['), text.lastIndexOf(']') + 1));
      if (!Array.isArray(v) || !v.length) throw new Error('empty answer');
      writeFileSync(hit, JSON.stringify(v));
      return v;
    } catch (e) { console.log(`[${title}] try ${i} failed: ${e.message.slice(0, 120)} | ${out.trim().slice(-160)}`); if (quotaEmpty(asked)) { console.log('Gemini quota used up until', readFileSync(QUOTA, 'utf8')); return null; } }
  }
  return null; // reported by the caller, the rest goes on
}
async function pool(items, n, fn) {
  const todo = [...items.entries()], out = [];
  await Promise.all(Array.from({ length: n }, async () => { for (let x; (x = todo.shift());) out[x[0]] = await fn(x[1]); }));
  return out;
}
const chunks = (a, n) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));

// ------------------------------------------------------------------ genres
async function genres() {
  const have = Object.entries(GENRES).map(([k, g]) => `${k} (${g.label}${g.parent ? ', under ' + g.parent : ''})`).join('; ');
  const v = await ask(`${NO_TOOLS}You help a music timeline party game (like Hitster) of Hungarian friends: players hear 30 seconds and place the song by release year. Genres it has: ${have}. Propose 10 to 20 genres or subgenres it does not have yet, each with at least 80 well-known recordings on streaming services. No classical music. Answer with ONLY a JSON array: [{"id":"kebab-case","label":"max 28 characters","parent":"existing id or null","years":[first,last],"queries":["6 playlist search texts"],"tags":["MusicBrainz / Wikidata genre names"],"styles":["Discogs styles"],"pre1960":false,"known":1-10,"why":"one sentence"}]`, 'Throwback genres');
  if (opt('out')) writeJson(opt('out'), v); else console.log(JSON.stringify(v, null, 1));
}

// ------------------------------------------------------------------ songs
const bare = (k) => k.replace(/ (and )?(his|her|the) .*$/, ''); // "Glenn Miller and His Orchestra" = "Glenn Miller"
const artistOf = (a) => bare(normKey(a, 'x').split('|')[0]);
const sameArtist = (a, b) => sameName(a, b) || (artistOf(a) !== '' && artistOf(a) === artistOf(b));
async function dz(path) {
  for (let i = 0; i < 6; i++) { // an error body comes with HTTP 200: never cache searches
    const v = await fetchJson('https://api.deezer.com' + path, { gapMs: 130, cache: false });
    if (!v?.error) return v;
    if (v.error.code === 800) return null;
    await new Promise((r) => setTimeout(r, 5000 * (i + 1)));
  }
  throw new Error('Deezer keeps refusing');
}
/** The most played studio recording of this artist and title on Deezer, or null. */
async function findOnDeezer(x) {
  const title = normKey('x', x.title).split('|')[1];
  const clean = (s) => String(s).replace(/"/g, ' ');
  for (const q of [`artist:"${clean(x.artist)}" track:"${clean(x.title)}"`, `${clean(x.artist)} ${clean(x.title)}`]) {
    const hits = ((await dz(`/search?q=${encodeURIComponent(q)}&limit=25`))?.data ?? []).filter((t) => sameArtist(x.artist, t.artist?.name)
      && normKey('x', t.title).split('|')[1] === title && !UNWANTED.test(`${t.title} ${t.title_version ?? ''} ${t.album?.title ?? ''}`));
    if (!hits.length) continue;
    hits.sort((a, b) => (b.rank ?? 0) - (a.rank ?? 0));
    return await dz(`/track/${hits[0].id}`);
  }
  return null;
}
async function songs() {
  const which = genreList(args[1]).filter((g) => GENRES[g]?.suggest !== false);
  if (!which.length || which.some((g) => !GENRES[g])) { console.error('songs <genre,...|later>'); process.exit(1); }
  const n = +opt('n', 100);
  const qs = which.flatMap((g) => {
    const [a, b] = GENRES[g].years, mid = Math.round((a + b) / 2);
    return [[a, mid], [mid + 1, b]].map(([y0, y1]) => ({ g, y0, y1 }));
  });
  const answers = await pool(qs, JOBS, async ({ g, y0, y1 }) => {
    const x = GENRES[g];
    const v = await ask(`${NO_TOOLS}For a music timeline party game I need well-known ${x.label} recordings (${x.tags.slice(0, 5).join(', ')}) first released from ${y0} to ${y1}. List up to ${n} of the most recognisable ones that are on streaming services. Rules: the famous ORIGINAL recording, the artist who made that recording famous, no live versions, no remixes, no later re-recordings; at most 4 songs per artist; spread over the whole period, at most 5 per year; only songs that really belong to the genre; fewer songs are better than wrong or invented ones. year = year this exact recording first came out. Answer with ONLY a JSON array: [{"artist":"","title":"","year":0}]`, `Throwback ${g} ${y0}`);
    console.log(`[${g} ${y0}-${y1}] ${v ? v.length + ' suggestions' : 'NO ANSWER'}`);
    return (v ?? []).filter((s) => s?.artist && s?.title).map((s) => ({ ...s, g }));
  });
  const file = join(DB, 'candidates', 'suggested.json');
  const old = readJson(file, { songs: [] });
  const hints = readJson(join(DB, 'gemini-years.json'), {});
  const byKey = new Map(old.songs.map((s) => [s.key, s]));
  const missing = [], count = {};
  const save = () => {
    writeFileSync(file, `{\n "kind": "artists",\n "from": "Gemini suggestions found on Deezer (gemini.mjs)",\n "generatedAt": ${JSON.stringify(new Date().toISOString())},\n "songs": [\n${[...byKey.values()].map((s) => '  ' + JSON.stringify(s)).join(',\n')}\n ]\n}\n`);
    writeJson(join(DB, 'gemini-years.json'), hints);
  };
  let i = 0; const all = answers.flat();
  for (const s of all) {
    if (++i % 200 === 0) { console.log(`Deezer ${i}/${all.length}`); save(); }
    let t = null;
    try { t = await findOnDeezer(s); } catch (e) { console.log(`${s.artist} - ${s.title}: ${e.message}`); }
    if (!t?.isrc) { missing.push(`${s.g}: ${s.artist} - ${s.title}`); continue; }
    const title = cleanTitle(t.title_short || t.title), key = normKey(t.artist.name, title);
    const cur = byKey.get(key);
    if (cur) cur.genres = [...new Set([...cur.genres, s.g])]; else byKey.set(key, { key, artist: t.artist.name, title, isrc: t.isrc, ids: { deezer: String(t.id) }, metrics: { deezerRank: t.rank ?? 0 }, genres: [s.g] });
    if (+s.year > 1890) hints[key] ??= +s.year;
    count[s.g] = (count[s.g] ?? 0) + 1;
  }
  save();
  console.log(`${all.length} suggestions, ${missing.length} not on Deezer, ${byKey.size} songs in suggested.json`);
  console.log(JSON.stringify(count));
  mkdirSync('probe-out', { recursive: true }); writeFileSync('probe-out/gemini-missing.txt', missing.join('\n'));
}

// ------------------------------------------------------------------ years (blind check)
async function years() {
  const gs = genreList(opt('genres', 'later'));
  const hints = readJson(join(DB, 'gemini-years.json'), {});
  const list = readJson(join(DB, 'songs.json'), { songs: [] }).songs.filter((s) => gs.some((g) => s.genres[g]) && !hints[normKey(s.artist, s.title)]);
  console.log(`${list.length} songs without a Gemini year`);
  await pool(chunks(list, 100), JOBS, async (part) => {
    const v = await ask(`${NO_TOOLS}For each song: the year the famous recording by THIS artist was first released to the public (single or album, whichever came first; not reissues or compilations). Use 0 when you are not sure, a wrong year is worse than 0. Answer with ONLY a JSON array of [number, year], one per line of the list.\n${part.map((s, i) => `${i + 1}. ${s.artist} - ${s.title}`).join('\n')}`, 'Throwback years');
    for (const [i, y] of v ?? []) if (part[i - 1] && +y > 1890) hints[normKey(part[i - 1].artist, part[i - 1].title)] = +y;
    console.log(v ? `${v.length} answers` : 'NO ANSWER');
  });
  writeJson(join(DB, 'gemini-years.json'), hints);
  const off = list.filter((s) => { const h = hints[normKey(s.artist, s.title)]; return h && Math.abs(h - s.year) >= 3; });
  console.log(`${off.length} songs are 3 or more years off`);
  for (const s of off.slice(0, 60)) console.log(`  ${s.artist} - ${s.title}: ${s.year}, Gemini ${hints[normKey(s.artist, s.title)]}`);
}

// ------------------------------------------------------------------ proof (page + sentence, checked here)
const plain = (h) => h.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;|&#34;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/\[\s*\w{1,3}\s*\]/g, ' ');
const flat = (t) => t.normalize('NFD').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ''); // only letters and digits, in order
async function proof() {
  const gs = genreList(opt('genres', 'later')), max = +opt('max', 400);
  const want = { 'only one source has a year': 'confirm', 'year in doubt (Gemini remembers another)': 'first' };
  const metrics = new Map(readJson(join(DB, 'candidates', 'suggested.json'), { songs: [] }).songs.map((s) => [s.key, s.metrics.deezerRank]));
  const done = new Set(['confirm', 'first-release'].flatMap((f) => readJson(`scripts/db/${f}.json`, [])).map((x) => normKey(x.artist, x.title)));
  const list = readJson(join(DB, 'review.json'), { songs: [] }).songs
    .filter((s) => s.reasons.length === 1 && want[s.reasons[0]] && s.tidal && s.genres.some((g) => gs.includes(g)) && !done.has(normKey(s.artist, s.title)))
    .sort((a, b) => (metrics.get(normKey(b.artist, b.title)) ?? 0) - (metrics.get(normKey(a.artist, a.title)) ?? 0)).slice(0, max);
  console.log(`${list.length} songs to look up`);
  const add = { confirm: [], first: [] }; let refused = 0;
  await pool(chunks(list, 25), JOBS, async (part) => {
    const v = await ask(`Use web search and read web pages. Do not run commands, do not write or change any file. For each song find a page (English Wikipedia first, then the language of the artist, Discogs or 45cat) that says when THIS artist's recording was first released, and copy the sentence or table line that contains the year, word for word, at most 200 characters. The quote must name the year and be about this song by this artist. Leave a song out when you find no such page: never guess, every quote is checked by a script. Answer with ONLY a JSON array: [{"n":1,"year":1939,"url":"https://...","quote":"..."}]\n${part.map((s, i) => `${i + 1}. ${s.artist} - ${s.title}`).join('\n')}`, 'Throwback proof', { timeout: 1800 });
    for (const x of v ?? []) {
      const s = part[x.n - 1], q = String(x.quote ?? '');
      let ok = s && /^https:\/\//.test(x.url ?? '') && q.includes(String(x.year)) && flat(q).length >= 12;
      if (ok) { try { const page = flat(plain(await fetchText(x.url, { gapMs: 1100 }) ?? '')); ok = page.includes(flat(q)) && page.includes(flat(normKey('x', s.title).split('|')[1])); } catch { ok = false; } }
      if (!ok) { refused++; continue; }
      const e = { artist: s.artist, title: s.title, year: x.year, source: new URL(x.url).hostname, url: x.url, evidence: q };
      add[want[s.reasons[0]]].push(e);
    }
    console.log(`kept so far: ${add.confirm.length} second sources, ${add.first.length} first releases, ${refused} refused`);
  });
  for (const [k, f] of [['confirm', 'confirm'], ['first', 'first-release']]) if (add[k].length) { const p = `scripts/db/${f}.json`; writeJson(p, [...readJson(p, []), ...add[k]]); }
}

const cmds = { genres, songs, years, proof };
if (cmds[args[0]]) { const release = stayAwake(`throwback gemini ${args[0]}`); await cmds[args[0]](); release?.(); } else { console.log('usage: gemini.mjs genres | songs <genre,...|later> | years | proof'); process.exitCode = 1; }
