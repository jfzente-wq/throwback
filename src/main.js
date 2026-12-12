import { init, initializeLogin, finalizeLogin, logout, credentialsProvider } from '@tidal-music/auth';
import { createAPIClient } from '@tidal-music/api';
import * as Player from '@tidal-music/player';
import { TIDAL_CLIENT_ID, REDIRECT_URI, SCOPES, SEARCH_QUERY, CLIP_START_S, CLIP_LENGTH_S } from './config.js';
import { info, warn, error, installGlobalHandlers } from './log.js';

const $ = (id) => document.getElementById(id);
const show = (id, on = true) => { $(id).hidden = !on; };

const isStandalone = window.navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
const CLIENT_ID_KEY = 'throwback.clientId';

let api;
let countryCode = 'US';

// ---------- boot ----------
installGlobalHandlers();
boot().catch((e) => error('Boot failed', e));

async function boot() {
  $('mode').textContent = isStandalone ? 'Running as home-screen app' : 'Running in a Safari tab';
  $('queryLabel').textContent = SEARCH_QUERY;
  info('Boot', { build: __BUILD__, standalone: isStandalone, url: location.href, redirectUri: REDIRECT_URI, ua: navigator.userAgent });
  info('SDK versions', { player: Player.getPlayerVersion() });

  const clientId = TIDAL_CLIENT_ID || localStorage.getItem(CLIENT_ID_KEY) || '';
  if (!clientId) {
    warn('No Client ID configured');
    show('setup'); show('auth', false);
    $('saveClientId').onclick = () => {
      const v = $('clientIdInput').value.trim();
      if (!v) return;
      localStorage.setItem(CLIENT_ID_KEY, v);
      location.reload();
    };
    return;
  }
  info('Client ID', clientId.slice(0, 4) + '…', TIDAL_CLIENT_ID ? '(built in)' : '(from this device)');

  await init({ clientId, credentialsStorageKey: 'throwback', scopes: SCOPES });
  info('Auth SDK initialised', { scopes: SCOPES });

  Player.setCredentialsProvider(credentialsProvider);
  // Same as TIDAL's own player demo: no analytics event batching in this test.
  Player.setEventSender({ sendEvent() {} });
  wirePlayerEvents();
  api = createAPIClient(credentialsProvider);

  wireAuthButtons();

  const params = new URLSearchParams(location.search);
  if (params.has('code') || params.has('error')) {
    await handleRedirect(location.search);
  }

  await refreshLoginState();
}

// ---------- auth ----------
function wireAuthButtons() {
  $('loginBtn').onclick = startLogin;
  $('useHere').onclick = startLogin;
  $('logoutBtn').onclick = async () => {
    info('Logging out');
    try { await Player.reset(); } catch {}
    logout();
    location.replace(import.meta.env.BASE_URL);
  };
  $('pasteCode').onclick = async () => {
    try {
      const text = await navigator.clipboard.readText();
      info('Read clipboard', `(${text.length} chars)`);
      await usePastedCode(text);
    } catch (e) {
      error('Clipboard read failed — paste into the text box instead', e);
    }
  };
  $('useCode').onclick = () => usePastedCode($('codeInput').value);
}

async function startLogin() {
  try {
    const url = await initializeLogin({ redirectUri: REDIRECT_URI });
    info('Redirecting to TIDAL login', url.split('?')[0]);
    location.assign(url);
  } catch (e) {
    error('initializeLogin failed', e);
  }
}

async function handleRedirect(query) {
  const params = new URLSearchParams(query);
  if (params.has('error')) {
    error('TIDAL login returned an error', Object.fromEntries(params));
    history.replaceState(null, '', import.meta.env.BASE_URL);
    return;
  }
  info('Back from TIDAL login, exchanging code…');
  try {
    await finalizeLogin(query);
    info('Login finalised');
    history.replaceState(null, '', import.meta.env.BASE_URL);
  } catch (e) {
    if (e?.errorCode === 'A0001') {
      // No PKCE verifier in this browser's storage: login was started in the
      // home-screen app (separate storage) but came back here in Safari.
      warn('No pending login in this context → showing hand-off to home-screen app');
      showHandoff(query);
    } else {
      error('finalizeLogin failed', e);
      history.replaceState(null, '', import.meta.env.BASE_URL);
    }
  }
}

function showHandoff(query) {
  show('handoff'); show('auth', false);
  $('copyCode').onclick = async () => {
    try {
      await navigator.clipboard.writeText(location.origin + import.meta.env.BASE_URL + query);
      $('copyCode').textContent = 'Copied ✓ — now open the home-screen app';
      info('Login code copied');
    } catch (e) {
      error('Copy failed', e);
    }
  };
}

