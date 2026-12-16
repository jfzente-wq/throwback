// Paper and scissors: soft, dry, short.
import { sfx } from '../../core/engine.js';
import { winJingle } from '../../core/jingle.js';
const snip = (w = 0, v = .14) => { for (const d of [0, .06]) sfx.noise(.035, { freq: 4200, q: 1.2, vol: v, when: w + d }); };
const thump = (w = 0, v = .3) => { sfx.tone(150, .12, { type: 'sine', vol: v, when: w, slide: 70 }); sfx.noise(.04, { freq: 700, vol: v * .4, when: w, filter: 'lowpass' }); };
const note = (n, w = 0, d = .3, v = .07) => sfx.tone(440 * 2 ** ((n - 69) / 12), d, { type: 'triangle', vol: v, when: w });
export const snd = {
  press: () => sfx.noise(.03, { freq: 2200, vol: .07 }),
  draw: () => sfx.noise(.16, { freq: 1200, slide: 3200, q: .8, vol: .1 }),
  place: () => thump(0, .26),
  token: () => sfx.tone(520, .05, { type: 'triangle', vol: .09, slide: 700 }),
  tick: last => sfx.tone(last ? 1100 : 820, .04, { type: 'triangle', vol: .07 }),
  steal: () => { snip(0, .14); thump(.12, .3); },
  skip: () => sfx.noise(.16, { freq: 2400, slide: 600, vol: .1 }),
  cover: () => thump(0, .3),
  tile: () => thump(0, .24),
  correct: () => { note(64, 0, .14); note(69, .13, .4); },
  wrong: () => { snip(.28, .16); sfx.tone(160, .4, { type: 'sine', vol: .08, slide: 70 }); },
  stolen: () => { snip(0, .12); note(57, .14, .12); note(64, .26, .4); },
  win: () => winJingle((f, w, d, v) => sfx.tone(f, d, { type: 'triangle', vol: .13 * v, when: w }), (w, v) => { thump(w, .3 * v); snip(w + .215, .07 * v); }),
};
