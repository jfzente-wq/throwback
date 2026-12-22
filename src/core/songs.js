// Song data for the design prototypes: same files, difficulty bands and deck rule as src/game.js.
/* global __DEMO__ */
import { freshFirst } from './heard.js';
const BASE = __DEMO__ ? './data/' : import.meta.env.BASE_URL + 'data/';
// Songs per year: 2, but a genre of a few years (phonk, British Invasion) would run out of cards, so a short deck may take 3 or 4.
const PER_YEAR = [2, 3, 4], MIN_DECK = 36, MAX_PER_ARTIST = 12, MAX_ARTIST_PER_DECK = 3;
const artistKey = s => String(s.a || '').trim().toLowerCase();
const capCount = (list, key, max) => { const n = {}; return list.filter(s => (n[key(s)] = (n[key(s)] || 0) + 1) <= max); };
const capPoolArtists = list => {
  if (!list.some(s => typeof s.sc === 'number')) return list.map(s => ({ ...s }));
  const by = new Map();
  for (const s of list) { const k = artistKey(s); if (!by.has(k)) by.set(k, []); by.get(k).push({ ...s }); }
  const out = [];
  for (const g of by.values()) { if (g.length > MAX_PER_ARTIST) g.sort((a, b) => (b.sc ?? -1) - (a.sc ?? -1)); out.push(...g.slice(0, MAX_PER_ARTIST)); }
  return out;
};
const BANDS = { easy: ['easy'], normal: ['easy', 'normal'], hard: ['easy', 'normal', 'hard'], fan: ['easy', 'normal', 'hard', 'fan'] };
const BAND_RANK = { easy: 0, normal: 1, hard: 2, fan: 3 };
export const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

// A soundtrack song shows the film, game or show it is from first ("Top Gun: Danger Zone"): that is what most players know.
// Not when the title already names it ("Theme from Shaft"). A long title is cut at the end, so the film stays readable.
const plain = x => String(x).toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, ' ').trim();
// Looks cut "(...)" and " - ..." off long titles, so a film named only there moves to the front.
export const withFrom = (t, from) => {
  if (!from) return t;
  const f = ` ${plain(from)} `, core = t.replace(/\s*[([].*$/, '').replace(/\s+-\s+.*$/, '');
  const c = ` ${plain(core)} `;
  // the title names the film, or is the film's own name minus a part ("Conquest of Paradise" from "1492: Conquest of Paradise")
  if (!plain(core) || c.includes(f) || (c.length > 9 && f.includes(c))) return t;
  const rest = t.replace(/\s*[([][^)\]]*[)\]]/g, m => ` ${plain(m)} `.includes(f) ? '' : m).trim();
  return `${from}: ${rest || t}`;
};
let db = null, v1 = null, blocked = null;
const get = async f => { const r = await fetch(BASE + f); if (!r.ok) throw new Error(`${f}: HTTP ${r.status}`); return r.json(); };

/** [{id, label, songs, span:[from,to], parent, children:[ids]}], parents by size, children directly after their parent. */
export async function loadCategories() {
  db = db || await get('db/game.json');
  const G = db.genres, size = (a, b) => G[b].songs - G[a].songs, out = [{ id: 'global', label: 'US charts', songs: null, span: null, parent: null, children: [] }];
  const row = id => ({ id, label: G[id].label, songs: G[id].songs, span: G[id].span || G[id].years, parent: G[G[id].parent] ? G[id].parent : null, children: (G[id].children || []).filter(c => G[c]) });
  for (const id of Object.keys(G).filter(i => !G[G[i].parent]).sort(size)) { out.push(row(id)); for (const c of row(id).children.sort(size)) out.push(row(c)); }
  return out;
}
/** Verified songs of one or more categories as {a: artist, t: title, y: year, tid, band, sc, seed, cats: {category: score}}. */
export async function loadSongs(catOrCats) {
  blocked = blocked || await get('blocklist.json').catch(() => []);
  const ids = (Array.isArray(catOrCats) ? catOrCats : [catOrCats]).filter(Boolean);
  const byKey = new Map();
  const add = (s, cat) => {
    const a = s.artist || s.a, t = s.title || s.t, y = s.year || s.y, tid = s.tidalId || s.tid;
    if (!tid || !y || blocked.some(b => b.tid === tid || (b.a === a && b.t === t))) return;
    const k = tid || `${String(a || '').trim().toLowerCase()}|${String(t || '').trim().toLowerCase()}`;
    const prev = byKey.get(k);
    if (!prev) { byKey.set(k, { a, t: withFrom(t, s.from), y, tid, st: s.st, band: s.band, sc: s.sc, cats: { [cat]: s.sc } }); return; }
    prev.cats[cat] = s.sc;
    if ((BAND_RANK[s.band] ?? 9) < (BAND_RANK[prev.band] ?? 9)) prev.band = s.band;
    if (typeof s.sc === 'number' && (typeof prev.sc !== 'number' || s.sc > prev.sc)) prev.sc = s.sc;
  };
  for (const cat of ids) {
    if (cat === 'global') { v1 = v1 || await get('songs_v1.json'); for (const s of (Array.isArray(v1) ? v1 : v1.songs)) add(s, cat); }
    else { db = db || await get('db/game.json'); for (const s of db.songs) if (s.genres?.[cat]) add({ ...s, band: s.genres[cat].band, sc: s.genres[cat].score }, cat); }
  }
  return [...byKey.values()].map((s, i) => ({ ...s, seed: i + 1 }));
}
export const pick = (songs, { diff, y0, y1 }) => songs.filter(s => BANDS[diff].includes(s.band) && s.y >= Math.min(y0, y1) && s.y <= Math.max(y0, y1));
/**
 * Shuffled deck with at most 2 songs per year (3 or 4 when the deck would have fewer than MIN_DECK cards) and 3 per artist (from each artist's top 12 in genre pools).
 * Songs heard in earlier games on this device come last (heard.js), and only fill the places new songs leave.
 * Several categories: each one gets the same number of cards whatever its size, and the order is mixed by mixTurns().
 * The deck is drawn from the end, so the order is laid out from the end too: when a small category runs out, only
 * the last cards of a long game come from the others alone.
 */
