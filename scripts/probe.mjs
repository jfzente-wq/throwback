// Inspect the structure of candidate Hungary chart pages (sections, tables) to pick a source.
import { writeFileSync, mkdirSync } from 'node:fs';
import * as cheerio from 'cheerio';
import { api, pageHTML } from './wiki.mjs';
const pages = [['hu', 'A Mahasz Single Top 40 listájának első helyezettjei'], ['hu', 'A Mahasz Rádiós Top 40 listájának első helyezettjei'],
  ['hu', 'Mahasz Rádiós Top 40'], ['hu', 'Single Top 40 lista'], ['hu', '1993 100 legnagyobb slágere'], ['hu', 'Mahasz Stream Top 40'],
  ['en', 'List of number-one singles of the 2000s (Hungary)'], ['en', 'List of number-one singles of the 2010s (Hungary)'],
  ['en', 'List of number-one singles of the 2020s (Hungary)'], ['en', 'Association of Hungarian Record Companies'], ['en', 'List of artists who reached number one in Hungary']];
const out = {};
for (const [lang, t] of pages) {
  try {
    const s = await api(lang, { action: 'parse', page: t, prop: 'sections', redirects: 1 });
    const html = await pageHTML(lang, t); const $ = cheerio.load(html ?? '');
    out[`${lang}:${t}`] = { sections: (s?.parse?.sections ?? []).map((x) => x.line.replace(/<[^>]+>/g, '')),
      tables: $('table.wikitable').map((i, tb) => ({ rows: $(tb).find('tr').length,
        head: $(tb).find('tr').first().text().replace(/\s+/g, ' ').trim().slice(0, 120),
        row2: $(tb).find('tr').eq(1).text().replace(/\s+/g, ' ').trim().slice(0, 160),
        caption: $(tb).find('caption').text().trim().slice(0, 80) })).get() };
  } catch (e) { out[`${lang}:${t}`] = { error: e.message }; }
}
// Song articles that mention Hungarian year-end charts (how widespread is that data?)
for (const q of ['"év végi" Mahasz', '"Year-end charts" "Hungary (Rádiós Top 40)"', '"Year-end charts" "Hungary (Single Top 40)"']) {
  const lang = q.startsWith('"év') ? 'hu' : 'en';
  const j = await api(lang, { action: 'query', list: 'search', srsearch: q, srlimit: 1, srinfo: 'totalhits' }).catch(() => null);
  out['hits ' + q] = j?.query?.searchinfo?.totalhits ?? j?.error?.code ?? null;
}
mkdirSync('data', { recursive: true });
writeFileSync('data/_probe.json', JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
