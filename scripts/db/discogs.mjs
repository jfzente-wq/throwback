#!/usr/bin/env node
// Self-contained Discogs monthly MASTERS dump downloader, streaming XML parser, and song matcher.
// Downloads newest discogs_YYYYMMDD_masters.xml.gz (CC0) into ~/throwback-discogs (or DISCOGS_DIR),
// verifies size + SHA-256 checksum, streams and matches against data/db/candidates/*.json,
// and writes compact JSON to data/db/discogs.json.

import { homedir } from 'node:os';
import { createHash } from 'node:crypto';
import {
  createReadStream,
  createWriteStream,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import { createGunzip } from 'node:zlib';

import { normKey, UNWANTED } from '../probe/common.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = resolve(__dirname, '../..');
const CANDIDATES_DIR = join(PROJECT_ROOT, 'data/db/candidates');
const OUTPUT_PATH = join(PROJECT_ROOT, 'data/db/discogs.json');
const DOWNLOAD_DIR = process.env.DISCOGS_DIR || join(homedir(), 'throwback-discogs');

const INDEX_BASE = 'https://data.discogs.com/';
const UA = 'Mozilla/5.0 (compatible; MusicDumpMatcher/1.0)';
const MAX_MATCHES_PER_SONG = 8;

// Extra remix/live/bootleg/compilation title flags beyond common.mjs UNWANTED
const EXTRA_UNWANTED =
  /\b(remixes|megamix|bootleg|unofficial|demo|demos|rehearsal|karaoke|best of|greatest hits|anthology|complete recordings|private recordings|classic .+ recordings)\b/i;

// ---------------------------------------------------------------------------
// 1. Discover, download (resumable), and verify the newest Discogs masters dump
// ---------------------------------------------------------------------------

async function fetchText(url) {
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`HTTP ${res.status} fetching ${url}`);
  return res.text();
}

async function discoverLatestMasters() {
  const rootHtml = await fetchText(INDEX_BASE);
  const yearMatches = [...rootHtml.matchAll(/\?prefix=data%2F(\d{4})%2F/g)].map((m) => m[1]);
  const years = [...new Set(yearMatches)].sort();
  if (!years.length) throw new Error('Could not find year folders on data.discogs.com');

  for (let i = years.length - 1; i >= 0; i--) {
    const year = years[i];
    const html = await fetchText(`${INDEX_BASE}?prefix=data%2F${year}%2F`);
    const masters = [...html.matchAll(/\?download=(data%2F\d{4}%2F(discogs_\d{8}_masters\.xml\.gz))/g)]
      .map((m) => ({
        downloadParam: m[1],
        fileName: m[2],
        date: m[2].slice(8, 16),
      }))
      .sort((a, b) => a.date.localeCompare(b.date));

    if (masters.length) {
      const latest = masters[masters.length - 1];
      const checksumRe = new RegExp(`\\?download=(data%2F${year}%2Fdiscogs_${latest.date}_CHECKSUM\\.txt)`);
      const cm = html.match(checksumRe);
      return {
        fileName: latest.fileName,
        url: `${INDEX_BASE}?download=${latest.downloadParam}`,
        checksumFileName: cm ? `discogs_${latest.date}_CHECKSUM.txt` : null,
        checksumUrl: cm ? `${INDEX_BASE}?download=${cm[1]}` : null,
      };
    }
  }
  throw new Error('Could not find any masters.xml.gz file on data.discogs.com');
}

async function sha256File(filePath) {
  const hash = createHash('sha256');
  await pipeline(createReadStream(filePath), hash);
  return hash.digest('hex');
}

