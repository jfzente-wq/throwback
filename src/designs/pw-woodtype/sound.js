// Quiet print-shop sounds: a wooden knock, paper, a soft thud.
import { sfx } from '../../core/engine.js';
const thud = (w = 0, v = .3) => { sfx.tone(130, .16, { type: 'sine', vol: v, when: w, slide: 50 }); sfx.noise(.04, { freq: 700, vol: v * .4, when: w, filter: 'lowpass' }); };
const knock = (f, w = 0, v = .08) => sfx.tone(f, .12, { type: 'triangle', vol: v, when: w, slide: -f * .2 });
const rip = (w = 0, d = .26, v = .18) => { for (let i = 0; i < 5; i++) sfx.noise(d / 5, { freq: 2200 + Math.random() * 2200, q: .7, vol: v * (.5 + Math.random() * .5), when: w + i * d / 6 }); };
export const snd = {
  press: () => sfx.noise(.03, { freq: 1600, vol: .08 }),
  draw: () => sfx.noise(.16, { freq: 900, slide: 3000, q: .8, vol: .1 }),
  grab: () => sfx.noise(.05, { freq: 2800, vol: .05 }),
  place: () => thud(0, .24),
  hover: () => {},
  tick: last => sfx.tone(last ? 1000 : 760, .04, { type: 'triangle', vol: .06 }),
  arm: () => knock(330, 0, .06),
  steal: () => { knock(220, 0, .1); thud(.02, .2); },
  year: () => thud(0, .4),
  correct: () => { knock(440, 0, .07); knock(587, .12, .07); },
  wrong: () => rip(0, .26, .2),
  stolen: () => { rip(0, .14, .14); knock(392, .14, .07); knock(523, .26, .07); },
  token: () => knock(520, 0, .06),
  skip: () => sfx.noise(.16, { freq: 2200, slide: 500, vol: .1 }),
  win: () => { thud(0, .35); [392, 494, 587].forEach((f, i) => knock(f, .2 + i * .16, .08)); thud(.7, .3); },
};
