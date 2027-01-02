import { expect, it } from 'vitest';
import { StreamVoice } from '../src/audio/stream';

function current(rate: number) {
  let state = 42;
  return new StreamVoice(rate, () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  });
}

// First differences emphasise hiss over the body of the current.
// Normalise by power so a louder stream cannot pass as a brighter one.
function measure(flow: number, sparkle: number, depth: number) {
  const voice = current(48000);
  const left = new Float32Array(9600), right = left.slice();
  let total = 0, high = 0;
  const levels = [];
  for (let n = 0; n < 40; n++) {
    voice.render(left, right, flow, sparkle, depth);
    let energy = 0;
    for (let i = 1; i < left.length; i++) {
      energy += left[i] ** 2 + right[i] ** 2;
      high += (left[i] - left[i - 1]) ** 2 + (right[i] - right[i - 1]) ** 2;
    }
    levels.push(10 * Math.log10(energy));
    total += energy;
  }
  levels.sort((a, b) => a - b);
  return { brightness: high / total, spread: levels[37] - levels[2], total };
}

it('keeps the brook steady under brighter groups of small splashes', () => {
  const brook = measure(.46, .22, .5);
  const trickle = measure(.30, .30, .35);
  expect(brook.spread).toBeLessThan(1.6);
  expect(brook.brightness).toBeGreaterThan(.025);
  expect(brook.brightness).toBeLessThan(.07);
  expect(trickle.brightness).toBeGreaterThan(2 * brook.brightness);
  expect(trickle.spread).toBeGreaterThan(1.6);
  expect(measure(.46, 1, .5).brightness).toBeGreaterThan(1.8 * measure(.46, 0, .5).brightness);
  expect(measure(.46, .22, 0).brightness).toBeGreaterThan(1.8 * measure(.46, .22, 1).brightness);
  expect(measure(1, .22, .5).total).toBeGreaterThan(4 * measure(0, .22, .5).total);
});

it.each([32000, 44100, 48000, 96000])('eases a sudden change in current at %i Hz', rate => {
  const changed = current(rate), held = current(rate);
  const l = new Float32Array(128), r = l.slice();
  const a = l.slice(), b = l.slice();
  for (let n = 0; n < 48; n++) {
    changed.render(l, r, .3, .3, .35);
    held.render(a, b, .3, .3, .35);
  }
  changed.render(l, r, .85, .6, .65);
  held.render(a, b, .3, .3, .35);
  expect(Math.abs(l[0] - a[0]) + Math.abs(r[0] - b[0])).toBeLessThan(.001);
});
