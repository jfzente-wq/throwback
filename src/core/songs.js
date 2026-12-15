// Song data for the design prototypes: same files, difficulty bands and deck rule as src/game.js.
/* global __DEMO__ */
const BASE = __DEMO__ ? './data/' : import.meta.env.BASE_URL + 'data/';
const MAX_PER_YEAR = 2, MAX_PER_ARTIST = 12, MAX_ARTIST_PER_DECK = 3;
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
const BANDS = { easy: ['easy'], normal: ['easy', 'normal'], hard: ['easy', 'normal', 'hard'] };
export const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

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
/** Verified songs of one category as {a: artist, t: title, y: year, tid, band, seed}. */
export async function loadSongs(cat) {
  blocked = blocked || await get('blocklist.json').catch(() => []);
  let list;
  if (cat === 'global') { v1 = v1 || await get('songs_v1.json'); list = Array.isArray(v1) ? v1 : v1.songs; }
  else { db = db || await get('db/game.json'); list = db.songs.filter(s => s.genres?.[cat]).map(s => ({ ...s, band: s.genres[cat].band, sc: s.genres[cat].score })); }
  return list.map((s, i) => ({ a: s.artist || s.a, t: s.title || s.t, y: s.year || s.y, tid: s.tidalId || s.tid, st: s.st, band: s.band, sc: s.sc, seed: i + 1 }))
    .filter(s => s.tid && s.y && !blocked.some(b => b.tid === s.tid || (b.a === s.a && b.t === s.t)));
}
export const pick = (songs, { diff, y0, y1 }) => songs.filter(s => BANDS[diff].includes(s.band) && s.y >= Math.min(y0, y1) && s.y <= Math.max(y0, y1));
/** Shuffled deck with at most 2 songs per year and 3 per artist (from each artist's top 12 in genre pools). */
export function buildDeck(pool) { return shuffle(capCount(capCount(shuffle(capPoolArtists(pool)), s => s.y, MAX_PER_YEAR), artistKey, MAX_ARTIST_PER_DECK)); } // second shuffle: the filters push rare years/artists to the end, where cards are drawn first
/** "Artist - Title (1985).mp3" files. */
export function parseFiles(files) {
  const ok = []; let bad = 0;
  for (const f of files) {
    const r = f.name.replace(/\.[^.]+$/, '').match(/^(.+?)\s+-\s+(.+?)\s*(?:[([]\s*(\d{4})\s*[)\]]|-\s*(\d{4}))$/);
    if (r) ok.push({ a: r[1].trim(), t: r[2].trim(), y: +(r[3] || r[4]), src: URL.createObjectURL(f) }); else bad++;
  }
  return { ok, bad };
}
