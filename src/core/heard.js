// Songs played on this device, so they do not come back soon: {n: number of the game, s: {tidal id: game it was last heard in}}.
// Stored only in this browser (localStorage), never sent anywhere.
const KEY = 'throwback.heard';
let mem = { n: 0, s: {} };
try { const o = JSON.parse(localStorage.getItem(KEY)); if (o && Number.isInteger(o.n) && o.s && typeof o.s === 'object') mem = o; } catch { /* private mode or damaged: start empty */ }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch { /* private mode */ } };
export const newGame = () => { mem.n++; };
export const heard = s => { if (s?.tid && mem.s[s.tid] !== mem.n) { mem.s[s.tid] = mem.n; save(); } };
/** Songs in playing order: new ones first, then the heard ones, longest ago first. `list` must be shuffled: equal songs keep its order. */
export const freshFirst = list => { const at = s => mem.s[s.tid] || 0; return [...list].sort((a, b) => at(a) - at(b)); };