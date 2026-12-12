// Step 1: report which years Wikipedia covers for each category and how many songs per year.
import { writeFileSync, mkdirSync } from 'node:fs';
import * as cheerio from 'cheerio';
import { api, pageHTML, existing } from './wiki.mjs';

const save = () => { mkdirSync('data', { recursive: true }); writeFileSync('data/_coverage.json', JSON.stringify(out, null, 1)); };
const safe = async (label, f) => { try { return await f(); } catch (e) { out.errors = [...(out.errors ?? []), `${label}: ${e.message}`]; console.log('ERR', label, e.message); return null; } };
const out = { generated: new Date().toISOString(), global: {}, hungaryDiscovery: {} };

// ---- Global: Billboard Year-End Hot 100 ----
const years = Array.from({ length: 2025 - 1946 + 1 }, (_, i) => 1946 + i);
const titles = years.map((y) => `Billboard Year-End Hot 100 singles of ${y}`);
const ex = await existing('en', titles);
for (const y of years) {
  const t = ex.get(`Billboard Year-End Hot 100 singles of ${y}`);
  if (!t) continue;
  const html = await safe('en ' + t, () => pageHTML('en', t));
  if (!html) { out.global[y] = { title: t, rows: null }; continue; }
  const $ = cheerio.load(html);
  let rows = 0;
  $('table.wikitable').first().find('tr').each((_, tr) => {
    const c = $(tr).find('td,th').first().text().trim();
    if (/^\d+$/.test(c)) rows++;
  });
  out.global[y] = { title: t, rows };
}
// other Billboard year-end pages (pre-Hot 100 era)
for (const prefix of ['Billboard year-end top', 'Billboard Year-End top', 'Billboard year-end']) {
  const j = await safe('allpages ' + prefix, () => api('en', { action: 'query', list: 'allpages', apprefix: prefix, aplimit: 200 }));
  out.globalOtherPages = [...new Set([...(out.globalOtherPages ?? []), ...(j?.query?.allpages ?? []).map((p) => p.title)])];
}
save();
console.log('GLOBAL', JSON.stringify(Object.fromEntries(Object.entries(out.global).map(([y, v]) => [y, v.rows]))));

// ---- Hungary: discover where year-end charts live ----
const huQueries = ['MAHASZ éves összesített lista', 'MAHASZ év végi slágerlista', 'Single Top 40 éves összesített',
  'Rádiós Top 40 éves összesítés', 'intitle:MAHASZ', 'intitle:slágerlista', 'év legsikeresebb dalai Magyarországon', 'Top 40 slágerlista összesített'];
for (const q of huQueries) {
  const j = await safe('hu search ' + q, () => api('hu', { action: 'query', list: 'search', srsearch: q, srlimit: 25 }));
  out.hungaryDiscovery['hu:' + q] = j?.query?.search?.map((s) => s.title) ?? j?.error ?? null;
}
for (const q of ['MAHASZ year-end', 'Hungary year-end singles chart', 'intitle:Hungary number-one singles', 'MAHASZ Single Top 40']) {
  const j = await safe('en search ' + q, () => api('en', { action: 'query', list: 'search', srsearch: q, srlimit: 25 }));
  out.hungaryDiscovery['en:' + q] = j?.query?.search?.map((s) => s.title) ?? j?.error ?? null;
}
for (const prefix of ['MAHASZ', 'Single Top 40', 'Rádiós Top 40', 'Top 40 slágerlista', 'Stream Top 40', 'Magyar slágerlista', 'A MAHASZ']) {
  const j = await safe('hu allpages ' + prefix, () => api('hu', { action: 'query', list: 'allpages', apprefix: prefix, aplimit: 200 }));
  out.hungaryDiscovery['hu-prefix:' + prefix] = (j?.query?.allpages ?? []).map((p) => p.title);
}
for (const prefix of ['List of number-one singles of', 'List of Hungarian', 'MAHASZ']) {
  const j = await safe('en allpages ' + prefix, () => api('en', { action: 'query', list: 'allpages', apprefix: prefix, aplimit: 200 }));
  out.hungaryDiscovery['en-prefix:' + prefix] = (j?.query?.allpages ?? []).map((p) => p.title).filter((t) => !t.startsWith('List of number-one singles of') || /Hungar/.test(t));
}
for (const cat of ['Kategória:Slágerlisták', 'Kategória:Magyar slágerlisták', 'Kategória:MAHASZ']) {
  const j = await safe('cat ' + cat, () => api('hu', { action: 'query', list: 'categorymembers', cmtitle: cat, cmlimit: 200 }));
  out.hungaryDiscovery[cat] = (j?.query?.categorymembers ?? []).map((m) => m.title);
}
save();
console.log(JSON.stringify(out.hungaryDiscovery, null, 1), out.errors ?? []);