async function ensureDownloaded(info) {
  mkdirSync(DOWNLOAD_DIR, { recursive: true });

  // Fetch expected checksum if available
  let expectedSha256 = null;
  if (info.checksumUrl && info.checksumFileName) {
    const checksumPath = join(DOWNLOAD_DIR, info.checksumFileName);
    let checksumText;
    if (existsSync(checksumPath)) {
      checksumText = readFileSync(checksumPath, 'utf8');
    } else {
      checksumText = await fetchText(info.checksumUrl);
      writeFileSync(checksumPath, checksumText, 'utf8');
    }
    for (const line of checksumText.split(/\r?\n/)) {
      const parts = line.trim().split(/\s+/);
      if (parts.length >= 2 && parts[1] === info.fileName) {
        expectedSha256 = parts[0].toLowerCase();
        break;
      }
    }
  }

  // HEAD request to get exact byte length
  const headRes = await fetch(info.url, { method: 'HEAD', headers: { 'User-Agent': UA } });
  if (!headRes.ok) throw new Error(`HTTP ${headRes.status} on HEAD ${info.url}`);
  const expectedSize = Number(headRes.headers.get('content-length')) || null;

  const dest = join(DOWNLOAD_DIR, info.fileName);

  // Check if already downloaded and valid
  if (existsSync(dest)) {
    const sz = statSync(dest).size;
    if (expectedSize && sz === expectedSize) {
      if (!expectedSha256) {
        console.log(`[discogs] Using existing ${info.fileName} (${sz} bytes)`);
        return dest;
      }
      const actual = await sha256File(dest);
      if (actual === expectedSha256) {
        console.log(`[discogs] Verified existing ${info.fileName} (${sz} bytes, SHA-256 OK)`);
        return dest;
      }
      console.log(`[discogs] Checksum mismatch on existing file; re-downloading`);
      unlinkSync(dest);
    } else if (expectedSize && sz > expectedSize) {
      unlinkSync(dest);
    }
  }

  // Resumable download loop
  for (let attempt = 1; attempt <= 6; attempt++) {
    let start = existsSync(dest) ? statSync(dest).size : 0;
    if (expectedSize && start === expectedSize) break;
    if (expectedSize && start > expectedSize) {
      unlinkSync(dest);
      start = 0;
    }

    const headers = { 'User-Agent': UA };
    if (start > 0) headers.Range = `bytes=${start}-`;
    console.log(`[discogs] Downloading ${info.fileName} (attempt ${attempt}, offset ${start})`);

    const res = await fetch(info.url, { headers });
    if (start > 0 && res.status === 200) {
      // Server ignored Range, restart from 0
      unlinkSync(dest);
      start = 0;
    } else if (res.status !== 200 && res.status !== 206) {
      throw new Error(`HTTP ${res.status} downloading ${info.url}`);
    }

    const ws = createWriteStream(dest, { flags: start > 0 ? 'a' : 'w' });
    await pipeline(Readable.fromWeb(res.body), ws);

    const sz = statSync(dest).size;
    if (!expectedSize || sz === expectedSize) break;
    console.log(`[discogs] Partial download: ${sz} / ${expectedSize} bytes, resuming...`);
  }

  const finalSize = statSync(dest).size;
  if (expectedSize && finalSize !== expectedSize) {
    throw new Error(`Size mismatch: got ${finalSize}, expected ${expectedSize}`);
  }
  if (expectedSha256) {
    const actual = await sha256File(dest);
    if (actual !== expectedSha256) {
      throw new Error(`SHA-256 mismatch: got ${actual}, expected ${expectedSha256}`);
    }
    console.log(`[discogs] Verified ${info.fileName} (${finalSize} bytes, SHA-256 OK)`);
  } else {
    console.log(`[discogs] Downloaded ${info.fileName} (${finalSize} bytes)`);
  }
  return dest;
}

// ---------------------------------------------------------------------------
// 2. XML entity decoding and lightweight master XML parser
// ---------------------------------------------------------------------------

const NAMED_ENTITIES = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
};

function decodeXml(s) {
  if (!s || !s.includes('&')) return s;
  return s.replace(/&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g, (m, code) => {
    if (code[0] === '#') {
      const cp = code[1] === 'x' || code[1] === 'X'
        ? parseInt(code.slice(2), 16)
        : parseInt(code.slice(1), 10);
      return Number.isFinite(cp) ? String.fromCodePoint(cp) : m;
    }
    return NAMED_ENTITIES[code] ?? m;
  });
}

function getTagText(xml, tag) {
  const open = `<${tag}>`;
  const i = xml.indexOf(open);
  if (i === -1) return '';
  const j = xml.indexOf(`</${tag}>`, i + open.length);
  return j === -1 ? '' : decodeXml(xml.slice(i + open.length, j));
}

function getAllTagTexts(xml, tag) {
  const out = [];
  const open = `<${tag}>`;
  const close = `</${tag}>`;
  let pos = 0;
  while (true) {
    const i = xml.indexOf(open, pos);
    if (i === -1) break;
    const j = xml.indexOf(close, i + open.length);
    if (j === -1) break;
    out.push(decodeXml(xml.slice(i + open.length, j)));
    pos = j + close.length;
  }
  return out;
}

