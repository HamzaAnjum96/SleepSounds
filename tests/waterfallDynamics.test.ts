import { expect, it } from 'vitest';
import { WaterfallVoice } from '../src/audio/waterfall';

function create(rate: number) {
  let seed = 32;
  return new WaterfallVoice(rate, () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  });
}

it.each([32000, 44100, 48000, 96000])('eases live edits without losing the two banks at %i Hz', rate => {
  const changed = create(rate), held = create(rate);
  const length = Math.round(rate / 1000);
  const left = new Float32Array(length), right = left.slice();
  const l = left.slice(), r = left.slice();
  let first = 0, settled = 0, mono = 0, stereo = 0;
  for (let ms = -100; ms < 300; ms++) {
    // A hard jump to the brightest spray with minimal pool and flow.
    changed.render(left, right, 0, ms < 0 ? 0 : 1, 0);
    held.render(l, r, 0, 0, 0);
    let delta = 0;
    for (let i = 0; i < length; i++) {
      delta += (left[i] - l[i]) ** 2 + (right[i] - r[i]) ** 2;
      if (ms >= 100) {
        stereo += left[i] ** 2 + right[i] ** 2;
        mono += .5 * (left[i] + right[i]) ** 2;
      }
    }
    if (ms === 0) first = delta;
    if (ms >= 100) settled += delta / 200;
  }
  expect(settled / length).toBeGreaterThan(.001);
  expect(first).toBeLessThan(.01 * settled);
  expect(mono / stereo).toBeGreaterThan(.77);
  expect(mono / stereo).toBeLessThan(.88);
});

// Each frequency is an exact bin of a 20 ms window. Sum both channels
// and several bins on either side of the upper edge of the mist.
it('keeps the fine spray but cuts the high hiss above it', () => {
  const rate = 48000, voice = create(rate);
  const left = new Float32Array(rate), right = left.slice();
  voice.render(left, right, .55, .38, .54);
  function band(start: number) {
    let total = 0;
    for (let hz = start; hz < start + 1600; hz += 200) {
      const k = 2 * Math.cos(2 * Math.PI * hz / rate);
      for (const samples of [left, right]) {
        let a = 0, b = 0;
        for (let i = 0; i < samples.length; i++) {
          const x = samples[i] + k * a - b;
          b = a;
          a = x;
          if ((i + 1) % 960 === 0) {
            total += a * a + b * b - k * a * b;
            a = b = 0;
          }
        }
      }
    }
    return total;
  }
  const spray = band(5300);
  expect(spray).toBeGreaterThan(2 * band(3000));
  expect(band(8000)).toBeLessThan(.025 * spray);
});
