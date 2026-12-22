// Shared TIDAL layer for the game: login (PKCE), catalogue lookup, clip playback.
// Facts this relies on are documented in ROADMAP.md ("Verified facts about TIDAL").
import { init, initializeLogin, finalizeLogin, logout, credentialsProvider } from '@tidal-music/auth';
import { createAPIClient } from '@tidal-music/api';
import * as Player from '@tidal-music/player';
import { TIDAL_CLIENT_ID, REDIRECT_URI, SCOPES } from './config.js';
import { info, warn, error } from './log.js';

export let api = null;
export let user = null; // { username, country }
let countryCode = 'US';

export async function initTidal() {
  await init({ clientId: TIDAL_CLIENT_ID, credentialsStorageKey: 'throwback', scopes: SCOPES });
  Player.setCredentialsProvider(credentialsProvider);
  Player.setEventSender({ sendEvent() {} }); // same as TIDAL's own demo: no analytics batching
  api = createAPIClient(credentialsProvider);
  wirePlayerEvents();
  info('TIDAL ready', { player: Player.getPlayerVersion() });
}

// ---------- login ----------
export async function startLogin(returnTo = '') {
  const url = await initializeLogin({ redirectUri: REDIRECT_URI });
  if (returnTo) localStorage.setItem('throwback.returnTo', returnTo);
  info('Redirecting to TIDAL login');
  location.assign(url);
}

/** Handles ?code=… after the TIDAL redirect. Returns 'none' | 'ok' | 'handoff' | 'error'. */
export async function handleRedirect(query = location.search) {
  const p = new URLSearchParams(query);
  if (!p.has('code') && !p.has('error')) return 'none';
  if (p.has('error')) {
    error('TIDAL login returned an error', Object.fromEntries(p));
    history.replaceState(null, '', location.pathname);
    return 'error';
  }
  info('Back from TIDAL login, exchanging code…');
  try {
    await finalizeLogin(query);
    info('Login finalised');
    history.replaceState(null, '', location.pathname);
    return 'ok';
  } catch (e) {
    if (e?.errorCode === 'A0001') {
      // Login was started in the home-screen app (separate storage) but came back in Safari.
      warn('No pending login in this context → hand-off to home-screen app');
      return 'handoff';
    }
    error('finalizeLogin failed', e);
    history.replaceState(null, '', location.pathname);
    return 'error';
  }
}

/** Accepts a pasted redirect URL / query / bare code. */
export function pastedToQuery(text) {
  text = (text || '').trim();
  return text.includes('?') ? text.slice(text.indexOf('?')) : text.startsWith('code=') ? '?' + text : '?code=' + text;
}

export async function isLoggedIn() {
  try {
    const c = await credentialsProvider.getCredentials();
    return Boolean(c?.token && c?.userId);
  } catch { return false; }
}

export async function loadUser() {
  const { data, error: err, response } = await api.GET('/users/{id}', { params: { path: { id: 'me' } } });
  if (err) { error('GET /users/me failed', response?.status, err); return null; }
  const a = data.data.attributes ?? {};
  countryCode = a.country || countryCode;
  user = { username: a.username, country: a.country };
  info('User', user);
  return user;
}

export function doLogout() {
  try { Player.reset(); } catch {}
  logout();
}

// ---------- find songs in the catalogue ----------
const CACHE_KEY = 'throwback.tidalIds.v1';
const norm = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/&/g, ' and ').replace(/\(.*?\)|\[.*?\]/g, ' ').replace(/\b(feat|ft)\b.*$/, ' ')
  .replace(/[^a-z0-9]+/g, ' ').trim();

async function findTrack(s) {
  const r = await api.GET('/searchResults', {
    params: { query: { 'filter[query]': `${s.a} ${s.t}`, countryCode, explicitFilter: 'INCLUDE', include: ['tracks'] } },
  });
  if (r.error) throw new Error(`search ${r.response?.status} ${JSON.stringify(r.error)}`);
  const ids = (r.data.data?.[0]?.relationships?.tracks?.data ?? []).map((x) => x.id).slice(0, 8);
  const inc = new Map((r.data.included ?? []).filter((x) => x.type === 'tracks').map((x) => [x.id, x.attributes ?? {}]));
  const nt = norm(s.t), na = norm(s.a);
  const cands = ids
    .filter((id) => { const t = norm(inc.get(id)?.title ?? ''); return !t || t.startsWith(nt) || nt.startsWith(t); })
    .sort((x, y) => Boolean(inc.get(x)?.version) - Boolean(inc.get(y)?.version)); // prefer no "live"/"remix" version
  for (const id of cands.slice(0, 3)) {
    const d = await api.GET('/tracks/{id}', { params: { path: { id }, query: { include: ['artists'], countryCode } } });
    if (d.error) continue;
    const names = (d.data.included ?? []).filter((x) => x.type === 'artists').map((x) => norm(x.attributes?.name ?? ''));
    if (names.some((n) => n && (na.includes(n) || n.includes(na)))) return id;
  }
  return null;
}