async function usePastedCode(text) {
  text = (text || '').trim();
  if (!text) return warn('Nothing to paste');
  const q = text.includes('?') ? text.slice(text.indexOf('?')) : text.startsWith('code=') ? '?' + text : '?code=' + text;
  await handleRedirect(q);
  await refreshLoginState();
}

async function refreshLoginState() {
  let creds;
  try {
    creds = await credentialsProvider.getCredentials();
  } catch (e) {
    info('Not logged in', e?.errorCode ?? e?.message ?? e);
  }
  const loggedIn = Boolean(creds?.token && creds?.userId);
  show('loggedOut', !loggedIn);
  show('loggedIn', loggedIn);
  show('searchSec', loggedIn);
  if (!loggedIn) return;

  info('Logged in', { userId: creds.userId, grantedScopes: creds.grantedScopes, expires: creds.expires && new Date(creds.expires).toISOString() });
  await loadUser(creds.userId);
  await runSearch();
}

async function loadUser(userId) {
  const { data, error: err, response } = await api.GET('/users/{id}', { params: { path: { id: 'me' } } });
  if (err) {
    error('GET /users/me failed', response?.status, err);
    $('userInfo').textContent = `User ID ${userId} (profile unavailable, see log)`;
    return;
  }
  const a = data.data.attributes ?? {};
  countryCode = a.country || countryCode;
  info('User', { username: a.username, country: a.country, developerAccessTier: a.developerAccessTier });
  $('userInfo').innerHTML = '';
  $('userInfo').append(
    line('User', a.username ?? '(none)'),
    line('Country', a.country ?? '?'),
    line('User ID', userId),
  );
}

// ---------- search ----------
async function runSearch() {
  $('results').innerHTML = '<li class="muted">Searching…</li>';
  info('Search', SEARCH_QUERY, { countryCode });
  // Current API: GET /searchResults?filter[query]=… returns one searchResults resource
  // whose "tracks" relationship lists the hits in ranked order.
  const s = await api.GET('/searchResults', {
    params: { query: { 'filter[query]': SEARCH_QUERY, countryCode, explicitFilter: 'INCLUDE', include: ['tracks'] } },
  });
  if (s.error) {
    error('Search failed', s.response?.status, s.error);
    $('results').innerHTML = '<li class="err">Search failed (see log)</li>';
    return;
  }
  const result = s.data.data?.[0];
  let ids = (result?.relationships?.tracks?.data ?? []).map((x) => x.id);
  if (!ids.length) ids = (s.data.included ?? []).filter((r) => r.type === 'tracks').map((r) => r.id);
  info('Search result', { searchId: result?.id, trackHits: ids.length });
  ids = ids.slice(0, 3);
  info('Top track IDs', ids);
  if (!ids.length) { $('results').innerHTML = '<li>No results</li>'; return; }

  const docs = await Promise.all(ids.map((id) => api.GET('/tracks/{id}', {
    params: { path: { id }, query: { include: ['albums', 'artists'], countryCode } },
  })));
  const inc = new Map();
  const byId = new Map();
  docs.forEach((t, i) => {
    if (t.error) return error('Track details failed', ids[i], t.response?.status, t.error);
    byId.set(t.data.data.id, t.data.data);
    for (const r of t.data.included ?? []) inc.set(r.type + ':' + r.id, r);
  });
  const tracks = ids.map((id) => byId.get(id)).filter(Boolean).map((tr) => {
    const artists = (tr.relationships?.artists?.data ?? []).map((r) => inc.get('artists:' + r.id)?.attributes?.name).filter(Boolean);
    const album = inc.get('albums:' + tr.relationships?.albums?.data?.[0]?.id)?.attributes;
    return {
      id: tr.id,
      title: tr.attributes.title + (tr.attributes.version ? ` (${tr.attributes.version})` : ''),
      artist: artists.join(', ') || '?',
      album: album?.title ?? '?',
      releaseDate: album?.releaseDate ?? '?',
      duration: tr.attributes.duration,
    };
  });
  info('Results', tracks);

  $('results').innerHTML = '';
  for (const tr of tracks) {
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.className = 'result';
    b.dataset.id = tr.id;
    b.innerHTML = `<b></b><span></span><span class="muted"></span>`;
    b.children[0].textContent = tr.title;
    b.children[1].textContent = `${tr.artist} — ${tr.album}`;
    b.children[2].textContent = `Released ${tr.releaseDate} · ${isoDur(tr.duration)} · ID ${tr.id}`;
    if (usedTracks.has(tr.id)) markUsed(b);
    b.onclick = () => startClip(tr, b);
    li.append(b);
    $('results').append(li);
  }
}

