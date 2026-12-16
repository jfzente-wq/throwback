// Quiet and dry: soft sine knocks, a little paper noise.
import { sfx } from '../../core/engine.js';
import { winJingle } from '../../core/jingle.js';
const t = (f, d, vol = .06, o = {}) => sfx.tone(f, d, { type: 'sine', vol, ...o });
const knock = (when = 0, vol = .12) => { t(170, .14, vol, { slide: 80, when }); sfx.noise(.03, { freq: 900, vol: vol * .3, when, filter: 'lowpass' }); };
const chord = (ns, when = 0, d = .35, vol = .045) => ns.forEach(n => t(440 * 2 ** ((n - 69) / 12), d, vol, { when, type: 'triangle' }));
export const snd = {
  press: () => t(520, .04, .04),
  draw: () => sfx.noise(.12, { freq: 1200, slide: 3000, q: .6, vol: .06 }),
  grab: () => sfx.noise(.05, { freq: 2400, vol: .035 }),
  place: () => knock(0, .1),
  hover: () => t(440, .02, .012),
  tick: last => t(last ? 1000 : 760, .04, .04),
  arm: () => t(330, .1, .045, { slide: 500 }),
  token: () => t(600, .05, .06, { slide: 800 }),
  steal: () => { sfx.noise(.16, { freq: 2400, slide: 500, vol: .08 }); knock(.12, .12); },
  flash: () => knock(0, .08),
  year: () => { knock(0, .16); chord([45, 52], 0, .4, .04); },
  correct: () => chord([60, 64, 67], 0, .4, .045),
  wrong: () => { t(190, .4, .09, { slide: 70, type: 'triangle' }); sfx.noise(.14, { freq: 1800, vol: .05, when: .05 }); },
  stolen: () => { sfx.noise(.12, { freq: 2400, slide: 600, vol: .07 }); chord([55, 62], .12, .4, .045); },
  skip: () => sfx.noise(.14, { freq: 2000, slide: 600, vol: .06 }),
  win: () => winJingle((f, w, d, v) => sfx.tone(f, d, { type: 'triangle', vol: .11 * v, when: w }), (w, v) => knock(w, .14 * v)),
};
