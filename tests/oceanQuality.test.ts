import { expect, it } from 'vitest';
import { OceanVoice } from '../src/audio/ocean';
import { Filter } from '../src/audio/voiceFilters';

function createVoice(rate: number) {
  let seed = 83261;
  return new OceanVoice(rate, () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  });
}

it.each([32000, 44100, 48000, 96000])('keeps the breakers in time across edits at %i Hz', rate => {
  const full = createVoice(rate), split = createVoice(rate);
  const left = new Float32Array(Math.floor(rate / 3) + 23), right = left.slice();
  const l = left.slice(), r = right.slice();
  for (let corner = 0; corner < 8; corner++) {
    const size = corner & 1, foam = (corner >> 1) & 1, depth = corner >> 2;
    full.render(left, right, size, foam, depth);
    for (let i = 0; i < left.length; i += 97) {
      split.render(l.subarray(i, i + 97), r.subarray(i, i + 97), size, foam, depth);
    }
    expect(left.every((v, i) => v === l[i] && right[i] === r[i])).toBe(true);
    expect(left.every((v, i) => Math.max(Math.abs(v), Math.abs(right[i])) < 1)).toBe(true);
  }
});

// Use 200 ms levels, as for the Kauai recording. Count a crest once
// the sound has risen and fallen by 2.5 dB. Smooth over 600 ms so the
// texture of foam does not get mistaken for another incoming wave.
function measure(size: number, foam: number, depth: number, seconds = 16) {
  const rate = 32000;
  const voice = createVoice(rate), low = new Filter(rate, 'low', 125, .707);
  const left = new Float32Array(rate / 5), right = left.slice();
  const levels: number[] = [], detail: number[] = [];
  let energy = 0, bass = 0, changes = 0, last = 0;
  for (let block = 0; block < seconds * 5; block++) {
    voice.render(left, right, size, foam, depth);
    let sum = 0, spray = 0;
    for (let i = 0; i < left.length; i++) {
      const mid = (left[i] + right[i]) * .5;
      sum += mid * mid;
      bass += low.sample(mid) ** 2;
      spray += (mid - last) ** 2;
      last = mid;
    }
    energy += sum;
    changes += spray;
    levels.push(10 * Math.log10(sum / left.length));
    detail.push(10 * Math.log10(spray / left.length));
  }

  const smooth = (a: number[]) => a.slice(1, -1).map((x, i) => (a[i] + x + a[i + 2]) / 3);
  const water = smooth(levels), fizz = smooth(detail);
  const crests: number[] = [];
  let high = 0, trough = water[0], rising = false;
  for (let i = 1; i < water.length; i++) {
    if (!rising) {
      trough = Math.min(trough, water[i]);
      if (water[i] - trough < 2.5) continue;
      rising = true;
      high = i;
    }
    if (water[i] > water[high]) high = i;
    if (water[high] - water[i] >= 2.5) {
      crests.push(high);
      trough = water[i];
      rising = false;
    }
  }
  const lags = crests.map(peak => {
    const start = Math.max(0, peak - 12);
    const near = fizz.slice(start, peak + 13);
    return (start + near.indexOf(Math.max(...near)) - peak) / 5;
  });
  const steps = levels.slice(1).map((x, i) => Math.abs(x - levels[i]));
  levels.sort((a, b) => a - b);
  return {
    bass: bass / energy, spray: changes / energy,
    spread: levels[Math.floor(levels.length * .95)] - levels[Math.floor(levels.length * .05)],
    largestStep: Math.max(...steps),
    spacing: (crests[crests.length - 1] - crests[0]) / (5 * (crests.length - 1)),
    lag: lags.reduce((sum, n) => sum + n, 0) / lags.length,
  };
}

it('lets the foam follow the low swell and keeps the return audible in mono', () => {
  const waves = measure(.4, .28, .58, 60);
  expect(waves.bass).toBeGreaterThan(.2);
  expect(waves.bass).toBeLessThan(.3);
  expect(waves.spacing).toBeGreaterThan(8);
  expect(waves.spacing).toBeLessThan(13);
  expect(waves.lag).toBeGreaterThan(.45);
  expect(waves.lag).toBeLessThan(1.8);
  expect(waves.spread).toBeGreaterThan(4);
  expect(waves.spread).toBeLessThan(7.5);
  expect(waves.largestStep).toBeLessThan(2.8);
});

it('gives Gentle Tide longer, quieter swells and responds to wave size alone', () => {
  const tide = measure(.78, .10, .42, 60);
  const small = measure(.10, .10, .42, 60);
  expect(tide.spacing).toBeGreaterThan(12);
  expect(tide.spacing).toBeGreaterThan(1.5 * small.spacing);
  expect(tide.largestStep).toBeLessThan(2.5);
  expect(tide.spread).toBeGreaterThan(3);
  expect(tide.spread).toBeLessThan(6);
});

it('lifts the spray with foam and the bass with undertow', () => {
  expect(measure(.4, 1, .58).spray).toBeGreaterThan(2 * measure(.4, 0, .58).spray);
  expect(measure(.4, .28, 1).bass).toBeGreaterThan(1.8 * measure(.4, .28, 0).bass);
});