// ---------- player / clip ----------
const usedTracks = new Set(); // game rule: a clip plays once, no restart
let clip = null; // { id, state, startPos, timer }

function wirePlayerEvents() {
  for (const type of ['playback-state-change', 'media-product-transition', 'ended', 'error',
    'streaming-privileges-revoked', 'playback-quality-changed', 'preload-request', 'device-change']) {
    Player.events.addEventListener(type, (e) => {
      (type === 'error' ? error : info)('Player event: ' + type, e.detail ?? '');
      if (type === 'playback-state-change') onState(e.detail.state);
      if (type === 'media-product-transition') showContext(e.detail.playbackContext);
      if ((type === 'ended' || type === 'streaming-privileges-revoked') && clip) endClip(type);
      if (type === 'error' && clip && clip.state === 'loading') endClip('player error');
    });
  }
  $('pauseBtn').onclick = onPauseButton;
  $('beepBtn').onclick = testTone;
  $('searchBtn').onclick = () => { info('User: search again (already-played clips stay locked)'); runSearch(); };
  $('expBtn').onclick = experiment;

  // Media events don't bubble, but they can be captured at document level.
  // This shows what the player's hidden <video> elements are really doing.
  const quiet = new Set(['timeupdate', 'progress']);
  for (const type of ['loadstart', 'loadedmetadata', 'loadeddata', 'canplay', 'canplaythrough', 'play', 'playing',
    'pause', 'waiting', 'stalled', 'suspend', 'seeking', 'seeked', 'error', 'abort', 'emptied', 'ended',
    'volumechange', 'timeupdate', 'encrypted', 'webkitneedkey']) {
    let n = 0;
    document.addEventListener(type, (e) => {
      const el = e.target;
      if (!(el instanceof HTMLMediaElement) || el.id === 'beep' || el.id === 'exp') return;
      if (quiet.has(type) && ++n > 3) return; // only the first few
      (type === 'error' ? error : info)(`media ${el.id}: ${type}`, mediaState(el));
      if (type === 'loadedmetadata') inspectManifest(el.currentSrc || el.src);
    }, true);
  }
}

// Diagnostics: decode the HLS manifest the player handed to Safari and test-fetch
// what it points to, to see why no audio data ever buffers.
const inspected = new Set();
let lastManifest = null;

// Experiment: play the same manifest in a plain <audio> WITHOUT crossorigin,
// to test whether the CDN's missing CORS headers are what blocks playback.
async function experiment() {
  if (!lastManifest) return warn('Play a track first');
  if (clip && clip.state !== 'done') await endClip('experiment');
  const a = $('exp');
  for (const t of ['loadedmetadata', 'canplay', 'playing', 'waiting', 'stalled', 'error', 'timeupdate']) {
    a.addEventListener(t, () => (t === 'error' ? error : info)('exp audio: ' + t, mediaState(a)), { once: true });
  }
  a.src = lastManifest;
  try { await a.play(); info('exp audio play() resolved — do you hear music?'); }
  catch (e) { error('exp audio play() failed', e); }
  setTimeout(() => { info('exp audio after 5 s', mediaState(a)); a.pause(); }, 5000);
}
async function inspectManifest(src) {
  if (!src.startsWith('data:') || inspected.has(src)) return;
  inspected.add(src);
  lastManifest = src;
  $('expBtn').disabled = false;
  try {
    const comma = src.indexOf(',');
    const meta = src.slice(0, comma);
    const body = src.slice(comma + 1);
    const text = meta.endsWith(';base64') ? new TextDecoder().decode(Uint8Array.from(atob(body), (c) => c.charCodeAt(0))) : decodeURIComponent(body);
    info('Manifest (decoded, ' + text.length + ' chars):\n' + text.slice(0, 1500));
    await probe(text, src, 0);
  } catch (e) {
    error('Manifest inspect failed', e);
  }
}
async function probe(playlist, baseUrl, depth) {
  const lines = playlist.split('\n').map((l) => l.trim());
  const keyLine = lines.find((l) => l.startsWith('#EXT-X-KEY') || l.startsWith('#EXT-X-SESSION-KEY'));
  if (keyLine) info('Encryption line:', keyLine.slice(0, 200));
  const mapUri = lines.find((l) => l.startsWith('#EXT-X-MAP'))?.match(/URI="([^"]+)"/)?.[1];
  const first = lines.find((l) => l && !l.startsWith('#'));
  for (const u of [mapUri, first].filter(Boolean)) {
    let url;
    try { url = new URL(u, baseUrl.startsWith('data:') ? undefined : baseUrl).href; }
    catch { warn('Relative URI inside a data: manifest (Safari cannot resolve it):', u.slice(0, 120)); continue; }
    try {
      const r = await fetch(url, { mode: 'cors' });
      const ct = r.headers.get('content-type') || '';
      info(`Probe fetch ${r.status} ${ct}`, url.slice(0, 120), 'ACAO=' + r.headers.get('access-control-allow-origin'));
      if (depth < 1 && (ct.includes('mpegurl') || url.includes('.m3u8'))) {
        const sub = await r.text();
        info('Sub-playlist:\n' + sub.slice(0, 1000));
        await probe(sub, url, depth + 1);
      }
    } catch (e) {
      error('Probe fetch FAILED (likely CORS or network block)', url.slice(0, 120), e);
    }
  }
}

