// Fetches Hungarian Wikipedia evidence packs for pre-1990 Hungarian songs stuck on "only one source has a year".
// Usage: node scripts/db/huwiki.mjs --out <file.json> [--cache <dir>] [--pilot | --indices 0,1,2]
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';

const API = 'https://hu.wikipedia.org/w/api.php';
const UA = 'throwback-db/1.0 (https://github.com/jfzente-wq/throwback)';
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const flag = (k) => args.includes('--' + k);

const OUT = opt('out', 'huwiki-evidence.json');
const CACHE = opt('cache', '.cache/huwiki');
const PILOT_INDICES = [5, 7, 53, 48, 31, 28, 17, 41, 24, 46];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let nextCallAt = 0;

async function apiGet(params) {
  const qs = new URLSearchParams({ ...params, format: 'json', formatversion: '2' }).toString();
  const url = `${API}?${qs}`;
  const hash = createHash('sha1').update(url).digest('hex');
  const cfile = join(CACHE, hash.slice(0, 2), hash + '.json');
  if (existsSync(cfile)) return JSON.parse(readFileSync(cfile, 'utf8'));

  const wait = nextCallAt - Date.now();
  if (wait > 0) await sleep(wait);
  nextCallAt = Date.now() + 1050;

  for (let attempt = 0; attempt < 4; attempt++) {
    const res = await fetch(url, { headers: { 'User-Agent': UA } });
    if (res.ok) {
      const data = await res.json();
      mkdirSync(join(cfile, '..'), { recursive: true });
      writeFileSync(cfile, JSON.stringify(data));
      return data;
    }
    if (res.status === 429 || res.status >= 500) {
      await sleep(2000 * 2 ** attempt);
      nextCallAt = Date.now() + 1050;
      continue;
    }
    throw new Error(`HTTP ${res.status} for ${url}`);
  }
  throw new Error(`Failed after retries: ${url}`);
}

