// src/tidal.js with a pretend player: a load that never plays must end in onError
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
const P = globalThis.__P = { h: {}, load: async () => {}, play: async () => {}, reset: async () => {} };
const stub = "const init = async () => {}, credentialsProvider = {}, createAPIClient = () => ({}), info = () => {}, warn = info, error = info, TIDAL_CLIENT_ID = '', SCOPES = [], REDIRECT_URI = '';const initializeLogin = init, finalizeLogin = init, logout = init;"
  + "const Player = { events: { addEventListener: (n, f) => { __P.h[n] = f; } }, setCredentialsProvider() {}, setEventSender() {}, getPlayerVersion: () => '', getPlaybackContext: () => ({ actualDuration: 30, actualAssetPresentation: 'PREVIEW' }), pause() {}, load: (...a) => __P.load(...a), play: () => __P.play(), reset: () => __P.reset() };";
globalThis.document = { getElementById: () => null };
const src = readFileSync(new URL('../src/tidal.js', import.meta.url), 'utf8').replace(/^import .*$/gm, '').replace('START_MS = 8000', 'START_MS = 120').replace('r, 2000', 'r, 60');
const t = await import('data:text/javascript,' + encodeURIComponent(stub + src)); await t.initTidal();
const run = () => new Promise((done) => t.tidalStart('1', 0, 15, 45, { onPlaying: () => done('playing'), onError: (e) => done(e), onEnded: () => done('ended') }));
const play = async () => { setTimeout(() => P.h['playback-state-change']({ detail: { state: 'PLAYING' } }), 10); };
test('a load that hangs times out', async () => { P.load = () => new Promise(() => {}); assert.equal(await run(), 'timeout'); t.tidalStop(); });
test('a play that stays silent times out', async () => { P.load = async () => {}; P.play = async () => {}; assert.equal(await run(), 'timeout'); t.tidalStop(); });
test('a reset that hangs does not block the next song', async () => { P.reset = () => new Promise(() => {}); t.tidalStop(); P.play = play; assert.equal(await run(), 'playing'); P.reset = async () => {}; });
test('no late error once the song plays', async () => { let err = 0; await new Promise((d) => t.tidalStart('1', 0, 15, 45, { onPlaying: d, onError: () => err++ })); await new Promise((r) => setTimeout(r, 250)); assert.equal(err, 0); });
