// Plastic, springs and tape. Everything stays under the level of the clip.
import { sfx } from '../../core/engine.js';
import { winJingle } from '../../core/jingle.js';
const T = (f, d, o) => sfx.tone(f, d, o), N = (d, o) => sfx.noise(d, o);
const run = (notes, gap, d, o) => notes.forEach((f, i) => T(f, d, { ...o, when: (o.when || 0) + i * gap }));
export const snd = {
  clunk(k = 1) { N(.05, { freq: 260, filter: 'lowpass', vol: .7 * k }); T(120, .1, { type: 'triangle', slide: 55, vol: .4 * k }); N(.018, { freq: 2600, q: 2, vol: .22, when: .004 }); N(.02, { freq: 1500, q: 3, vol: .16, when: .055 }); },
  click() { N(.014, { freq: 2300, q: 3, vol: .25 }); T(310, .03, { type: 'square', vol: .04 }); },
  rib() { N(.01, { freq: 1700, q: 5, vol: .16 }); },
  stop() { N(.03, { freq: 420, filter: 'lowpass', vol: .4 }); N(.012, { freq: 1900, q: 3, vol: .16, when: .02 }); },
  draw() { N(.1, { freq: 900, slide: 2600, q: 1.5, vol: .2 }); N(.015, { freq: 2200, q: 3, vol: .25, when: .11 }); },
  slot() { N(.06, { freq: 1800, slide: 700, q: 1.5, vol: .22 }); N(.04, { freq: 300, filter: 'lowpass', vol: .5, when: .05 }); T(190, .06, { type: 'triangle', vol: .2, when: .05 }); },
  snap() { N(.03, { freq: 360, filter: 'lowpass', vol: .6 }); N(.012, { freq: 2800, q: 2, vol: .3 }); },
  tick(n) { T(n <= 2 ? 980 : 740, .05, { type: 'square', vol: .07 }); N(.012, { freq: 1800, q: 3, vol: .18 }); },
  arm() { run([392, 523], .07, .09, { type: 'square', vol: .08 }); },
  tape() { N(.2, { freq: 1600, slide: 4800, q: 1.2, vol: .28 }); N(.04, { freq: 320, filter: 'lowpass', vol: .6, when: .19 }); T(220, .08, { type: 'triangle', vol: .25, when: .19 }); },
  rip() { N(.16, { freq: 4600, slide: 1400, q: 1.2, vol: .24 }); },
  flip() { N(.2, { freq: 500, slide: 2400, q: .8, vol: .16 }); },
  whirr() { for (let i = 0; i < 12; i++) N(.016, { freq: 1500 + i * 70, q: 4, vol: .09, when: i * .04 }); },
  stamp() { N(.13, { freq: 190, filter: 'lowpass', vol: 1, when: .11 }); T(150, .2, { type: 'sine', slide: 46, vol: .7, when: .11 }); N(.02, { freq: 1700, q: 2, vol: .3, when: .11 }); },
  correct() { T(500, .24, { type: 'sawtooth', slide: 2400, vol: .06 }); T(760, .2, { type: 'triangle', slide: 3000, vol: .1, when: .05 }); run([784, 988, 1175, 1568], .075, .16, { type: 'triangle', vol: .22, when: .26 }); },
  wrong() { for (let i = 0; i < 7; i++) { T(330 - i * 32, .1, { type: 'sawtooth', slide: 190 - i * 18, vol: .09, when: i * .075 }); N(.04, { freq: 900 + (i % 3) * 700, q: 4, vol: .16, when: i * .075 }); } T(95, .34, { type: 'triangle', slide: 42, vol: .3, when: .54 }); },
  stolen() { N(.14, { freq: 2000, slide: 5000, q: 1.2, vol: .26 }); run([523, 494, 659, 880, 1047], .08, .14, { type: 'square', vol: .075, when: .14 }); },
  eject() { N(.03, { freq: 2100, q: 3, vol: .25 }); T(160, .14, { type: 'triangle', slide: 320, vol: .18, when: .02 }); N(.09, { freq: 260, filter: 'lowpass', vol: .5, when: .34 }); N(.05, { freq: 900, q: 2, vol: .16, when: .38 }); },
  turn() { N(.03, { freq: 340, filter: 'lowpass', vol: .4 }); run([440, 587], .09, .12, { type: 'triangle', vol: .12 }); },
  token() { N(.012, { freq: 3000, q: 4, vol: .25 }); T(640, .07, { type: 'triangle', vol: .16 }); T(860, .07, { type: 'triangle', vol: .12, when: .05 }); },
  start() { run([262, 330, 392, 523], .08, .13, { type: 'triangle', vol: .18 }); },
  win() { N(.05, { freq: 300, filter: 'lowpass', vol: .7 }); T(300, .4, { type: 'sawtooth', slide: 2600, vol: .05 }); winJingle((f, w, d, v) => { T(f, d, { type: 'triangle', vol: .2 * v, when: w + .4 }); if (v === 1) T(f / 2, d, { type: 'square', vol: .03, when: w + .4 }); }, (w, v) => N(.05, { freq: 300, filter: 'lowpass', vol: .5 * v, when: w + .4 })); },
};