const fixMojibake = (s) => String(s ?? '').replace(/õ/g, 'ő').replace(/Õ/g, 'Ő').replace(/û/g, 'ű').replace(/Û/g, 'Ű');
const fold = (s) => fixMojibake(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

// Maps folded artist name -> { search: clean query name, article: main Wikipedia page title }
const ARTIST_INFO = {
  'kft': { search: 'KFT', article: 'KFT (együttes)' },
  'hungaria': { search: 'Hungária', article: 'Hungária (együttes)' },
  'piramis': { search: 'Piramis', article: 'Piramis (együttes)' },
  'omega': { search: 'Omega', article: 'Omega (együttes)' },
  'bikini': { search: 'Bikini', article: 'Bikini (együttes)' },
  'mate peter': { search: 'Máté Péter', article: 'Máté Péter (énekes)' },
  'pokolgep': { search: 'Pokolgép', article: 'Pokolgép (együttes)' },
  'lord': { search: 'Lord', article: 'Lord (együttes)' },
  'metro': { search: 'Metro', article: 'Metro (együttes)' },
  'bergendy': { search: 'Bergendy', article: 'Bergendy-együttes' },
  'apostol': { search: 'Apostol', article: 'Apostol (együttes)' },
  'karthago': { search: 'Karthago', article: 'Karthago (együttes)' },
  'ossian': { search: 'Ossian', article: 'Ossian (együttes)' },
  'napoleon boulevard': { search: 'Napoleon Boulevard', article: 'Napoleon Boulevard' },
  'zoran': { search: 'Zorán', article: 'Sztevanovity Zorán' },
  'r go': { search: 'R-GO', article: 'R-GO' },
  'neoton': { search: 'Neoton Família', article: 'Neoton Família' },
  'neoton familia': { search: 'Neoton Família', article: 'Neoton Família' },
  'edda': { search: 'Edda Művek', article: 'Edda Művek' },
  'edda muvek': { search: 'Edda Művek', article: 'Edda Művek' },
  'locomotiv gt': { search: 'Locomotiv GT', article: 'Locomotiv GT' },
  'elso emelet': { search: 'Első Emelet', article: 'Első Emelet' },
  'dolly roll': { search: 'Dolly Roll', article: 'Dolly Roll' },
  'zoltan erika': { search: 'Zoltán Erika', article: 'Zoltán Erika' },
  'demjen ferenc': { search: 'Demjén Ferenc', article: 'Demjén Ferenc' },
  'balazs feco': { search: 'Balázs Fecó', article: 'Balázs Fecó' },
  'szecsi pal': { search: 'Szécsi Pál', article: 'Szécsi Pál' },
  'exotic': { search: 'Exotic', article: 'Exotic (együttes)' },
  'taurus': { search: 'Taurus', article: 'Taurus Ex-T: 25-75-82' },
  'korda gyorgy': { search: 'Korda György', article: 'Korda György' },
};

function getArtistInfo(artist) {
  const fixed = fixMojibake(artist);
  const f = fold(fixed);
  return ARTIST_INFO[f] ?? { search: fixed, article: fixed };
}

async function searchWiki(srsearch, srlimit = 5) {
  const data = await apiGet({ action: 'query', list: 'search', srsearch, srlimit: String(srlimit) });
  return (data?.query?.search ?? []).map((x) => x.title);
}

async function fetchPages(titles) {
  const out = new Map();
  const uniq = [...new Set(titles.filter(Boolean))];
  for (let i = 0; i < uniq.length; i += 5) {
    const batch = uniq.slice(i, i + 5);
    const data = await apiGet({ action: 'query', prop: 'revisions', rvprop: 'content', rvslots: 'main', redirects: '1', titles: batch.join('|') });
    for (const p of data?.query?.pages ?? []) {
      if (p.missing) continue;
      const text = p.revisions?.[0]?.slots?.main?.content ?? '';
      if (text) out.set(p.title, text);
    }
  }
  return out;
}

const SKIP_LINK_RE = /válogatás|best of|koncert|live|fájl:|kategória:|sablon:|wikipédia:|hangszer|kiadó|hungaroton|pepita|favorit|magyar rádió/i;
const DISCO_HDR_RE = /diszkográfia|nagylemez|stúdióalbum|albumok|kislemez/i;

function extractAlbumLinks(wikitext) {
  const lines = wikitext.split(/\r?\n/);
  const links = new Set();
  let inDisco = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^==+/.test(line)) inDisco = DISCO_HDR_RE.test(line);
    if (!inDisco && !DISCO_HDR_RE.test(line)) continue;
    for (const m of line.matchAll(/\[\[([^|\]]+)(?:\|[^\]]+)?\]\]/g)) {
      const target = m[1].split('#')[0].trim();
      if (!target || target.length < 2 || SKIP_LINK_RE.test(target)) continue;
      if (/^\d{4}$/.test(target)) continue;
      links.add(target);
      if (links.size >= 12) return [...links];
    }
  }
  return [...links];
}

function pageMentionsArtist(text, artistFold, artistOrigFold) {
  if (artistFold === 'kft' || artistOrigFold === 'kft') {
    return /\bKFT\b|\bKft\b(?!\.)|Korlátolt Felelősségű Társaság/.test(text);
  }
  const fText = fold(text);
  return fText.includes(artistFold) || (artistOrigFold && fText.includes(artistOrigFold));
}

function scorePage(pageTitle, artistSearch, matchCount) {
  let score = matchCount;
  if (/válogatás|best of|aranyalbum|összes|koncert|live|\(film\)|emlékalbum|antológia|paródia/i.test(pageTitle)) return -10 + matchCount * 0.1;
  if (/diszkográfia|a magyar zenében/i.test(pageTitle)) score += 2;
  else if (fold(pageTitle) === fold(artistSearch) || pageTitle.startsWith(artistSearch + ' (')) score += 2;
  else score += 4; // likely a studio album or song page
  return score;
}