function parseMasterXml(xml) {
  const idMatch = xml.match(/^<master\s+id="(\d+)"/);
  if (!idMatch) return null;
  const id = Number(idMatch[1]);

  // Split off <videos> so top-level <title> is never confused with <video><title>
  const vidIdx = xml.indexOf('<videos>');
  const head = vidIdx === -1 ? xml : xml.slice(0, vidIdx);
  const vidXml = vidIdx === -1 ? '' : xml.slice(vidIdx);

  const title = getTagText(head, 'title').trim();
  const yearRaw = Number(getTagText(head, 'year').trim());
  const year = Number.isInteger(yearRaw) && yearRaw > 0 ? yearRaw : null;

  // Parse <artists><artist>...</artist></artists>
  const artists = [];
  const aStart = head.indexOf('<artists>');
  const aEnd = aStart === -1 ? -1 : head.indexOf('</artists>', aStart);
  if (aStart !== -1 && aEnd !== -1) {
    const aBlock = head.slice(aStart + 9, aEnd);
    let pos = 0;
    while (true) {
      const i = aBlock.indexOf('<artist>', pos);
      if (i === -1) break;
      const j = aBlock.indexOf('</artist>', i + 8);
      if (j === -1) break;
      const block = aBlock.slice(i + 8, j);
      artists.push({
        name: getTagText(block, 'name').trim(),
        anv: getTagText(block, 'anv').trim(),
        join: getTagText(block, 'join').trim(),
      });
      pos = j + 9;
    }
  }

  const genres = getAllTagTexts(head, 'genre');
  const styles = getAllTagTexts(head, 'style');
  const notes = head.includes('<notes>') ? getTagText(head, 'notes') : '';

  return { id, title, year, artists, genres, styles, notes, vidXml };
}

// ---------------------------------------------------------------------------
// 3. Normalization & Matching helpers (built on common.mjs normKey)
// ---------------------------------------------------------------------------

// Strip Discogs disambiguation suffix like "Nirvana (2)" and invert "Beatles, The" -> "The Beatles"
function cleanDiscogsArtist(name) {
  let s = String(name ?? '').replace(/\s*\(\d+\)\s*$/, '').trim();
  if (/,\s*the$/i.test(s)) {
    s = 'The ' + s.replace(/,\s*the$/i, '').trim();
  }
  return s;
}

