// Clip playback for the design prototypes: MP3 files, TIDAL (via ../tidal.js) or a generated stand-in tune,
// plus sound-effect helpers and a level/beat signal that designs can animate to.
let ctx = null, sfxBus = null, noiseBuf = null;
const AC = () => window.AudioContext || window.webkitAudioContext;

let clipPaused = false, asleepAt = 0, seenT = -1, seenAt = 0;
// A paused stand-in tune is the only thing that puts the context to sleep on purpose.
const parked = () => clipPaused && kind === 'synth';

/** Makes sure the sound effects can be heard. iOS puts the context in 'interrupted' (other audio, lock screen, app switch), not only 'suspended'. */
export function unlock() {
  try {
    if (!ctx || ctx.state === 'closed') {
      // Without this the iPad's silent mode mutes the effects but not the music.
      try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* not supported */ }
      ctx = new (AC())(); sfxBus = null; asleepAt = 0; seenT = -1;
    }
    if (ctx.state === 'running') asleepAt = 0;
    else if (!parked()) { asleepAt = asleepAt || performance.now(); ctx.resume()?.catch?.(() => {}); }
  } catch { /* no audio */ }
  return ctx;
}

/** On a finger lift or click, the moments when iOS allows sound to start: wake the context, or replace one that no longer wakes up. */
function wake() {
  if (!ctx || parked()) return;
  const now = performance.now(), stuck = ctx.state === 'running' ? ctx.currentTime === seenT && now - seenAt > 400 : asleepAt && now - asleepAt > 1500;
  if (stuck && !master) { const old = ctx; ctx = null; old.close?.()?.catch?.(() => {}); }
  else asleepAt = 0;
  unlock();
  if (ctx && ctx.currentTime !== seenT) { seenT = ctx.currentTime; seenAt = now; }
}
for (const ev of ['pointerup', 'touchend', 'click', 'keydown']) addEventListener(ev, wake, { capture: true, passive: true });
document.addEventListener('visibilitychange', () => { if (!document.hidden && ctx) unlock(); });

// ---------- sound effects ----------
export const sfx = {
  on: true,
  _bus() {
    if (!this.on || !unlock()) return null;
    // Asleep for a while: skip the sound, or everything skipped would play at once on waking up.
    if (asleepAt && performance.now() - asleepAt > 600) return null;
    if (!sfxBus) { sfxBus = ctx.createGain(); sfxBus.gain.value = .5; sfxBus.connect(ctx.destination); }
    return sfxBus;
  },
  /** Fade out everything that still sounds or is scheduled (the winning tune when the next game starts). */
  hush() { if (!sfxBus) return; const b = sfxBus, t = ctx.currentTime; sfxBus = null; b.gain.setValueAtTime(b.gain.value, t); b.gain.linearRampToValueAtTime(0, t + .15); setTimeout(() => b.disconnect(), 300); },
  /** One pitched blip. slide = end frequency. when = seconds from now. */
  tone(freq, dur = .12, { type = 'sine', vol = .3, when = 0, slide = 0, attack = .004 } = {}) {
    const bus = this._bus(); if (!bus) return;
    const t = ctx.currentTime + when, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, slide), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    o.connect(g); g.connect(bus); o.start(t); o.stop(t + dur + .03);
  },
  /** Filtered noise: clicks, thuds, paper, flaps, crowd. filter = 'lowpass' | 'highpass' | 'bandpass'. */
  noise(dur = .05, { freq = 2000, q = 1, vol = .3, when = 0, filter = 'bandpass', attack = .002, slide = 0 } = {}) {
    const bus = this._bus(); if (!bus) return;
    if (!noiseBuf) { noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    const t = ctx.currentTime + when, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuf; s.loop = true; f.type = filter; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
    if (slide) f.frequency.exponentialRampToValueAtTime(Math.max(20, slide), t + dur);
    g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(bus); s.start(t, Math.random()); s.stop(t + dur + .03);
  },
};

// ---------- clip ----------
// tidal: null, or the ../tidal.js module once the player is logged in
export const source = { tidal: null };
let kind = null, el = null, master = null, analyser = null, buf = null, beatLen = .5, beatT0 = 0, gen = 0, smooth = 0;

function graph() {
  master = ctx.createGain(); master.gain.value = .16;
  analyser = ctx.createAnalyser(); analyser.fftSize = 512; buf = new Uint8Array(analyser.fftSize);
  master.connect(analyser); analyser.connect(ctx.destination);
}

/** Starts a clip. cb.playing() fires when sound really starts, cb.ended() if the stream runs out, cb.failed() on a TIDAL error
 *  (the game then takes another song: a made-up tune cannot be guessed). */
