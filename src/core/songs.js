// Song data for the design prototypes: same files, difficulty bands and deck rule as src/game.js.
/* global __DEMO__ */
const BASE = __DEMO__ ? './data/' : import.meta.env.BASE_URL + 'data/';
const MAX_PER_YEAR = 2;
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
  else { db = db || await get('db/game.json'); list = db.songs.filter(s => s.genres?.[cat]).map(s => ({ ...s, band: s.genres[cat].band })); }
  return list.map((s, i) => ({ a: s.artist || s.a, t: s.title || s.t, y: s.year || s.y, tid: s.tidalId || s.tid, st: s.st, band: s.band, seed: i + 1 }))
    .filter(s => s.tid && s.y && !blocked.some(b => b.tid === s.tid || (b.a === s.a && b.t === s.t)));
}
export const pick = (songs, { diff, y0, y1 }) => songs.filter(s => BANDS[diff].includes(s.band) && s.y >= Math.min(y0, y1) && s.y <= Math.max(y0, y1));
/** Shuffled deck with at most 2 songs per year. */
export function buildDeck(pool) { const n = {}; return shuffle(shuffle(pool.map(s => ({ ...s }))).filter(s => (n[s.y] = (n[s.y] || 0) + 1) <= MAX_PER_YEAR)); } // second shuffle: the filter pushes rare years to the end, where cards are drawn first
/** "Artist - Title (1985).mp3" files. */
export function parseFiles(files) {
  const ok = []; let bad = 0;
  for (const f of files) {
    const r = f.name.replace(/\.[^.]+$/, '').match(/^(.+?)\s+-\s+(.+?)\s*(?:[([]\s*(\d{4})\s*[)\]]|-\s*(\d{4}))$/);
    if (r) ok.push({ a: r[1].trim(), t: r[2].trim(), y: +(r[3] || r[4]), src: URL.createObjectURL(f) }); else bad++;
  }
  return { ok, bad };
}
