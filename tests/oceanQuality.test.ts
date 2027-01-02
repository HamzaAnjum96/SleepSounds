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

// Follow the rise and fall of the surf in 100 ms windows. The low pass
// estimates the weight of the undertow. Differences emphasise spray.
function measure(size: number, foam: number, depth: number) {
  const rate = 32000;
  const voice = createVoice(rate), low = new Filter(rate, 'low', 125, .707);
  const left = new Float32Array(rate / 10), right = left.slice();
  let energy = 0, bass = 0, changes = 0, last = 0, motion = 0, previous = 0;
  for (let block = 0; block < 160; block++) {
    voice.render(left, right, size, foam, depth);
    let sum = 0;
    for (let i = 0; i < left.length; i++) {
      const mid = (left[i] + right[i]) * .5;
      sum += mid * mid;
      bass += low.sample(mid) ** 2;
      changes += (mid - last) ** 2;
      last = mid;
    }
    energy += sum;
    const db = 10 * Math.log10(sum / left.length);
    if (block) motion += (db - previous) ** 2;
    previous = db;
  }
  return { bass: bass / energy, spray: changes / energy, motion: Math.sqrt(motion / 159) };
}

it('keeps the low crash and the detail of the breaking lip in mono', () => {
  const waves = measure(.4, .28, .58);
  expect(waves.bass).toBeGreaterThan(.2);
  expect(waves.bass).toBeLessThan(.3);
  expect(waves.motion).toBeGreaterThan(.95);
  expect(waves.motion).toBeLessThan(1.6);
});

it('slows the surf as wave size increases', () => {
  expect(measure(0, .28, .58).motion).toBeGreaterThan(1.2 * measure(1, .28, .58).motion);
});

it('lifts the spray with foam and the bass with undertow', () => {
  expect(measure(.4, 1, .58).spray).toBeGreaterThan(2 * measure(.4, 0, .58).spray);
  expect(measure(.4, .28, 1).bass).toBeGreaterThan(1.8 * measure(.4, .28, 0).bass);
});