export function clipStart(song, clipSec, startSec, cb) {
  clipStop(); const my = ++gen; clipPaused = false; unlock();
  if (song.src) {
    kind = 'mp3'; el = new Audio(song.src); beatLen = .5; beatT0 = performance.now() / 1000;
    el.addEventListener('loadedmetadata', () => { const d = el?.duration; if (el && isFinite(d)) el.currentTime = startSec < 0 ? Math.random() * Math.max(0, d - clipSec) : Math.max(0, Math.min(startSec, d - clipSec)); }, { once: true });
    if (ctx) { graph(); master.gain.value = 1; try { ctx.createMediaElementSource(el).connect(master); } catch { /* plays without the analyser */ } }
    el.play().catch(() => {}); cb.playing(); return;
  }
  if (song.tid && source.tidal) {
    kind = 'tidal'; beatLen = .5;
    source.tidal.tidalStart(song.tid, startSec, clipSec, song.st, {
      onPlaying() { if (my === gen) { beatT0 = performance.now() / 1000; cb.playing(); } },
      onEnded() { if (my === gen) cb.ended(); },
      onError() { if (my !== gen) return; source.tidal.tidalStop(); kind = null; cb.failed(); },
    });
    return;
  }
  kind = 'synth'; synth(song.seed || 1, clipSec); cb.playing();
}
export function clipPause() { clipPaused = true; if (kind === 'tidal') source.tidal.tidalPause(); else if (el) el.pause(); else ctx?.suspend(); }
export function clipResume() { clipPaused = false; if (kind === 'tidal') source.tidal.tidalResume(); else if (el) el.play().catch(() => {}); else ctx?.resume(); }
export function clipStop() {
  gen++; if (kind === 'tidal') source.tidal.tidalStop();
  kind = null; if (el) { el.pause(); el = null; }
  if (master) { const g = master; master = null; analyser = null; try { g.gain.cancelScheduledValues(ctx.currentTime); g.gain.setTargetAtTime(0, ctx.currentTime, .04); setTimeout(() => g.disconnect(), 300); } catch { /* closed */ } }
  if (clipPaused) { clipPaused = false; ctx?.resume(); }
}

/** 0..1 loudness and a 0..1 pulse that peaks on each beat.
 *  MP3s and stand-in tunes are measured. TIDAL audio cannot be read by the page (no CORS), so there it is a steady simulated pulse. */
export function signal(playing) {
  let level = 0, beat = 0;
  if (playing && kind && !clipPaused) {
    if (analyser) { analyser.getByteTimeDomainData(buf); let s = 0; for (const v of buf) s += (v - 128) ** 2; level = Math.min(1, Math.sqrt(s / buf.length) / (kind === 'mp3' ? 40 : 12)); }
    const now = kind === 'synth' && ctx ? ctx.currentTime : performance.now() / 1000, ph = ((now - beatT0) / beatLen) % 1;
    if (now >= beatT0) beat = Math.pow(1 - ph, 2.2);
    if (kind === 'tidal') level = .35 + .45 * beat + .12 * Math.sin(now * 7.3);
  }
  smooth += (level - smooth) * (level > smooth ? .5 : .14);
  return { level: smooth, beat };
}

function note(midi, t, d, type, v) {
  const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.value = 440 * 2 ** ((midi - 69) / 12);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .01); g.gain.exponentialRampToValueAtTime(.001, t + d);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + d + .05);
}
function synth(seed, clipSec) {
  if (!ctx) return; graph();
  let x = seed * 7919 % 233280; const rnd = () => (x = (x * 9301 + 49297) % 233280) / 233280;
  const sc = [0, 2, 4, 7, 9, 12, 14, 16], root = 50 + Math.floor(rnd() * 8), st = 60 / (92 + Math.floor(rnd() * 50)) / 2;
  const wave = ['square', 'triangle', 'sawtooth'][Math.floor(rnd() * 3)], motif = Array.from({ length: 8 }, () => rnd() < .2 ? -1 : sc[Math.floor(rnd() * sc.length)]);
  const prog = [0, rnd() < .5 ? 5 : 9, 7, rnd() < .5 ? 5 : 0], t0 = ctx.currentTime + .05, n = Math.floor(clipSec / st);
  beatLen = st * 2; beatT0 = t0;
  for (let i = 0; i < n; i++) {
    const t = t0 + i * st, bar = Math.floor(i / 8) % 4, sh = prog[bar], mm = motif[(i + (bar % 2 ? 3 : 0)) % 8];
    if (mm >= 0) note(root + 12 + mm + sh, t, st * .9, wave, .45);
    if (i % 4 === 0) note(root - 12 + sh, t, st * 3.6, 'sine', .9);
  }
}
