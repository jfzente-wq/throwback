import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";

const USER_AGENT = "ThrowbackGameBot/0.4 (contact: jfzente-wq@users.noreply.github.com)";
const CACHE_DIR = ".cache/throwback";
const MAX_PER_YEAR = 50;

const args = process.argv.slice(2);
const yearsArgIdx = args.indexOf("--years");
const yearsSpec = yearsArgIdx !== -1 ? args[yearsArgIdx + 1] : "1985";

function parseYears(spec) {
  if (/^\d{4}$/.test(spec)) return [Number(spec)];
  const m = spec.match(/^(\d{4})-(\d{4})$/);
  if (m) {
    const out = [];
    for (let y = Number(m[1]); y <= Number(m[2]); y++) out.push(y);
    return out;
  }
  throw new Error(`Invalid --years value: ${spec}`);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function ensureDir(dir) {
  await fs.mkdir(dir, { recursive: true });
}

function cachePath(namespace, key) {
  const hash = crypto.createHash("sha256").update(key).digest("hex");
  return path.join(CACHE_DIR, namespace, `${hash}.json`);
}

async function cachedFetchJson(namespace, url, options = {}, minDelayMs = 150) {
  const file = cachePath(namespace, `${options.method || "GET"}:${url}`);
  try {
    const raw = await fs.readFile(file, "utf8");
    return JSON.parse(raw);
  } catch {}

  await sleep(minDelayMs);
  for (let attempt = 0; attempt < 4; attempt++) {
    const res = await fetch(url, {
      ...options,
      headers: {
        "User-Agent": USER_AGENT,
        Accept: "application/json",
        ...(options.headers || {}),
      },
    });
    if (res.status === 429) {
      const retryAfter = Number(res.headers.get("retry-after") || 2);
      await sleep((retryAfter + 1) * 1000);
      continue;
    }
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`HTTP ${res.status} for ${url}: ${text.slice(0, 200)}`);
    }
    const json = await res.json();
    await ensureDir(path.dirname(file));
    await fs.writeFile(file, JSON.stringify(json));
    return json;
  }
  throw new Error(`Rate limited repeatedly for ${url}`);
}