// WORKAROUND: the TIDAL player creates its <video> elements with crossorigin="anonymous",
// but TIDAL's audio CDN (sp-ad-fa.audio.tidal.com) sends no CORS headers, so Safari
// refuses every segment and playback stalls forever. Without the attribute it plays.
// We only change the DOM attribute; the SDK itself is unmodified.
function stripCrossOrigin() {
  for (const id of ['video-one', 'video-two']) {
    const el = document.getElementById(id);
    if (el?.hasAttribute('crossorigin')) {
      el.removeAttribute('crossorigin');
      info(`Removed crossorigin from #${id} (CDN has no CORS headers)`);
    }
  }
}

function mediaState(el = Player.getMediaElement()) {
  if (!el) return 'no media element';
  const b = el.buffered;
  const ranges = Array.from({ length: b.length }, (_, i) => `${b.start(i).toFixed(1)}-${b.end(i).toFixed(1)}`).join(',');
  return {
    id: el.id, readyState: el.readyState, networkState: el.networkState, paused: el.paused,
    t: +el.currentTime.toFixed(2), dur: el.duration, muted: el.muted, vol: el.volume, buffered: ranges || 'none',
    err: el.error ? `${el.error.code} ${el.error.message}` : null, src: (el.currentSrc || el.src || '').slice(0, 40),
  };
}

// Plays a short generated tone through a plain <audio>: proves the iPad's sound works at all.
function testTone() {
  const rate = 22050, secs = 0.6, n = rate * secs;
  const buf = new DataView(new ArrayBuffer(44 + n * 2));
  const w = (o, str) => [...str].forEach((c, i) => buf.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); buf.setUint32(4, 36 + n * 2, true); w(8, 'WAVEfmt ');
  buf.setUint32(16, 16, true); buf.setUint16(20, 1, true); buf.setUint16(22, 1, true);
  buf.setUint32(24, rate, true); buf.setUint32(28, rate * 2, true); buf.setUint16(32, 2, true); buf.setUint16(34, 16, true);
  w(36, 'data'); buf.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) buf.setInt16(44 + i * 2, Math.sin(i / rate * 2 * Math.PI * 660) * 12000 * Math.min(1, (n - i) / 2000), true);
  const a = $('beep');
  a.src = URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
  a.play().then(() => info('Test tone playing — did you hear a beep?')).catch((e) => error('Test tone failed', e));
}

async function startClip(track, btn) {
  if (usedTracks.has(track.id)) return warn('Clip already used — no restarts (game rule)');
  if (clip && clip.state !== 'done') await endClip('switched to another track');
  usedTracks.add(track.id);
  markUsed(btn);
  clip = { id: track.id, state: 'loading', startPos: null, timer: null };

  show('playerSec');
  $('nowPlaying').textContent = `${track.title} — ${track.artist}`;
  $('streamInfo').textContent = 'Loading…';
  $('clipStatus').textContent = 'Loading stream…';
  setPauseButton('Loading…', true);
  setProgress(0);

  stripCrossOrigin();
  const product = { productId: track.id, productType: 'track', sourceId: 'throwback-poc', sourceType: 'SEARCH' };
  let target = CLIP_START_S;
  try {
    info('Player.load', product.productId, 'at', target, 's');
    await Player.load(product, target);
    const ctx = Player.getPlaybackContext();
    if (ctx?.actualAssetPresentation === 'PREVIEW' && ctx.actualDuration < CLIP_START_S + CLIP_LENGTH_S) {
      warn(`Got a PREVIEW of ${ctx.actualDuration}s — too short to start at ${CLIP_START_S}s, reloading from 0s`);
      target = 0;
      await Player.load(product, 0);
    }
    clip.target = target;
  } catch (e) {
    error('Player.load failed', e);
    return endClip('load failed');
  }
  await tryPlay();
}

