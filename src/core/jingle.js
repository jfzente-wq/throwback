// The winning tune, about 7 seconds. One melody for every look; each look plays it on its own instruments.
// note(freq, when, seconds, weight): weight 1 = melody, .5 = chord, .6 = bass, .35 = sparkle. hit(when, weight): the drum.
const BEAT = .43, hz = n => 440 * 2 ** ((n - 69) / 12);
// [midi note, beat, length in beats]
const TUNE = [[64, 0, .5], [69, .5, .5], [73, 1, 1], [73, 2, .5], [74, 2.5, .5], [76, 3, 1], [78, 4, 1.5], [76, 5.5, .5], [74, 6, 1], [73, 7, .5], [74, 7.5, .5],
  [76, 8, 1], [71, 9, .5], [73, 9.5, .5], [74, 10, .5], [76, 10.5, .5], [80, 11, 1], [81, 12, 4]];
const CHORDS = [[0, [57, 61, 64]], [2, [57, 61, 64]], [4, [57, 62, 66]], [6, [57, 62, 66]], [8, [56, 59, 64]], [10, [56, 62, 64]]];
const BASS = [[45, 0], [45, 2], [50, 4], [50, 6], [52, 8], [52, 10], [45, 12]];
const SPARKLE = [[85, 12.5], [88, 13], [93, 13.5]];
export function winJingle(note, hit) {
  for (const [n, b, l] of TUNE) note(hz(n), b * BEAT, l * BEAT * 1.15, 1);
  for (const [b, ns] of CHORDS) for (const n of ns) note(hz(n), b * BEAT, 1.8 * BEAT, .5);
  for (const n of [57, 61, 64]) note(hz(n), 12 * BEAT, 4.2 * BEAT, .5);
  for (const [n, b] of BASS) note(hz(n), b * BEAT, (b === 12 ? 4 : 1.6) * BEAT, .6);
  for (const [n, b] of SPARKLE) note(hz(n), b * BEAT, 2 * BEAT, .35);
  if (hit) for (const b of [0, 2, 3, 4, 6, 7, 8, 10, 11, 11.5, 12]) hit(b * BEAT, b % 4 ? .6 : 1);
}