async function resolveTidalClientId() {
  if (process.env.TIDAL_CLIENT_ID) return process.env.TIDAL_CLIENT_ID.trim();
  async function scan(dir) {
    let entries = [];
    try {
      entries = await fs.readdir(dir, { withFileTypes: true });
    } catch {
      return null;
    }
    for (const ent of entries) {
      if (ent.name.startsWith(".") || ent.name === "node_modules" || ent.name === "data") continue;
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) {
        const found = await scan(full);
        if (found) return found;
      } else if (/\.(js|ts|jsx|tsx|mjs|html|env|json)$/i.test(ent.name)) {
        const txt = await fs.readFile(full, "utf8");
        const m =
          txt.match(/client_id["'\s:=]+([A-Za-z0-9_-]{16,64})/i) ||
          txt.match(/TIDAL_CLIENT_ID["'\s:=]+([A-Za-z0-9_-]{16,64})/i);
        if (m) return m[1];
      }
    }
    return null;
  }
  return scan(".");
}

async function getTidalToken() {
  const clientId = await resolveTidalClientId();
  const clientSecret = process.env.TIDAL_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) {
    throw new Error("Missing TIDAL_CLIENT_ID or TIDAL_CLIENT_SECRET in GitHub Actions secrets.");
  }
  const basic = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
  const res = await fetch("https://auth.tidal.com/v1/oauth2/token", {
    method: "POST",
    headers: {
      Authorization: `Basic ${basic}`,
      "Content-Type": "application/x-www-form-urlencoded",
      "User-Agent": USER_AGENT,
    },
    body: "grant_type=client_credentials",
  });
  if (!res.ok) {
    throw new Error(`TIDAL token error ${res.status}: ${await res.text()}`);
  }
  const data = await res.json();
  return data.access_token;
}

function stripTags(html) {
  return html
    .replace(/<sup[\s\S]*?<\/sup>/gi, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&apos;/g, "'")
    .replace(/&ndash;|&mdash;/g, "-")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function decodeWikiTitleFromHref(href) {
  const m = href.match(/\/wiki\/([^#?]+)/);
  if (!m) return null;
  const title = decodeURIComponent(m[1]).replace(/_/g, " ");
  if (/^(File|Help|Category|Wikipedia|Special|Template):/i.test(title)) return null;
  return title;
}

function normText(s = "") {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function stripWikiMarkup(wikitext = "") {
  return wikitext
    .replace(/<ref[\s\S]*?<\/ref>/gi, " ")
    .replace(/<ref[^>]*\/>/gi, " ")
    .replace(/\[\[(?:[^|\]]*\|)?([^\]]+)\]\]/g, "$1")
    .replace(/\{\{[^{}]*\}\}/g, " ")
    .replace(/''+/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function artistsCompatible(chartArtist, infoboxArtistRaw, leadTextRaw, wikiTitle) {
  const primaryChart = chartArtist
    .replace(/\b(feat\.|featuring|with|duet with|and|&|x)\b.*$/i, "")
    .trim();
  const chartNorm = normText(primaryChart);
  if (!chartNorm) return true;

  const chartTokens = chartNorm
    .split(" ")
    .filter((w) => w.length > 2 && !["the", "and", "los", "las"].includes(w));

  const titleParen = wikiTitle.match(/\(([^)]+)\)/)?.[1] || "";
  if (/\bsong\b/i.test(titleParen)) {
    const titleArtistPart = normText(titleParen.replace(/\bsong\b/i, ""));
    if (
      titleArtistPart &&
      !titleArtistPart.includes(chartNorm) &&
      !chartTokens.some((t) => titleArtistPart.includes(t))
    ) {
      return false;
    }
  }

  const ibArtist = normText(stripWikiMarkup(infoboxArtistRaw || ""));
  if (ibArtist) {
    if (ibArtist.includes(chartNorm) || chartNorm.includes(ibArtist)) return true;
    if (chartTokens.length > 0 && chartTokens.every((t) => ibArtist.includes(t))) return true;
    if (chartTokens.length >= 2 && chartTokens.filter((t) => ibArtist.includes(t)).length >= 2) {
      return true;
    }
    return false;
  }

  const leadNorm = normText(stripWikiMarkup(leadTextRaw || "").slice(0, 500));
  if (leadNorm) {
    if (leadNorm.includes(chartNorm)) return true;
    if (chartTokens.length > 0 && chartTokens.every((t) => leadNorm.includes(t))) return true;
  }

  return true;
}

async function collectYearEndChart(chartYear) {
  const pageTitle = `Billboard Year-End Hot 100 singles of ${chartYear}`;
  const params = new URLSearchParams({
    action: "parse",
    page: pageTitle,
    prop: "text",
    format: "json",
  });
  const data = await cachedFetchJson("enwiki-parse", `https://en.wikipedia.org/w/api.php?${params}`);
  const html = data.parse?.text?.["*"] || "";
  const tableMatch = html.match(/<table[^>]*class="[^"]*wikitable[^"]*"[\s\S]*?<\/table>/i);
  if (!tableMatch) return [];

  const rows = tableMatch[0].match(/<tr[\s\S]*?<\/tr>/gi) || [];
  const entries = [];
  let prevArtist = "";
  let prevArtistWiki = null;

  for (const row of rows.slice(1)) {
    if (entries.length >= MAX_PER_YEAR) break;
    const cells = row.match(/<t[dh][^>]*>[\s\S]*?<\/t[dh]>/gi) || [];
    if (cells.length < 2) continue;

    const rankText = stripTags(cells[0]);
    const rank = Number(rankText.replace(/[^\d]/g, ""));
    if (!rank || rank > MAX_PER_YEAR) continue;

    const titleCell = cells[1];
    const titleRaw = stripTags(titleCell).replace(/^["“]|["”]$/g, "").trim();
    const titleLinks = [...titleCell.matchAll(/<a[^>]+href="([^"]+)"/gi)]
      .map((m) => decodeWikiTitleFromHref(m[1]))
      .filter(Boolean);

    let artist = prevArtist;
    let artistWiki = prevArtistWiki;
    if (cells.length >= 3) {
      artist = stripTags(cells[2]);
      const artistLinks = [...cells[2].matchAll(/<a[^>]+href="([^"]+)"/gi)]
        .map((m) => decodeWikiTitleFromHref(m[1]))
        .filter(Boolean);
      artistWiki = artistLinks[0] || null;
      prevArtist = artist;
      prevArtistWiki = artistWiki;
    }

    entries.push({
      chartYear,
      chartRank: rank,
      peak: null,
      title: titleRaw,
      artist,
      songWikiCandidate: titleLinks[0] || null,
      artistWiki,
    });
  }
  return entries;
}

async function resolveSongAndVerifyYear(entry) {
  if (!entry.songWikiCandidate) {
    return { status: "review", reason: "no_article" };
  }

  const propParams = new URLSearchParams({
    action: "query",
    titles: entry.songWikiCandidate,
    redirects: "1",
    prop: "pageprops|revisions",
    ppprop: "wikibase_item",
    rvprop: "content",
    rvslots: "main",
    format: "json",
  });
  const wikiData = await cachedFetchJson("enwiki-song", `https://en.wikipedia.org/w/api.php?${propParams}`);
  const pages = Object.values(wikiData.query?.pages || {});
  const page = pages[0];
  if (!page || page.missing !== undefined) {
    return { status: "review", reason: "no_article" };
  }

  const canonicalTitle = page.title;
  const qid = page.pageprops?.wikibase_item || null;
  const wikitext = page.revisions?.[0]?.slots?.main?.["*"] || "";

  if (
    /\{\{\s*Infobox\s+(album|musical artist|person|band)/i.test(wikitext) &&
    !/\{\{\s*Infobox\s+(song|single)/i.test(wikitext)
  ) {
    return { status: "review", reason: "no_article" };
  }

  if (/\b(medley|remix|live|version|cover)\b/i.test(entry.title)) {
    return {
      status: "review",
      reason: "possible_cover_or_version",
      wiki: { lang: "en", title: canonicalTitle, wikidata: qid },
    };
  }

  // Cover-artist guardrail: ensure the article describes this artist's recording, not an earlier original
  const artistFieldMatch = wikitext.match(/\|\s*artist\s*=\s*([^\n]+(?:\n(?!\s*\|)[^\n]+)*)/i);
  const leadSection = wikitext.split(/\n==/)[0] || "";
  if (!artistsCompatible(entry.artist, artistFieldMatch?.[1] || "", leadSection, canonicalTitle)) {
    return {
      status: "review",
      reason: "possible_cover_or_version",
      wiki: { lang: "en", title: canonicalTitle, wikidata: qid },
    };
  }

  const releasedMatch = wikitext.match(/\|\s*released\s*=\s*([^\n]+(?:\n(?!\s*\|)[^\n]+)*)/i);
  const infoboxYears = new Set();
  if (releasedMatch) {
    const cleaned = releasedMatch[1]
      .replace(/<ref[\s\S]*?<\/ref>/gi, "")
      .replace(/<ref[^>]*\/>/gi, "");
    for (const ym of cleaned.matchAll(/\b(19[4-9]\d|20[0-2]\d)\b/g)) {
      const y = Number(ym[1]);
      if (y <= entry.chartYear) infoboxYears.add(y);
    }
  }

  let wdYears = new Set();
  let isrcs = [];
  let youtubeIds = [];
  let langCount = 0;

  if (qid) {
    const wd = await cachedFetchJson(
      "wikidata",
      `https://www.wikidata.org/wiki/Special:EntityData/${qid}.json`
    );
    const entity = wd.entities?.[qid];
    if (entity) {
      langCount = Object.keys(entity.sitelinks || {}).filter((k) => k.endsWith("wiki")).length;

      for (const claim of entity.claims?.P577 || []) {
        const time = claim.mainsnak?.datavalue?.value?.time;
        const ym = time?.match(/^[+-]?(\d{4})/);
        if (ym) {
          const y = Number(ym[1]);
          if (y >= 1940 && y <= entry.chartYear) wdYears.add(y);
        }
      }
      for (const claim of entity.claims?.P2573 || []) {
        const val = claim.mainsnak?.datavalue?.value;
        if (typeof val === "string") isrcs.push(val.replace(/[^A-Z0-9]/gi, "").toUpperCase());
      }
      for (const claim of entity.claims?.P1651 || []) {
        const val = claim.mainsnak?.datavalue?.value;
        if (typeof val === "string") youtubeIds.push(val);
      }
    }
  }

  const ibArr = [...infoboxYears].sort((a, b) => a - b);
  const wdArr = [...wdYears].sort((a, b) => a - b);

  if (ibArr.length === 0 && wdArr.length === 0) {
    return {
      status: "review",
      reason: "no_article",
      wiki: { lang: "en", title: canonicalTitle, wikidata: qid },
    };
  }

  if (ibArr.length > 1 && wdArr.length !== 1) {
    return {
      status: "review",
      reason: "multiple_dates",
      wiki: { lang: "en", title: canonicalTitle, wikidata: qid },
    };
  }

  const chosenIb = ibArr[0] ?? null;
  const chosenWd = wdArr[0] ?? null;

  if (chosenIb !== null && chosenWd !== null && chosenIb !== chosenWd) {
    return {
      status: "review",
      reason: "year_conflict",
      wiki: { lang: "en", title: canonicalTitle, wikidata: qid },
    };
  }

  const verifiedYear = chosenIb ?? chosenWd;
  const yearSources = [];
  if (chosenIb !== null) yearSources.push(`enwiki:${canonicalTitle.replace(/ /g, "_")}`);
  if (chosenWd !== null && qid) yearSources.push(`wikidata:${qid}`);

  return {
    status: "verified",
    year: verifiedYear,
    yearSources,
    wiki: { lang: "en", title: canonicalTitle, wikidata: qid },
    isrcs,
    youtubeIds,
    langCount,
  };
}

function parseIsoDurationToSec(iso) {
  if (!iso) return null;
  const m = iso.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?$/i);
  if (!m) return null;
  return Math.round(Number(m[1] || 0) * 3600 + Number(m[2] || 0) * 60 + Number(m[3] || 0));
}

function isUndesiredVersion(title = "", version = "") {
  const combined = `${title} ${version}`.toLowerCase();
  return /\b(live|remix|karaoke|instrumental|cover|re-?recorded|tribute|acoustic|club mix|radio edit|demo)\b/.test(
    combined
  );
}

async function matchOnTidal(token, entry, verifiedYear, isrcs) {
  const headers = {
    Authorization: `Bearer ${token}`,
    Accept: "application/vnd.api+json",
  };

  for (const isrc of isrcs) {
    const url = `https://openapi.tidal.com/v2/tracks?countryCode=US&filter[isrc]=${encodeURIComponent(isrc)}&include=albums,artists`;
    try {
      const res = await cachedFetchJson("tidal-isrc-v2", url, { headers }, 250);
      const tracks = (res.data || []).filter(
        (t) => !isUndesiredVersion(t.attributes?.title, t.attributes?.version)
      );
      if (tracks.length > 0) {
        const best = tracks[0];
        const durationSec = parseIsoDurationToSec(best.attributes?.duration) || 180;
        return {
          status: "matched",
          tidal: {
            trackId: String(best.id),
            isrc: best.attributes?.isrc || isrc,
            durationSec,
            clipStartSec: Math.min(45, Math.round(durationSec * 0.3)),
          },
          matchedBy: "isrc",
        };
      }
    } catch {}
  }

  const cleanArtist = entry.artist.replace(/\b(feat\.|featuring|with|and|&)\b.*$/i, "").trim();
  const query = `${cleanArtist} ${entry.title}`.slice(0, 200);
  const searchUrl = `https://openapi.tidal.com/v2/searchResults?filter[query]=${encodeURIComponent(
    query
  )}&countryCode=US&explicitFilter=INCLUDE&include=tracks,artists,albums`;

  let res;
  try {
    res = await cachedFetchJson("tidal-search-v2", searchUrl, { headers }, 300);
  } catch {
    return { status: "review", reason: "not_on_tidal" };
  }

  const included = res.included || [];
  const tracks = included.filter((item) => item.type === "tracks");
  const artistsById = new Map(
    included.filter((i) => i.type === "artists").map((a) => [String(a.id), a.attributes?.name || ""])
  );
  const albumsById = new Map(
    included.filter((i) => i.type === "albums").map((a) => [String(a.id), a.attributes || {}])
  );

  const norm = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const targetTitle = norm(entry.title);
  const targetArtist = norm(cleanArtist);

  const candidates = [];
  for (const t of tracks) {
    const attr = t.attributes || {};
    if (isUndesiredVersion(attr.title, attr.version)) continue;

    const tTitle = norm(attr.title || "");
    const titleMatch =
      tTitle === targetTitle ||
      tTitle.startsWith(`${targetTitle} `) ||
      targetTitle.startsWith(`${tTitle} `);
    if (!titleMatch) continue;

    const relArtists = (t.relationships?.artists?.data || [])
      .map((r) => norm(artistsById.get(String(r.id)) || ""))
      .join(" ");

    const artistTokens = targetArtist.split(" ").filter((w) => w.length > 2);
    const artistMatch =
      relArtists.length === 0 ||
      relArtists.includes(targetArtist) ||
      (artistTokens.length > 0 && artistTokens.every((w) => relArtists.includes(w)));
    if (!artistMatch) continue;

    const relAlbumId = t.relationships?.albums?.data?.[0]?.id;
    const albumAttr = relAlbumId ? albumsById.get(String(relAlbumId)) : null;
    const albumYear = albumAttr?.releaseDate ? Number(albumAttr.releaseDate.slice(0, 4)) : null;

    candidates.push({
      track: t,
      popularity: attr.popularity ?? 0,
      exactTitle: tTitle === targetTitle ? 1 : 0,
      albumYear,
    });
  }

  if (candidates.length === 0) {
    return { status: "review", reason: "not_on_tidal" };
  }

  candidates.sort((a, b) => b.exactTitle - a.exactTitle || b.popularity - a.popularity);
  const best = candidates[0];
  const durationSec = parseIsoDurationToSec(best.track.attributes?.duration) || 180;

  if (best.albumYear && Math.abs(best.albumYear - verifiedYear) >= 5) {
    console.log(
      `[date-drift] ${entry.artist} - ${entry.title}: verified=${verifiedYear}, tidalAlbum=${best.albumYear} (keeping verified)`
    );
  }

  return {
    status: "matched",
    tidal: {
      trackId: String(best.track.id),
      isrc: best.track.attributes?.isrc || isrcs[0] || null,
      durationSec,
      clipStartSec: Math.min(45, Math.round(durationSec * 0.3)),
    },
    matchedBy: "search",
  };
}

async function getPageviews12m(wikiTitle) {
  const now = new Date();
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 0));
  const start = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() - 11, 1));
  const fmt = (d) => `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, "0")}01`;

  const encoded = encodeURIComponent(wikiTitle.replace(/ /g, "_"));
  const url = `https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/en.wikipedia/all-access/user/${encoded}/monthly/${fmt(start)}/${fmt(end)}`;
  try {
    const data = await cachedFetchJson("pageviews", url, {}, 100);
    return (data.items || []).reduce((sum, item) => sum + (item.views || 0), 0);
  } catch {
    return 0;
  }
}

async function getYoutubeViews(youtubeIds) {
  const apiKey = process.env.YOUTUBE_API_KEY?.trim();
  if (!apiKey || !youtubeIds?.length) return 0;
  const id = youtubeIds[0];
  const url = `https://www.googleapis.com/youtube/v3/videos?part=statistics&id=${encodeURIComponent(id)}&key=${encodeURIComponent(apiKey)}`;
  try {
    const data = await cachedFetchJson("youtube", url, {}, 100);
    return Number(data.items?.[0]?.statistics?.viewCount || 0);
  } catch {
    return 0;
  }
}

function assignScoresAndBands(songs) {
  const byDecade = new Map();
  for (const s of songs) {
    const decade = Math.floor(s.year / 10) * 10;
    if (!byDecade.has(decade)) byDecade.set(decade, []);
    byDecade.get(decade).push(s);
  }

  for (const [, group] of byDecade) {
    const maxLogPv = Math.max(1, ...group.map((s) => Math.log10(s.signals.pageviews12m + 1)));
    const maxLang = Math.max(1, ...group.map((s) => s.signals.langCount));
    const maxLogYt = Math.max(1, ...group.map((s) => Math.log10((s._ytViews || 0) + 1)));
    const hasYt = group.some((s) => (s._ytViews || 0) > 0);

    for (const s of group) {
      const pvNorm = Math.log10(s.signals.pageviews12m + 1) / maxLogPv;
      const langNorm = s.signals.langCount / maxLang;
      const chartNorm = (MAX_PER_YEAR + 1 - s.chartRank) / MAX_PER_YEAR;
      const ytNorm = hasYt ? Math.log10((s._ytViews || 0) + 1) / maxLogYt : 0;

      const rawScore = hasYt
        ? 0.35 * langNorm + 0.30 * pvNorm + 0.25 * ytNorm + 0.10 * chartNorm
        : 0.45 * langNorm + 0.40 * pvNorm + 0.15 * chartNorm;

      s.score = Number(rawScore.toFixed(4));
      delete s._ytViews;
    }
  }

  const byYear = new Map();
  for (const s of songs) {
    if (!byYear.has(s.year)) byYear.set(s.year, []);
    byYear.get(s.year).push(s);
  }

  for (const [, yearSongs] of byYear) {
    yearSongs.sort((a, b) => b.score - a.score || a.chartRank - b.chartRank);
    yearSongs.forEach((s, idx) => {
      if (idx < 10) s.band = "easy";
      else if (idx < 25) s.band = "normal";
      else s.band = "hard";
    });
  }
}

async function main() {
  const years = parseYears(yearsSpec);
  console.log(`Building Global database for years: ${years[0]}..${years[years.length - 1]} (${years.length} year(s))`);

  const tidalToken = await getTidalToken();
  const verifiedByCanonKey = new Map();
  const reviewList = [];
  const seenIds = new Set();

  for (const chartYear of years) {
    const entries = await collectYearEndChart(chartYear);
    console.log(`[${chartYear}] Collected ${entries.length} chart entries`);

    for (const entry of entries) {
      const id = `global-${chartYear}-${String(entry.chartRank).padStart(3, "0")}`;
      if (seenIds.has(id)) continue;
      seenIds.add(id);

      const ver = await resolveSongAndVerifyYear(entry);
      if (ver.status !== "verified") {
        reviewList.push({
          id,
          category: "global",
          artist: entry.artist,
          title: entry.title,
          chartYear: entry.chartYear,
          chartRank: entry.chartRank,
          peak: entry.peak,
          wiki: ver.wiki || null,
          reason: ver.reason,
        });
        continue;
      }

      // Cross-year duplicate guardrail
      const canonKey = ver.wiki.wikidata || `wiki:${ver.wiki.title}`;
      const existing = verifiedByCanonKey.get(canonKey);
      if (existing) {
        if (
          entry.chartRank < existing.chartRank ||
          (entry.chartRank === existing.chartRank && entry.chartYear < existing.chartYear)
        ) {
          existing.id = id;
          existing.chartYear = entry.chartYear;
          existing.chartRank = entry.chartRank;
        }
        continue;
      }

      const tidalMatch = await matchOnTidal(tidalToken, entry, ver.year, ver.isrcs);
      if (tidalMatch.status !== "matched") {
        reviewList.push({
          id,
          category: "global",
          artist: entry.artist,
          title: entry.title,
          year: ver.year,
          yearSources: ver.yearSources,
          chartYear: entry.chartYear,
          chartRank: entry.chartRank,
          peak: entry.peak,
          wiki: ver.wiki,
          reason: tidalMatch.reason,
        });
        continue;
      }

      const pageviews12m = await getPageviews12m(ver.wiki.title);
      const ytViews = await getYoutubeViews(ver.youtubeIds);

      verifiedByCanonKey.set(canonKey, {
        id,
        category: "global",
        artist: entry.artist,
        title: entry.title,
        year: ver.year,
        yearSources: ver.yearSources,
        chartYear: entry.chartYear,
        chartRank: entry.chartRank,
        peak: entry.peak,
        wiki: ver.wiki,
        tidal: tidalMatch.tidal,
        signals: {
          pageviews12m,
          langCount: ver.langCount,
          lastfmListeners: null,
        },
        score: 0,
        band: "hard",
        _ytViews: ytViews,
      });
    }
  }

  const verifiedSongs = [...verifiedByCanonKey.values()];
  assignScoresAndBands(verifiedSongs);
  verifiedSongs.sort((a, b) => a.year - b.year || b.score - a.score);

  await ensureDir("data");
  await fs.writeFile("data/global.json", JSON.stringify(verifiedSongs, null, 2));
  await fs.writeFile("data/review.json", JSON.stringify(reviewList, null, 2));

  try {
    await fs.access("data/blocklist.json");
  } catch {
    await fs.writeFile("data/blocklist.json", JSON.stringify({ ids: [] }, null, 2));
  }

  const reviewReasons = {};
  for (const r of reviewList) {
    reviewReasons[r.reason] = (reviewReasons[r.reason] || 0) + 1;
  }

  const bandCounts = { easy: 0, normal: 0, hard: 0 };
  for (const s of verifiedSongs) {
    if (s.band === "easy") {
      bandCounts.easy++;
      bandCounts.normal++;
      bandCounts.hard++;
    } else if (s.band === "normal") {
      bandCounts.normal++;
      bandCounts.hard++;
    } else {
      bandCounts.hard++;
    }
  }

  const reportLines = [
    `# Throwback Data Report (${yearsSpec})`,
    ``,
    `- **Generated:** ${new Date().toISOString()}`,
    `- **Verified Global songs:** ${verifiedSongs.length}`,
    `- **Sent to review:** ${reviewList.length}`,
    `- **Playable pool sizes:** Easy = ${bandCounts.easy}, Normal = ${bandCounts.normal}, Hard = ${bandCounts.hard}`,
    ``,
    `## Review Breakdown`,
    ...Object.entries(reviewReasons).map(([k, v]) => `- \`${k}\`: ${v}`),
    ``,
    `## Top Ranked Sample`,
    ...verifiedSongs
      .slice()
      .sort((a, b) => b.score - a.score)
      .slice(0, 25)
      .map(
        (s, i) =>
          `${i + 1}. **${s.artist} – ${s.title}** (${s.year}, chart #${s.chartRank}) | score=${s.score} [${s.band}] | pv=${s.signals.pageviews12m}, langs=${s.signals.langCount}`
      ),
  ];

  await fs.writeFile("data/report.md", reportLines.join("\n") + "\n");

  console.log("\n=== SUMMARY ===");
  console.log(reportLines.join("\n"));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
