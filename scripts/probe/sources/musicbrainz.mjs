// MusicBrainz adapter (https://musicbrainz.org/ws/2, JSON). Hard limit: 1 request/second per IP.
// Docs checked 2026-12-14: https://musicbrainz.org/doc/MusicBrainz_API (+ /Search).
//  - /isrc/{isrc} returns every recording carrying that ISRC; it rejects inc=genres (HTTP 400), so tags/genres
//    come from a /recording/{mbid} lookup (inc=artist-credits+genres+tags+ratings+isrcs also returns the
//    artist's genres/tags inside artist-credit).
//  - `first-release-date` is a plain recording field: present in recording lookup, ISRC lookup and search results.
//  - recording search results carry isrcs, tags, first-release-date and the full release list (with
//    release-group primary/secondary types), which we use to judge "main studio recording".
//
// Choosing the recording: MusicBrainz has many unmerged duplicate recordings of a hit (one per compilation,
// remaster, Atmos mix ...), each with its own later first-release-date. The "main" recording is the one that
// appears on by far the most official releases, so candidates are ranked by official, non-live/non-remix
// release count (exact title match weighted up), not by earliest date. ISRC lookups feed the same ranking
// (an ISRC can belong to a remaster duplicate with a late date). The year is then corrected by same-length
// duplicates that have an earlier ORIGINAL release (official non-compilation Single/Album/EP): Kenny Ball's
// "Midnight in Moscow" main recording is dated 1992 (a compilation), its 1961 single duplicate gives 1961.
// Different-length recordings with an original release in another year (Whitesnake 1982 vs 1987) are returned in
// `alternatives` (extra field, not in the contract) so the runner can see conflicts; metrics.mbMainRecordingYear
// keeps the main recording's own date. ids.mbidAlt lists other candidate MBIDs for ListenBrainz.

import { normKey, UNWANTED, sameName } from '../common.mjs';
import { GENRES } from '../genres.mjs';

export const name = 'musicbrainz';
export const needs = [];

const WS = 'https://musicbrainz.org/ws/2';
const OPTS = { gapMs: 1100 };
const BAD_SECONDARY = /^(Live|Remix|DJ-mix|Karaoke|Interview|Spokenword|Audiobook|Demo|Mixtape\/Street)$/i;