export function buildDeck(pool) {
  let deck = [];
  for (const n of PER_YEAR) { deck = deckOf(pool, n); if (deck.length >= MIN_DECK) break; }
  return deck;
}
function deckOf(pool, perYear) {
  const ids = [...new Set(pool.flatMap(s => Object.keys(s.cats || {})))];
  // second shuffle: the filters push rare years/artists to one end
  if (ids.length < 2) return freshFirst(shuffle(capCount(capCount(freshFirst(shuffle(capPoolArtists(pool))), s => s.y, perYear), artistKey, MAX_ARTIST_PER_DECK))).reverse();
  const used = new Set(), years = {}, artists = {};
  const open = s => !used.has(s.tid) && (years[s.y] || 0) < perYear && (artists[artistKey(s)] || 0) < MAX_ARTIST_PER_DECK;
  let turn = ids.map(id => ({ got: [], left: freshFirst(shuffle(capPoolArtists(pool.filter(s => id in s.cats).map(s => ({ ...s, sc: s.cats[id] }))))) }));
  const all = turn;
  while (turn.length) {
    for (const c of shuffle(turn)) {
      c.left = c.left.filter(open);
      const s = c.left.shift(); if (!s) continue;
      used.add(s.tid); years[s.y] = (years[s.y] || 0) + 1; artists[artistKey(s)] = (artists[artistKey(s)] || 0) + 1; c.got.push(s);
    }
    turn = turn.filter(c => c.left.length);
  }
  for (const c of all) c.got = freshFirst(shuffle(c.got)); // rare years are picked last: spread them over the category's turns
  return mixTurns(all.map(c => c.got)).reverse();
}
/**
 * One random order for the cards of several categories. The teams draw in turns, so each team sees every second card:
 * the same category comes at most twice in a row on the table AND at most twice in a row for one team, and no
 * category gets more than two cards ahead of another while both have cards left.
 */
export function mixTurns(piles) {
  const n = piles.map(() => 0), from = [], out = [];
  for (;;) {
    const left = piles.map((_, c) => c).filter(c => n[c] < piles[c].length); if (!left.length) return out;
    const low = Math.min(...left.map(c => n[c])), i = from.length, was = (c, k) => from[i - k] === c;
    const fresh = c => !(was(c, 1) && was(c, 2)) && !(was(c, 2) && was(c, 4));
    // a song can be in several of the chosen genres (pop and rock): avoid streaks of those too where possible
    const has = (g, k) => out[i - k]?.cats && g in out[i - k].cats;
    const pure = c => !Object.keys(piles[c][n[c]].cats || {}).some(g => (has(g, 1) && has(g, 2)) || (has(g, 2) && has(g, 4)));
    let can = left.filter(c => fresh(c) && pure(c) && n[c] <= low + 1); if (!can.length) can = left.filter(c => fresh(c) && n[c] <= low + 1); if (!can.length) can = left.filter(fresh); if (!can.length) can = left;
    const w = can.map(c => (was(c, 1) ? .4 : 1) * (was(c, 2) ? .4 : 1)); let r = Math.random() * w.reduce((a, b) => a + b, 0), k = 0;
    while (k < can.length - 1 && (r -= w[k]) >= 0) k++;
    const c = can[k]; from.push(c); out.push(piles[c][n[c]++]);
  }
}
