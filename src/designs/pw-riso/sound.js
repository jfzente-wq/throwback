// Quiet print-shop sounds: a press thud, a paper tick, one soft chord.
import { sfx } from '../../core/engine.js';
import { winJingle } from '../../core/jingle.js';
const thud = (w = 0, v = .4) => { sfx.tone(120, .15, { type: 'sine', vol: v, when: w, slide: 44 }); sfx.noise(.04, { freq: 900, vol: v * .4, when: w, filter: 'lowpass' }); };
const rip = (w = 0, d = .3, v = .2) => { for (let i = 0; i < 6; i++) sfx.noise(d / 5, { freq: 2200 + Math.random() * 2400, q: .7, vol: v * (.5 + Math.random() * .5), when: w + i * d / 6 }); };
const chord = (ns, w = 0, d = .3, v = .06) => ns.forEach(n => sfx.tone(440 * 2 ** ((n - 69) / 12), d, { type: 'triangle', vol: v, when: w }));
export const snd = {
  press: () => sfx.noise(.03, { freq: 1800, vol: .1 }),
  draw: () => sfx.noise(.16, { freq: 900, slide: 3600, q: .8, vol: .13 }),
  grab: () => sfx.noise(.05, { freq: 3200, vol: .06 }),
  place: () => thud(0, .3),
  tick: last => sfx.tone(last ? 1180 : 880, .04, { type: 'triangle', vol: .07 }),
  arm: () => sfx.tone(300, .08, { type: 'triangle', vol: .06, slide: 560 }),
  steal: () => { rip(0, .18, .18); thud(.18, .36); },
  flash: () => thud(0, .3), slam: () => thud(0, .36), year: () => { thud(0, .5); chord([45, 52], 0, .4, .05); },
  correct: () => chord([62, 66, 69], 0, .45, .07),
  wrong: () => { rip(.2, .3, .24); sfx.tone(150, .4, { type: 'triangle', vol: .08, slide: 60, when: .02 }); },
  stolen: () => { rip(0, .16, .18); chord([57, 64], .16, .4, .07); },
  token: () => sfx.tone(520, .05, { type: 'triangle', vol: .12, slide: 700 }),
  skip: () => sfx.noise(.2, { freq: 2600, slide: 500, vol: .13 }),
  win: () => winJingle((f, w, d, v) => sfx.tone(f, d, { type: 'triangle', vol: .13 * v, when: w }), (w, v) => thud(w, .38 * v)),
};
