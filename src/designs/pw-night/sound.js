// Evening sounds: low, soft, wooden. Sine and triangle only, nothing sharp.
import { sfx } from '../../core/engine.js';
import { winJingle } from '../../core/jingle.js';
const thud = (w = 0, v = .3) => sfx.tone(110, .22, { type: 'sine', vol: v, when: w, slide: 60 });
const note = (n, w = 0, d = .5, v = .07) => sfx.tone(440 * 2 ** ((n - 69) / 12), d, { type: 'triangle', vol: v, when: w });
export const snd = {
  press: () => sfx.tone(240, .06, { type: 'sine', vol: .08, slide: 160 }),
  draw: () => sfx.noise(.16, { freq: 700, slide: 1800, q: .6, vol: .1 }),
  grab: () => sfx.tone(300, .04, { type: 'sine', vol: .05 }),
  place: () => thud(0, .26),
  hover: () => {},
  tick: last => sfx.tone(last ? 660 : 520, .06, { type: 'sine', vol: .06 }),
  arm: () => sfx.tone(300, .12, { type: 'sine', vol: .06, slide: 460 }),
  steal: () => { sfx.noise(.16, { freq: 1500, slide: 500, q: .6, vol: .1 }); thud(.14, .3); },
  flash: () => thud(0, .28), slam: () => {}, year: () => { thud(0, .34); note(45, 0, .7, .06); note(52, 0, .7, .05); },
  correct: () => { note(62, 0, .5); note(66, .1, .5); note(69, .2, .8); },
  wrong: () => { sfx.noise(.3, { freq: 1800, slide: 400, q: .6, vol: .1, when: .1 }); sfx.tone(160, .5, { type: 'sine', vol: .08, slide: 80 }); },
  stolen: () => { sfx.noise(.14, { freq: 1500, slide: 500, q: .6, vol: .1 }); note(55, .12, .4); note(62, .26, .7); },
  token: () => sfx.tone(520, .06, { type: 'sine', vol: .08, slide: 360 }),
  skip: () => sfx.noise(.18, { freq: 1800, slide: 500, vol: .08 }),
  win: () => winJingle((f, w, d, v) => { sfx.tone(f, d * 1.3, { type: 'sine', vol: .14 * v, when: w, attack: .02 }); sfx.tone(f, d, { type: 'triangle', vol: .04 * v, when: w }); }, (w, v) => thud(w, .28 * v)),
};
