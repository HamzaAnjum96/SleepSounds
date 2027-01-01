import { expect, it } from 'vitest';
import { TrafficVoice } from '../src/audio/traffic';

function createVoice(rate: number) {
  let state = 32;
  return new TrafficVoice(rate, () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  });
}

it.each([44100, 48000])('keeps sample timing across irregular buffers and edits at %i Hz', rate => {
  const a = createVoice(rate), b = createVoice(rate);
  const left = new Float32Array(rate + 37), right = left.slice();
  const l = left.slice(), r = left.slice();
  for (const [density, distance, tyres] of [[.5, .65, .4], [1, 0, 1], [0, 1, 0]]) {
    a.render(left, right, density, distance, tyres);
    for (let i = 0; i < l.length; i += 173) {
      b.render(l.subarray(i, i + 173), r.subarray(i, i + 173), density, distance, tyres);
    }
    expect(left.every((v, i) => v === l[i] && right[i] === r[i])).toBe(true);
  }
});

// Quarter-second stereo levels resolve passing cars. The energy of a first
// difference relative to total energy tracks brightness independently of gain.
function measure(density: number, distance: number, tyres: number) {
  const rate = 32000;
  const voice = createVoice(rate);
  const l = new Float32Array(rate / 4), r = l.slice();
  let power = 0, change = 0, jump = 0;
  const levels: number[] = [];
  for (let block = 0; block < 48; block++) {
    voice.render(l, r, density, distance, tyres);
    let sum = 0;
    for (let i = 0; i < l.length; i++) {
      sum += l[i] ** 2 + r[i] ** 2;
      if (i) change += (l[i] - l[i - 1]) ** 2 + (r[i] - r[i - 1]) ** 2;
    }
    power += sum;
    const db = 10 * Math.log10(sum / (2 * l.length));
    if (block) jump = Math.max(jump, Math.abs(db - levels[block - 1]));
    levels.push(db);
  }
  return { levels, jump, brightness: change / power };
}

it('lets vehicles rise above the road gently without silent gaps', () => {
  const { levels, jump } = measure(.5, .65, .4);
  expect(Math.min(...levels)).toBeGreaterThan(-35);
  expect(Math.max(...levels) - Math.min(...levels)).toBeGreaterThan(3);
  expect(jump).toBeLessThan(3);
});

it('keeps traffic audible more often at high density', () => {
  const busy = (density: number) => measure(density, .65, .4).levels.filter(db => db > -25).length;
  expect(busy(1)).toBeGreaterThan(busy(0) * 2);
});

it('softens distant passes and brings back high frequencies with tyre hiss', () => {
  expect(measure(.5, 0, .4).brightness).toBeGreaterThan(1.4 * measure(.5, 1, .4).brightness);
  expect(measure(.5, .65, 1).brightness).toBeGreaterThan(1.5 * measure(.5, .65, 0).brightness);
});