const yearOf = (d) => { const m = /^(\d{4})/.exec(d || ''); return m ? +m[1] : null; };
const lucene = (s) => String(s).replace(/["\\]/g, '\\$&');
const fullNorm = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim();
const titlePart = (a, t) => normKey(a, t).split('|')[1];
const artistPart = (a) => normKey(a, '').split('|')[0];
const creditName = (rec) => (rec['artist-credit'] || []).map((c) => (c.name ?? c.artist?.name ?? '') + (c.joinphrase ?? '')).join('');

function artistMatches(song, rec) {
  const want = artistPart(song.artist);
  if (!want) return true;
  for (const c of rec['artist-credit'] || []) {
    for (const n of [c.name, c.artist?.name]) if (n && (artistPart(n) === want || sameName(song.artist, n))) return true;
  }
  const whole = fullNorm(creditName(rec));
  return whole.includes(want);
}

/** Weight of a candidate recording; 0 = reject. */
function weigh(song, rec) {
  if (!rec || rec.video === true) return { w: 0 };
  if (titlePart(song.artist, rec.title) !== titlePart(song.artist, song.title)) return { w: 0 };
  if (!artistMatches(song, rec)) return { w: 0 };
  const songUnwanted = UNWANTED.test(song.title);
  if (!songUnwanted && (UNWANTED.test(rec.title) || UNWANTED.test(rec.disambiguation || ''))) return { w: 0 };
  const rels = rec.releases || [];
  let good = 0;
  for (const r of rels) {
    if (r.status && r.status !== 'Official') continue;
    const sec = r['release-group']?.['secondary-types'] || [];
    if (!songUnwanted && sec.some((s) => BAD_SECONDARY.test(s))) continue;
    good++;
  }
  if (rels.length && !good) return { w: 0 };
  const exact = fullNorm(rec.title) === fullNorm(song.title);
  // releases unknown (ISRC lookup without inc=releases) -> small base weight
  const w = (rels.length ? good : 0.5) * (exact ? 1.5 : 1) + (rec.disambiguation ? 0 : 0.1);
  return { w, good, exact };
}

// Search result order among equal scores is not stable, so all pages (up to maxPages x 100) are read:
// with limit=50 the main 1987 "Here I Go Again" (231 releases) was simply not in the first page.
async function searchRecordings(ctx, artist, title, maxPages = 3) {
  const q = `recording:"${lucene(title)}" AND artist:"${lucene(artist)}"`;
  const out = [];
  for (let p = 0; p < maxPages; p++) {
    const j = await ctx.fetchJson(`${WS}/recording?query=${encodeURIComponent(q)}&limit=100&offset=${p * 100}&fmt=json`, OPTS);
    const recs = j?.recordings || [];
    out.push(...recs);
    if (recs.length < 100 || out.length >= (j?.count ?? 0)) break;
  }
  return out;
}

/** Official, non-compilation Single/Album/EP release dated in the recording's own first-release year. */
function originalReleaseYear(rec) {
  const y = yearOf(rec['first-release-date']);
  if (!y) return null;
  for (const r of rec.releases || []) {
    const rg = r['release-group'] || {};
    if (r.status !== 'Official' || yearOf(r.date) !== y) continue;
    if (!['Single', 'Album', 'EP'].includes(rg['primary-type']) || (rg['secondary-types'] || []).length) continue;
    return y;
  }
  return null;
}
const sameLength = (a, b) => a > 0 && b > 0 && Math.abs(a - b) <= Math.max(5000, 0.04 * Math.max(a, b));

export async function enrich(song, ctx) {
  const cands = new Map(); // mbid -> rec (search results carry releases; prefer them)
  const viaIsrc = new Set();
  if (song.isrc) {
    const j = await ctx.fetchJson(`${WS}/isrc/${encodeURIComponent(song.isrc)}?inc=artist-credits+releases&fmt=json`, OPTS);
    for (const r of j?.recordings || []) { cands.set(r.id, r); viaIsrc.add(r.id); }
  }
  let found = await searchRecordings(ctx, song.artist, song.title);
  const stripped = String(song.title).replace(/\s*[([].*?[)\]]\s*/g, ' ').replace(/\s-\s.*$/, '').trim();
  if (!found.some((r) => weigh(song, r).w > 0) && stripped && stripped !== song.title) {
    found = await searchRecordings(ctx, song.artist, stripped);
  }
  for (const r of found) if (!cands.has(r.id) || !cands.get(r.id).releases) cands.set(r.id, r);

  const ranked = [...cands.values()].map((rec) => ({ rec, ...weigh(song, rec), isrc: viaIsrc.has(rec.id) }))
    .filter((c) => c.w > 0)
    .sort((a, b) => b.w - a.w || (a.rec['first-release-date'] || '9999').localeCompare(b.rec['first-release-date'] || '9999'));
  if (!ranked.length) { ctx.log(`no recording for ${song.artist} - ${song.title}`); return null; }
  const best = ranked[0];

  const full = await ctx.fetchJson(`${WS}/recording/${best.rec.id}?inc=artist-credits+genres+tags+ratings+isrcs+work-rels&fmt=json`, OPTS) || best.rec;
  // the song (work) this recording performs: groups covers of one song (Christmas: one card per song)
  const perf = (full.relations || []).find((r) => r['target-type'] === 'work' && r.type === 'performance' && r.work?.id);
  const mainYear = yearOf(full['first-release-date'] || best.rec['first-release-date']);
  const mainLen = full.length || best.rec.length || 0;
  const artist = (full['artist-credit'] || [])[0]?.artist;

  // Unmerged duplicates: a candidate of the same length (+-4%, min 5 s) that has an original (non-compilation)
  // Single/Album/EP release earlier than the main recording's first release is the same recording -> its year wins.
  // Different length + original release + different year = a different recording (e.g. 1982 vs 1987 re-recording)
  // -> reported in `alternatives`.
  let year = mainYear, yearRef = full.id;
  const alternatives = [];
  const altSeen = new Set();
  for (const c of ranked.slice(1)) {
    const oy = originalReleaseYear(c.rec);
    if (!oy) continue;
    if (sameLength(mainLen, c.rec.length)) {
      if (!year || oy < year) { year = oy; yearRef = c.rec.id; }
    } else if (oy !== mainYear && !altSeen.has(oy) && (c.good >= 3 || oy < mainYear)) {
      altSeen.add(oy);
      alternatives.push({ year: oy, mbid: c.rec.id, releases: c.good, lengthS: c.rec.length ? Math.round(c.rec.length / 1000) : null,
        disambiguation: c.rec.disambiguation || '' });
    }
  }
  if (year !== mainYear) ctx.log(`${song.title}: main recording ${mainYear}, earlier duplicate ${year} (${yearRef})`);

  const tagsOf = (o, prefix = '') => {
    const out = new Set();
    for (const g of o?.genres || []) if ((g.count ?? 1) >= 1) out.add(prefix + g.name.toLowerCase());
    for (const t of o?.tags || []) if ((t.count ?? 0) >= 1) out.add(prefix + t.name.toLowerCase());
    return [...out];
  };
  let tags = tagsOf(full);
  if (!tags.length && artist) tags = tagsOf(artist, 'artist:');

  const metrics = { mbOfficialReleases: best.good ?? 0 };
  if (perf?.attributes?.includes('cover')) metrics.mbCover = 1;
  if (mainYear) metrics.mbMainRecordingYear = mainYear;
  if (full.rating?.value != null) { metrics.mbRecordingRating = full.rating.value; metrics.mbRatingVotes = full.rating['votes-count'] ?? 0; }

  return {
    // mbidAlt: other clean recordings of this title (duplicates/versions), best first; ListenBrainz uses them
    // because LB counts listens on its own canonical MBID, which is not always the one chosen here.
    ids: { mbid: full.id, ...(artist?.id ? { artistMbid: artist.id } : {}), ...(perf ? { mbWork: perf.work.id, mbWorkTitle: perf.work.title } : {}),
      mbidAlt: ranked.slice(1, 25).map((c) => c.rec.id) },
    years: year ? [{ year, kind: 'first-release', ref: `mb:recording:${yearRef}` }] : [],
    tags,
    metrics,
    alternatives,
    isrcs: full.isrcs || [],
    matchedVia: best.isrc ? 'isrc' : 'search',
  };
}

export async function collect(genre, ctx) {
  const g = GENRES[genre] || {};
  const tags = g.tags || [genre];
  const [y0, y1] = g.years || [0, 9999];
  const q = tags.map((t) => `tag:"${lucene(t)}"`).join(' OR ');
  const tracks = [];
  const seen = new Set();
  const CAP = 300;
  for (let offset = 0; offset < CAP; offset += 100) {
    const j = await ctx.fetchJson(`${WS}/recording?query=${encodeURIComponent(q)}&limit=100&offset=${offset}&fmt=json`, OPTS);
    const recs = j?.recordings || [];
    for (const r of recs) {
      if (r.video === true || UNWANTED.test(r.title) || UNWANTED.test(r.disambiguation || '')) continue;
      const year = yearOf(r['first-release-date']);
      const isrc = (r.isrcs || [])[0] || null;
      if (!isrc && !(year && year >= y0 && year <= y1)) continue;
      const artist = creditName(r);
      const k = normKey(artist, r.title);
      if (seen.has(k)) continue;
      seen.add(k);
      tracks.push({ artist, title: r.title, isrc, sourceId: r.id, playlistId: null, position: null, metrics: {}, year });
    }
    if (recs.length < 100 || offset + 100 >= (j?.count ?? 0)) break;
  }
  return { playlists: [], tracks };
}
