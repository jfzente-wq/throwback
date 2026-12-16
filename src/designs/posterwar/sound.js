// Print-shop percussion, kept low: squeegee, stamp, paper, tape.
import { sfx } from '../../core/engine.js';
import { winJingle } from '../../core/jingle.js';
const thud = (w = 0, v = .3) => { sfx.tone(120, .16, { type: 'sine', vol: v, when: w, slide: 42 }); sfx.noise(.05, { freq: 900, vol: v * .4, when: w, filter: 'lowpass' }); };
const clap = (w = 0, v = .16) => { for (const d of [0, .014]) sfx.noise(.06, { freq: 1500, q: .8, vol: v, when: w + d }); };
const rip = (w = 0, d = .3, v = .16) => { for (let i = 0; i < 5; i++) sfx.noise(d / 5, { freq: 2200 + Math.random() * 2600, q: .7, vol: v * (.5 + Math.random() * .5), when: w + i * d / 5 }); };
const stab = (ns, w = 0, d = .22, v = .06) => ns.forEach(n => sfx.tone(440 * 2 ** ((n - 69) / 12), d, { type: 'triangle', vol: v, when: w }));
export const snd = {
  press: () => sfx.noise(.03, { freq: 1800, vol: .08 }),
  draw: () => sfx.noise(.18, { freq: 900, slide: 3600, q: .8, vol: .11 }),
  place: () => thud(0, .26),
  tick: last => sfx.tone(last ? 1000 : 760, .04, { type: 'square', vol: .04 }),
  steal: () => { rip(0, .2, .15); thud(.2, .3); },
  slam: () => { thud(0, .32); }, year: () => { thud(0, .42); clap(0, .16); },
  correct: () => { stab([62, 66, 69], 0, .4, .06); clap(0, .1); },
  wrong: () => { rip(.2, .3, .2); sfx.tone(150, .4, { type: 'sawtooth', vol: .05, slide: 55 }); },
  stolen: () => { rip(0, .16, .15); stab([58, 64], .16, .36, .06); },
  token: () => sfx.tone(520, .05, { type: 'triangle', vol: .09, slide: 700 }),
  win: () => winJingle((f, w, d, v) => sfx.tone(f, d, { type: 'triangle', vol: .13 * v, when: w }), (w, v) => { thud(w, .34 * v); clap(w + .215, .1 * v); }),
};
