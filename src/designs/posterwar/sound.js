// Print-shop percussion: squeegee, stamp, paper, tape.
import { sfx } from '../../core/engine.js';
const thud = (w = 0, v = .5) => { sfx.tone(120, .16, { type: 'sine', vol: v, when: w, slide: 42 }); sfx.noise(.05, { freq: 900, vol: v * .5, when: w, filter: 'lowpass' }); };
const clap = (w = 0, v = .3) => { for (const d of [0, .012, .026]) sfx.noise(.07, { freq: 1500, q: .8, vol: v, when: w + d }); };
const rip = (w = 0, d = .3, v = .3) => { for (let i = 0; i < 7; i++) sfx.noise(d / 5, { freq: 2200 + Math.random() * 2600, q: .7, vol: v * (.5 + Math.random() * .5), when: w + i * d / 7 }); };
const stab = (ns, w = 0, d = .22, v = .1) => ns.forEach(n => { const f = 440 * 2 ** ((n - 69) / 12); sfx.tone(f, d, { type: 'sawtooth', vol: v, when: w }); sfx.tone(f * 1.006, d, { type: 'square', vol: v * .45, when: w }); });
export const snd = {
  press: () => { sfx.tone(210, .05, { type: 'square', vol: .09, slide: 120 }); sfx.noise(.03, { freq: 1800, vol: .14 }); },
  draw: () => sfx.noise(.2, { freq: 900, slide: 4200, q: .8, vol: .2 }),
  grab: () => sfx.noise(.07, { freq: 3200, vol: .1 }),
  place: () => thud(0, .42),
  hover: () => sfx.tone(330, .03, { type: 'square', vol: .035 }),
  tick: last => { sfx.tone(last ? 1180 : 880, .05, { type: 'square', vol: .09 }); sfx.noise(.02, { freq: 4000, vol: .08 }); },
  arm: () => { sfx.tone(300, .1, { type: 'sawtooth', vol: .08, slide: 600 }); },
  steal: () => { rip(0, .2, .26); thud(.2, .5); clap(.2, .22); },
  flash: () => { thud(0, .5); }, slam: () => { thud(0, .55); clap(0, .2); }, year: () => { thud(0, .75); clap(0, .34); stab([45, 52], 0, .4, .08); },
  correct: () => { stab([57, 61, 64], 0, .12, .1); stab([62, 66, 69], .14, .42, .1); clap(.14, .2); },
  wrong: () => { rip(.28, .34, .34); sfx.tone(150, .5, { type: 'sawtooth', vol: .1, slide: 55, when: .02 }); },
  stolen: () => { rip(0, .16, .26); stab([52, 55], .16, .12, .1); stab([58, 64], .3, .4, .1); clap(.3, .22); },
  token: () => { sfx.tone(520, .05, { type: 'triangle', vol: .18, slide: 760 }); sfx.noise(.03, { freq: 2600, vol: .1 }); },
  skip: () => { sfx.noise(.22, { freq: 2600, slide: 500, vol: .2 }); thud(.18, .24); },
  win: () => { for (let i = 0; i < 4; i++) { thud(i * .48, .6); thud(i * .48 + .18, .45); clap(i * .48 + .3, .32); } [[57, 61, 64], [59, 62, 66], [61, 64, 69], [57, 64, 69, 73]].forEach((c, i) => stab(c, i * .48, i === 3 ? .9 : .2, .08)); },
};