/** Adds .tid to each song that is found on TIDAL (cached per country). Returns the found ones. */
export async function resolveSongs(songs, onProgress) {
  const cache = JSON.parse(localStorage.getItem(CACHE_KEY) || '{}');
  const queue = [...songs];
  let done = 0;
  const worker = async () => {
    while (queue.length) {
      const s = queue.shift();
      const key = `${countryCode}|${s.a}|${s.t}`;
      if (cache[key]) s.tid = cache[key];
      else {
        try { s.tid = await findTrack(s); } catch (e) { error('Lookup failed', s.a, '-', s.t, e); }
        if (s.tid) cache[key] = s.tid;
        else warn('Not found on TIDAL:', `${s.a} - ${s.t}`);
      }
      onProgress?.(++done, songs.length);
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  localStorage.setItem(CACHE_KEY, JSON.stringify(cache));
  const found = songs.filter((s) => s.tid);
  info(`TIDAL songs found: ${found.length}/${songs.length}`);
  return found;
}

// ---------- clip playback ----------
// WORKAROUND (see ROADMAP): TIDAL's audio CDN sends no CORS headers, but the player's
// <video> elements carry crossorigin="anonymous", so Safari stalls. Remove the attribute.
function stripCrossOrigin() {
  for (const id of ['video-one', 'video-two']) document.getElementById(id)?.removeAttribute('crossorigin');
}

let cur = null;      // callbacks of the clip currently owned by the game
let gen = 0;         // bumps on every start/stop so stale async steps bail out
let resetting = Promise.resolve();
const START_MS = 8000; // no sound this long after a load: the song counts as failed
let slowT = null;
let previewLen = null; // set once we learn the account only gets previews (~30 s)

function wirePlayerEvents() {
  Player.events.addEventListener('playback-state-change', (e) => {
    const st = e.detail.state;
    if (cur && st === 'PLAYING' && !cur.started) { clearTimeout(slowT); cur.started = true; cur.onPlaying?.(); }
  });
  Player.events.addEventListener('media-product-transition', (e) => {
    const c = e.detail.playbackContext;
    info('TIDAL stream', { id: c.actualProductId, presentation: c.actualAssetPresentation, duration: c.actualDuration, quality: c.actualAudioQuality, previewReason: c.previewReason });
  });
  Player.events.addEventListener('ended', (e) => {
    if (cur?.started && e.detail?.reason !== 'skip') cur.onEnded?.();
  });
  Player.events.addEventListener('error', (e) => { error('TIDAL player error', e.detail); cur?.onError?.(e.detail); });
  Player.events.addEventListener('streaming-privileges-revoked', () => {
    error('TIDAL stopped playback: the account started playing on another device');
    cur?.onError?.('streaming-privileges-revoked');
  });
}

/**
 * Plays track `tid` from `startSec` for the game. The game owns the clip timer; we report
 * onPlaying (audio really started), onEnded (stream ran out) and onError.
 * startSec < 0 means random: a fresh random start inside what we can stream for every card
 * (TIDAL gives this app 30 s previews). On a full stream the database start `st` is used as the base.
 * If the stream is a 30 s preview, the start moves earlier so the whole clip fits.
 */
export async function tidalStart(tid, startSec, clipSec, st, cb) {
  const my = ++gen;
  cur = { ...cb, started: false };
  const watch = () => { clearTimeout(slowT); slowT = setTimeout(() => { if (my === gen && cur && !cur.started) { error('TIDAL gave no sound in time', tid); cur.onError?.('timeout'); } }, START_MS); };
  watch();
  await resetting;
  if (my !== gen) return;
  stripCrossOrigin();
  const product = { productId: String(tid), productType: 'track', sourceId: 'throwback', sourceType: 'GAME' };
  const rnd = Math.random();
  const fit = (dur, full) => {
    const room = Math.max(0, dur - clipSec);
    if (startSec >= 0) return Math.min(startSec, room);
    // random: on a full track stay around the database start; on a preview use the whole preview
    if (full && st != null) return Math.round(Math.min(room, Math.max(0, st - 15 + rnd * 30)));
    return Math.round(rnd * room * 10) / 10;
  };
  let pos = previewLen ? fit(previewLen, false) : startSec >= 0 ? startSec : 0;
  try {
    info('TIDAL load', tid, 'at', pos, 's');
    await Player.load(product, pos);
    if (my !== gen) return;
    const ctx = Player.getPlaybackContext();
    const dur = ctx?.actualDuration || 0;
    if (ctx?.actualAssetPresentation === 'PREVIEW') previewLen = dur;
    const full = ctx?.actualAssetPresentation === 'FULL';
    if (dur && Math.abs(fit(dur, full) - pos) > 0.5) {
      pos = fit(dur, full);
      info(`Stream is ${Math.round(dur)} s (${ctx.actualAssetPresentation}) → reloading at ${pos} s so the clip fits`);
      watch();
      await Player.load(product, pos);
      if (my !== gen) return;
    }
    await Player.play();
  } catch (e) {
    if (my !== gen) return;
    if (e?.name === 'AbortError') return; // play() interrupted by a pause: harmless
    error('TIDAL playback failed', e);
    cb.onError?.(e);
  }
}

export function tidalPause() { try { Player.pause(); } catch (e) { error('pause failed', e); } }
export function tidalResume() { Player.play().catch((e) => { if (e?.name !== 'AbortError') error('resume failed', e); }); }
export function tidalStop() {
  gen++;
  clearTimeout(slowT);
  cur = null;
  try { Player.pause(); } catch {}
  // a reset that hangs must not block the next song
  resetting = Promise.race([Player.reset().catch(() => {}), new Promise((r) => setTimeout(r, 2000))]);
}