async function tryPlay() {
  try {
    info('Player.play');
    await Player.play();
    info('Player.play resolved', mediaState());
  } catch (e) {
    (e?.name === 'AbortError' ? info : error)('Player.play ended early', e);
  }
  // iPadOS may block audio that doesn't start directly from a tap; offer a tap.
  setTimeout(() => {
    if (clip && clip.state === 'loading' && Player.getPlaybackState() !== 'PLAYING') {
      warn('Playback did not start automatically (autoplay block?) → tap "Start clip"');
      $('clipStatus').textContent = 'Tap the big button to start';
      setPauseButton('▶ Start clip', false);
    }
  }, 2500);
}

function onState(state) {
  if (!clip || clip.state === 'done') return;
  if (state === 'PLAYING') {
    const pos = Player.getAssetPosition();
    if (clip.startPos === null) {
      info('Playback started at position', pos.toFixed(2), 's (wanted', clip.target, ')');
      if (Math.abs(pos - clip.target) > 2) {
        warn('Start position ignored by player → seeking to', clip.target);
        Player.seek(clip.target).catch((e) => error('seek failed', e));
        clip.startPos = clip.target;
      } else {
        clip.startPos = pos;
      }
      clip.timer = setInterval(tick, 200);
    }
    clip.state = 'playing';
    setPauseButton('Pause', false);
    $('clipStatus').textContent = 'Playing';
  } else if (state === 'NOT_PLAYING' && clip.state === 'playing') {
    clip.state = 'paused';
    setPauseButton('Resume', false);
    $('clipStatus').textContent = 'Paused';
  } else if (state === 'STALLED') {
    $('clipStatus').textContent = 'Buffering…';
  }
}

function tick() {
  if (!clip || clip.startPos === null) return;
  const pos = Player.getAssetPosition();
  if (clip.state === 'playing') {
    clip.ticks = (clip.ticks || 0) + 1;
    if (clip.ticks % 10 === 0) info('pos', pos.toFixed(2), mediaState()); // every 2 s
  }
  const played = pos - clip.startPos;
  setProgress(played / CLIP_LENGTH_S);
  if (played >= CLIP_LENGTH_S) endClip('15 s reached');
}

async function onPauseButton() {
  if (!clip || clip.state === 'done') return;
  if (clip.state === 'playing') {
    info('User: pause');
    Player.pause();
  } else {
    info('User: play/resume');
    try { await Player.play(); } catch (e) { (e?.name === 'AbortError' ? info : error)('play ended early', e); }
  }
}

async function endClip(reason) {
  if (!clip || clip.state === 'done') return;
  const c = clip;
  c.state = 'done';
  clearInterval(c.timer);
  info('Clip finished:', reason, 'at position', Player.getAssetPosition().toFixed(2), mediaState());
  try { Player.pause(); await Player.reset(); } catch (e) { error('stop failed', e); }
  setPauseButton('Clip finished', true);
  $('clipStatus').textContent = `Stopped (${reason}). This clip can't be replayed.`;
  if (reason === '15 s reached') setProgress(1);
}

function showContext(ctx) {
  if (!ctx) return;
  const full = ctx.actualAssetPresentation === 'FULL';
  $('streamInfo').innerHTML = '';
  $('streamInfo').append(
    line('Stream', full ? 'FULL TRACK ✓' : 'PREVIEW only' + (ctx.previewReason ? ` (${ctx.previewReason})` : '')),
    line('Duration', `${Math.round(ctx.actualDuration)} s (${fmtSec(ctx.actualDuration)})`),
    line('Quality', [ctx.actualAudioQuality, ctx.codec, ctx.actualAudioMode].filter(Boolean).join(' · ')),
  );
  $('streamInfo').className = 'card mono ' + (full ? 'ok' : 'warnbox');
}

// ---------- helpers ----------
function markUsed(btn) { btn.classList.add('used'); btn.disabled = true; }
function setPauseButton(text, disabled) { $('pauseBtn').textContent = text; $('pauseBtn').disabled = disabled; }
function setProgress(f) { $('progressBar').style.width = Math.max(0, Math.min(1, f)) * 100 + '%'; }
function line(k, v) {
  const d = document.createElement('div');
  d.innerHTML = '<span class="k"></span> <span></span>';
  d.children[0].textContent = k + ':';
  d.children[1].textContent = String(v);
  return d;
}
function fmtSec(s) { s = Math.round(s); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }
function isoDur(iso) {
  const m = /PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?/.exec(iso || '');
  return m ? fmtSec((+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0)) : '?';
}