// Secondary strict title normalizer that does NOT truncate at the word "with"
// (prevents "Go With The Flow" from matching "Go" or "With Or Without You" from becoming empty).
function strictTitleNorm(title) {
  return String(title ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/я/g, 'r')
    .replace(/\$/g, 's')
    .replace(/&/g, ' and ')
    .replace(/\(.*?\)|\[.*?\]/g, ' ')
    .replace(/\s-\s.*(remaster|version|edit|mix|live|mono|stereo).*$/i, ' ')
    .replace(/\b(feat|ft|featuring)\b\.?.*$/, ' ')
    .replace(/^the\s+/, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function isUnwantedTitle(title) {
  return UNWANTED.test(title) || EXTRA_UNWANTED.test(title);
}

// ---------------------------------------------------------------------------
// 4. Kind classification (single / ep / album / null) from masters XML signals
// ---------------------------------------------------------------------------

const NOTES_SINGLE_RE =
  /\b(?:(?:first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|\d+(?:st|nd|rd|th)|lead|debut|promotional|promo|double\s+a[- ]side|non[- ]album|hit|charity|split|maxi[- ]?)\s*single|released\s+as\s+(?:a|the)\s+single|single\s+(?:from|off|release|version|edit)|b\/w|7["″']\s*(?:single|vinyl)?|12["″']\s*(?:single|maxi)|maxi[- ]?single|cd\s*single)\b/i;
const NOTES_EP_RE = /\b(?:mini[- ]?album|extended\s+play|debut\s+ep|studio\s+ep|\d+-track\s+ep|\bep\b)\b/i;
const NOTES_ALBUM_RE =
  /\b(?:studio\s+album|debut\s+album|live\s+album|compilation\s+album|greatest\s+hits|soundtrack\s+album|concept\s+album|double\s+album|full[- ]length\s+album|\d+(?:st|nd|rd|th)\s+(?:studio\s+)?album|album\s+sales|released\s+on\s+lp|\blp\b)\b/i;

function classifyKind(master, matchedViaSlashSide) {
  const title = master.title;

  // 1. Explicit title markers
  if (/\bE\.?P\.?\b/i.test(title) && !/\bdeep\b/i.test(title)) {
    return 'ep';
  }
  if (/\b(?:maxi[- ]?single|single|7"|12")\b/i.test(title)) {
    return 'single';
  }
  if (/\(\s*(?:the\s+)?album\s*\)|\b(?:the\s+)?album\b/i.test(title)) {
    return 'album';
  }

  // 2. Explicit <notes> markers (single checked before album so "2nd single from the album" -> single)
  if (master.notes) {
    if (NOTES_SINGLE_RE.test(master.notes)) return 'single';
    if (NOTES_EP_RE.test(master.notes)) return 'ep';
    if (NOTES_ALBUM_RE.test(master.notes)) return 'album';
  }

  // 3. Slash A-side / B-side title (only when our match came from splitting a slash title)
  if (matchedViaSlashSide) {
    return 'single';
  }

  // 4. Conservative <videos> heuristic
  if (master.vidXml) {
    const vidTitles = getAllTagTexts(master.vidXml, 'title');
    if (vidTitles.length > 0) {
      if (vidTitles.some((vt) => /\bfull\s+album\b/i.test(vt))) {
        return 'album';
      }
      const normMasterTitle = strictTitleNorm(title);
      let titleTrackVids = 0;
      const otherTracks = new Set();

      for (const vt of vidTitles) {
        const nv = strictTitleNorm(vt);
        if (!nv) continue;
        if (normMasterTitle && nv.includes(normMasterTitle)) {
          titleTrackVids++;
        } else if (/\b(?:mix|remix|dub|edit|club|extended|radio|instrumental|acapella)\b/i.test(vt)) {
          // Likely a remix/version of the single, not a separate album track
          titleTrackVids++;
        } else {
          // Deduplicate alternate uploads of the same track by first 24 chars
          otherTracks.add(nv.slice(0, 24));
        }
      }

      // 5+ distinct other track titles strongly indicates an album
      if (otherTracks.size >= 5) {
        return 'album';
      }
      // 2+ videos of the title track with at most 2 B-sides indicates a single
      if (titleTrackVids >= 2 && otherTracks.size <= 2) {
        return 'single';
      }
    }
  }

  return null;
}

// ---------------------------------------------------------------------------
// 5. Load candidate songs and build lookup index
// ---------------------------------------------------------------------------

function loadCandidates() {
  const files = readdirSync(CANDIDATES_DIR).filter((f) => f.endsWith('.json')).sort();
  const byKey = new Map();

  for (const f of files) {
    const data = JSON.parse(readFileSync(join(CANDIDATES_DIR, f), 'utf8'));
    for (const s of data.songs || []) {
      if (!s.key || !s.artist || !s.title) continue;
      if (!byKey.has(s.key)) {
        const nk = normKey(s.artist, s.title);
        const [normArtist, normTitle] = nk.split('|');
        byKey.set(s.key, {
          key: s.key,
          artist: s.artist,
          title: s.title,
          normKey: nk,
          normArtist,
          normTitle,
          strictTitle: strictTitleNorm(s.title),
          hasWith: /\bwith\b/i.test(s.title),
          unwantedInCand: isUnwantedTitle(s.title),
        });
      }
    }
  }

  // Index by normKey(artist, title) -> array of candidate records
  const index = new Map();
  for (const cand of byKey.values()) {
    if (!cand.normArtist || !cand.normTitle) continue;
    let list = index.get(cand.normKey);
    if (!list) {
      list = [];
      index.set(cand.normKey, list);
    }
    list.push(cand);
  }

  console.log(`[discogs] Loaded ${byKey.size} unique candidate songs (${index.size} lookup keys) from ${files.length} files`);
  return { byKey, index };
}

// ---------------------------------------------------------------------------
// 6. Stream and match masters
// ---------------------------------------------------------------------------

async function streamAndMatch(gzPath, candIndex) {
  const matchesByKey = new Map(); // cand.key -> Map(masterId -> record)
  let totalMasters = 0;
  let totalHits = 0;

  const t0 = Date.now();
  const rs = createReadStream(gzPath);
  const gz = createGunzip();
  gz.setEncoding('utf8'); // decodes across chunk borders, so an accented letter cut in two stays whole
  rs.pipe(gz);

  let buf = '';

  function tryCandidateLookup(artistStr, titleStr, master, matchedViaSlashSide) {
    const cleanA = cleanDiscogsArtist(artistStr);
    if (!cleanA || /^various(?:\s+artists)?$/i.test(cleanA)) return;
    const nk = normKey(cleanA, titleStr);
    const cands = candIndex.get(nk);
    if (!cands) return;

    const discogsStrictTitle = strictTitleNorm(titleStr);
    const discogsUnwanted = isUnwantedTitle(titleStr);

    for (const cand of cands) {
      // Avoid normKey "with"-truncation false positives
      if ((cand.hasWith || /\bwith\b/i.test(titleStr)) && cand.strictTitle !== discogsStrictTitle) {
        continue;
      }
      // Reject remix/live/karaoke/tribute/instrumental masters unless candidate itself has such a tag
      if (discogsUnwanted && !cand.unwantedInCand) {
        continue;
      }

      let map = matchesByKey.get(cand.key);
      if (!map) {
        map = new Map();
        matchesByKey.set(cand.key, map);
      }
      if (!map.has(master.id)) {
        const kind = classifyKind(master, matchedViaSlashSide);
        map.set(master.id, {
          id: master.id,
          year: master.year,
          title: master.title,
          styles: master.styles,
          genres: master.genres,
          kind,
        });
        totalHits++;
      }
    }
  }

  function processMaster(xml) {
    totalMasters++;
    const master = parseMasterXml(xml);
    if (!master || !master.title || !master.artists.length) return;

    const a0 = master.artists[0];
    // Skip mashup/bootleg "Artist A Vs Artist B" masters unless candidate itself has "vs"
    const isVsJoin = /^vs\.?$/i.test(a0.join);
    const artistNames0 = [];
    if (a0.name) artistNames0.push(a0.name);
    if (a0.anv && a0.anv !== a0.name) artistNames0.push(a0.anv);

    // 1. Full title match against primary artist (name and ANV)
    if (!isVsJoin) {
      for (const an of artistNames0) {
        tryCandidateLookup(an, master.title, master, false);
      }
    }

    // 2. Slash A-side / B-side titles (skip stylized double-slash "//" titles like "Life // Lost")
    if (!isVsJoin && master.title.includes('/') && !master.title.includes('//')) {
      const sides = master.title.split(/\s*\/\s*/).map((s) => s.trim()).filter((s) => s.length >= 2);
      if (sides.length >= 2 && sides.length <= 4) {
        const isSplitSingle = master.artists.length >= 2 && a0.join === '/';
        if (isSplitSingle && master.artists.length === sides.length) {
          // Pair artist i with side i on split singles
          for (let i = 0; i < sides.length; i++) {
            const ai = master.artists[i];
            if (ai.name) tryCandidateLookup(ai.name, sides[i], master, true);
            if (ai.anv && ai.anv !== ai.name) tryCandidateLookup(ai.anv, sides[i], master, true);
          }
        } else {
          for (const side of sides) {
            for (const an of artistNames0) {
              tryCandidateLookup(an, side, master, true);
            }
          }
        }
      }
    }
  }

  await new Promise((resolvePromise, rejectPromise) => {
    gz.on('data', (chunk) => {
      buf += chunk;
      let pos = 0;
      while (true) {
        const end = buf.indexOf('</master>', pos);
        if (end === -1) {
          buf = buf.slice(pos);
          break;
        }
        const start = buf.indexOf('<master ', pos);
        if (start === -1 || start > end) {
          pos = end + 9;
          continue;
        }
        processMaster(buf.slice(start, end + 9));
        pos = end + 9;
      }
    });
    gz.on('end', resolvePromise);
    gz.on('error', rejectPromise);
    rs.on('error', rejectPromise);
  });

  const elapsed = ((Date.now() - t0) / 1000).toFixed(1);
  console.log(
    `[discogs] Scanned ${totalMasters} masters in ${elapsed}s -> matched ${matchesByKey.size} songs (${totalHits} master links)`
  );

  // Sort each song's matches: earliest non-null year first, then id ascending; cap at MAX_MATCHES_PER_SONG
  const songsOut = {};
  const sortedKeys = [...matchesByKey.keys()].sort();
  for (const key of sortedKeys) {
    const arr = [...matchesByKey.get(key).values()];
    arr.sort((a, b) => {
      const ya = a.year ?? 999999;
      const yb = b.year ?? 999999;
      if (ya !== yb) return ya - yb;
      return a.id - b.id;
    });
    songsOut[key] = arr.slice(0, MAX_MATCHES_PER_SONG);
  }

  return { songsOut, totalMasters, matchedSongs: sortedKeys.length };
}

// ---------------------------------------------------------------------------
// 7. Main
// ---------------------------------------------------------------------------

async function main() {
  const info = await discoverLatestMasters();
  console.log(`[discogs] Latest masters dump: ${info.fileName}`);
  const gzPath = await ensureDownloaded(info);
  const { index } = loadCandidates();
  const { songsOut } = await streamAndMatch(gzPath, index);

  const output = {
    version: 1,
    source: info.fileName,
    licence: 'CC0',
    songs: songsOut,
  };

  writeFileSync(OUTPUT_PATH, JSON.stringify(output), 'utf8');
  const outSizeMB = (statSync(OUTPUT_PATH).size / (1024 * 1024)).toFixed(2);
  console.log(`[discogs] Wrote ${OUTPUT_PATH} (${outSizeMB} MB, ${Object.keys(songsOut).length} songs)`);
}

main().catch((err) => {
  console.error('[discogs] Fatal:', err);
  process.exit(1);
});
