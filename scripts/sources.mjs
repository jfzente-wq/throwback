// Where each category's year-end charts live on Wikipedia, and how to read their tables.
import * as cheerio from 'cheerio';
import { pageHTML, existing } from './wiki.mjs';

const clean = (s) => s.replace(/\[\d+\]|\[[a-z]\]/g, '').replace(/\s+/g, ' ').replace(/^["“”']+|["“”']+$/g, '').trim();

/** Link target (article title) of an <a> in rendered HTML, null for red links / non-articles. */
function linkTitle($, a) {
  const el = $(a);
  if (el.hasClass('new')) return null;
  const href = el.attr('href') || '';
  if (!href.startsWith('/wiki/') || href.includes(':')) return null;
  return decodeURIComponent(href.slice(6).split('#')[0]).replace(/_/g, ' ');
}

/**
 * Generic year-end table reader: finds the first table with a rank column, a title column and an
 * artist column. Returns [{chartYear, rank, title, artist, article, problem}].
 */
function readTable(html, year, { titleCol, artistCol }) {
  const $ = cheerio.load(html);
  const out = [];
  const table = $('table.wikitable').filter((_, t) => $(t).find('tr').length > 10).first();
  let lastRank = 0;
  table.find('tr').each((_, tr) => {
    const cells = $(tr).children('td,th');
    if (cells.length < 3) return;
    const rankTxt = clean($(cells[0]).text());
    if (!/^\d+$/.test(rankTxt)) return;
    const rank = +rankTxt;
    if (rank <= lastRank) return; // guard against a second table/section
    lastRank = rank;
    const tCell = $(cells[titleCol]), aCell = $(cells[artistCol]);
    const links = tCell.find('a').toArray().map((a) => linkTitle($, a)).filter(Boolean);
    const title = clean(tCell.text());
    let problem = null;
    if (/["”]\s*\/\s*["“]|" \/ "/.test(tCell.text()) || links.length > 1) problem = 'double A-side / two songs in one chart entry';
    out.push({ chartYear: year, rank, title, artist: clean(aCell.text()), article: problem ? null : links[0] ?? null, problem });
  });
  return out;
}

export const SOURCES = {
  global: {
    lang: 'en',
    async years() {
      const ys = Array.from({ length: new Date().getUTCFullYear() - 1959 }, (_, i) => 1959 + i);
      const ex = await existing('en', ys.map((y) => `Billboard Year-End Hot 100 singles of ${y}`));
      return ys.filter((y) => ex.get(`Billboard Year-End Hot 100 singles of ${y}`));
    },
    async rows(y) {
      const html = await pageHTML('en', `Billboard Year-End Hot 100 singles of ${y}`);
      return html ? readTable(html, y, { titleCol: 1, artistCol: 2 }) : null;
    },
  },
  hungary: {
    lang: 'hu',
    async years() { throw new Error('Hungary source not configured yet (waiting for coverage results)'); },
    async rows() { return null; },
  },
};