function extractSnippets(wikitext, titleFold) {
  const lines = wikitext.split(/\r?\n/);
  const matchLines = [];
  for (let i = 0; i < lines.length; i++) {
    if (fold(lines[i]).includes(titleFold)) matchLines.push(i);
  }
  if (!matchLines.length) return null;

  const ranges = [[0, Math.min(lines.length - 1, 35)]];
  for (const m of matchLines) {
    ranges.push([Math.max(0, m - 25), Math.min(lines.length - 1, m + 25)]);
  }
  ranges.sort((a, b) => a[0] - b[0]);
  const merged = [];
  for (const r of ranges) {
    if (!merged.length || r[0] > merged[merged.length - 1][1] + 2) merged.push([...r]);
    else merged[merged.length - 1][1] = Math.max(merged[merged.length - 1][1], r[1]);
  }
  const chunks = merged.map(([a, b]) => lines.slice(a, b + 1).join('\n'));
  return { matchCount: matchLines.length, snippet: chunks.join('\n...\n').slice(0, 14000) };
}

const review = JSON.parse(readFileSync('data/db/review.json', 'utf8'));
const allCands = review.songs.filter(
  (s) => ['hungarian', 'hu-pop', 'hu-rock'].some((g) => s.genres?.includes(g)) && s.reasons.includes('only one source has a year') && s.tidal && (s.years?.['first-release'] ?? 9999) < 1990
);

let selected;
if (flag('pilot')) {
  selected = PILOT_INDICES.map((idx) => ({ idx, s: allCands[idx] })).filter((x) => x.s);
} else if (opt('indices', '')) {
  selected = opt('indices', '').split(',').map((n) => ({ idx: +n, s: allCands[+n] })).filter((x) => x.s);
} else {
  selected = allCands.map((s, idx) => ({ idx, s }));
}

console.log(`Fetching Hungarian Wikipedia evidence for ${selected.length} candidates (of ${allCands.length} total)...`);
const results = [];
for (const { idx, s } of selected) {
  const info = getArtistInfo(s.artist);
  const aq = info.search;
  const tq = fixMojibake(s.title);
  const tf = fold(tq);
  const af = fold(aq);
  const aOrigFold = fold(s.artist);

  // 1. Fetch artist main article + discography search first to discover studio album links
  const seedTitles = new Set([info.article, `${aq}-diszkográfia`, `${aq} diszkográfia`]);
  const queries = [
    `"${aq}" "${tq}"`,
    `"${tq}" nagylemez ${aq}`,
    `${aq} diszkográfia`,
  ];
  for (const q of queries) {
    try {
      for (const t of await searchWiki(q, 5)) seedTitles.add(t);
    } catch (e) { console.warn('search failed:', q, e.message); }
  }

  const basePages = await fetchPages([info.article, `${aq}-diszkográfia`, `${aq} diszkográfia`]);
  for (const text of basePages.values()) {
    for (const lnk of extractAlbumLinks(text)) seedTitles.add(lnk);
  }

  const allTitles = [...seedTitles].slice(0, 22);
  const pagesMap = await fetchPages(allTitles);
  const matched = [];
  for (const [pageTitle, text] of pagesMap.entries()) {
    if (!pageMentionsArtist(text, af, aOrigFold)) continue;
    const ex = extractSnippets(text, tf);
    if (!ex) continue;
    matched.push({
      title: pageTitle,
      url: 'https://hu.wikipedia.org/wiki/' + encodeURIComponent(pageTitle.replace(/ /g, '_')),
      matchCount: ex.matchCount,
      score: scorePage(pageTitle, aq, ex.matchCount),
      snippet: ex.snippet,
    });
  }
  matched.sort((a, b) => b.score - a.score);
  results.push({
    idx,
    artist: s.artist,
    title: s.title,
    mbYear: s.years['first-release'],
    genres: s.genres,
    pages: matched.slice(0, 6),
  });
  console.log(`[${idx}] ${s.artist} - ${s.title} (${s.years['first-release']}) -> ${matched.length} matching pages (top: ${matched.slice(0, 3).map((m) => m.title).join(', ')})`);
}

mkdirSync(join(OUT, '..'), { recursive: true });
writeFileSync(OUT, JSON.stringify(results, null, 2));
console.log(`Wrote ${results.length} evidence packs to ${OUT}`);
