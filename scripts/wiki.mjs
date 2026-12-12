// Small MediaWiki / Wikimedia helper shared by the song-database scripts (run in GitHub Actions).
// Generic User-Agent per Wikimedia policy; no personal details.
export const UA = 'ThrowbackSongDB/0.1 (open-source party game; data script)';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Be polite: at most ~4 requests per second per host, back off on 429 using Retry-After.
const last = new Map();
async function throttle(host, gap = 250) {
  const now = Date.now(), t = Math.max(now, (last.get(host) ?? 0) + gap);
  last.set(host, t);
  if (t > now) await sleep(t - now);
}
export async function getJSON(url, tries = 8, headers = {}) {
  const host = new URL(url).host;
  for (let i = 0; ; i++) {
    await throttle(host);
    const r = await fetch(url, { headers: { 'User-Agent': UA, 'Api-User-Agent': UA, ...headers } });
    if (r.ok) return r.json();
    if (r.status === 404) return null;
    if (i >= tries || ![429, 500, 502, 503, 504].includes(r.status)) throw new Error(`${r.status} ${url}`);
    const ra = +r.headers.get('retry-after');
    await sleep(ra > 0 ? ra * 1000 : 2000 * 2 ** Math.min(i, 5));
  }
}

export async function api(lang, params) {
  const u = new URL(`https://${lang}.wikipedia.org/w/api.php`);
  for (const [k, v] of Object.entries({ format: 'json', formatversion: 2, ...params })) u.searchParams.set(k, v);
  return getJSON(u);
}

/** Rendered HTML of a page (follows redirects). */
export async function pageHTML(lang, title) {
  const j = await api(lang, { action: 'parse', page: title, prop: 'text', redirects: 1 });
  return j?.parse?.text ?? null;
}

/** Which titles exist (after redirects). Returns Map(requested -> resolved title or null). */
export async function existing(lang, titles) {
  const out = new Map();
  for (let i = 0; i < titles.length; i += 50) {
    const chunk = titles.slice(i, i + 50);
    const j = await api(lang, { action: 'query', titles: chunk.join('|'), redirects: 1 });
    const redir = new Map((j.query.redirects ?? []).map((r) => [r.from, r.to]));
    const norm = new Map((j.query.normalized ?? []).map((r) => [r.from, r.to]));
    const pages = new Map(j.query.pages.map((p) => [p.title, !p.missing]));
    for (const t of chunk) {
      let x = norm.get(t) ?? t;
      x = redir.get(x) ?? x;
      out.set(t, pages.get(x) ? x : null);
    }
  }
  return out;
}
