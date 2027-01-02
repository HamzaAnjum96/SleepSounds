import { expect, it } from 'vitest';
import { TrafficVoice } from '../src/audio/traffic';

// The same 16-second, seed-32 Night Road excerpt as the field comparison.
// Look at individual quarter seconds so a loud car in one ear can't hide
// behind a balanced average for the entire road.
it.each([44100, 48000])('gives passing cars a change in timbre and a gentle stereo image at %i Hz', rate => {
  let seed = 32;
  const voice = new TrafficVoice(rate, () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  });
  const left = new Float32Array(rate / 4), right = left.slice();
  const brightness: number[] = [];
  const levels: number[] = [];
  let total = 0, mono = 0, imbalance = 0;
  for (let block = 0; block < 64; block++) {
    voice.render(left, right, .5, .65, .4);
    let l = 0, r = 0, change = 0;
    for (let i = 0; i < left.length; i++) {
      l += left[i] ** 2;
      r += right[i] ** 2;
      mono += ((left[i] + right[i]) / 2) ** 2;
      if (i) change += (left[i] - left[i - 1]) ** 2 + (right[i] - right[i - 1]) ** 2;
    }
    total += (l + r) / 2;
    levels.push(10 * Math.log10(l + r));
    imbalance = Math.max(imbalance, Math.abs(10 * Math.log10(l / r)));
    // First-difference power relative to total removes the effect of gain.
    brightness.push(10 * Math.log10(change / (l + r)));
  }
  brightness.sort((a, b) => a - b);
  expect(brightness[57] - brightness[6]).toBeGreaterThan(2.7);
  // Keep the passing tread distinct while limiting how far it rises above the road.
  levels.sort((a, b) => a - b);
  expect(levels[57] - levels[6]).toBeLessThan(6.6);
  expect(imbalance).toBeLessThan(2.7);
  expect(mono / total).toBeGreaterThan(.80);
  expect(mono / total).toBeLessThan(.92);
  const level = 10 * Math.log10(total / (16 * rate));
  expect(level).toBeGreaterThan(-27);
  expect(level).toBeLessThan(-24);
});
