import { expect, it } from 'vitest';
import { BoatVoice } from '../src/audio/boat';

function createVoice(rate: number) {
  let state = 32;
  return new BoatVoice(rate, () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  });
}

it.each([32000, 44100, 48000, 96000])('preserves each creak across edits and buffer sizes at %i Hz', rate => {
  const full = createVoice(rate), split = createVoice(rate);
  const left = new Float32Array(Math.floor(.3 * rate) + 37), right = left.slice();
  const l = left.slice(), r = right.slice();
  for (let corner = 0; corner < 8; corner++) {
    const water = corner & 1, wood = (corner >> 1) & 1, rope = corner >> 2;
    full.render(left, right, water, wood, rope);
    for (let i = 0; i < left.length; i += 173) {
      split.render(l.subarray(i, i + 173), r.subarray(i, i + 173), water, wood, rope);
    }
    expect(left.every((v, i) => v === l[i] && right[i] === r[i])).toBe(true);
    let energy = 0, mono = 0, peak = 0;
    for (let i = 0; i < left.length; i++) {
      energy += (l[i] ** 2 + r[i] ** 2) / 2;
      mono += ((l[i] + r[i]) / 2) ** 2;
      peak = Math.max(peak, Math.abs(l[i]), Math.abs(r[i]));
    }
    expect(Math.sqrt(energy / left.length)).toBeGreaterThan(.01);
    expect(peak).toBeLessThan(.6);
    expect(mono / energy).toBeGreaterThan(.81);
    expect(mono / energy).toBeLessThan(.98);
  }
});

const rate = 32000;

function mono(water: number, wood: number, rope: number) {
  const left = new Float32Array(rate * 5), right = left.slice();
  createVoice(rate).render(left, right, water, wood, rope);
  return left.map((v, i) => (v + right[i]) / 2);
}

// Subtract two renders with identical timing to isolate each slider.
// Count active 10 ms windows and compare high-frequency content.
function measure(signal: Float32Array, base: Float32Array) {
  const size = rate / 100;
  let energy = 0, changes = 0, previous = 0, active = 0;
  for (let i = 0; i < signal.length; i += size) {
    let power = 0;
    for (let j = i; j < i + size; j++) {
      const x = signal[j] - base[j];
      power += x * x;
      changes += (x - previous) ** 2;
      previous = x;
    }
    energy += power;
    if (power > .001) active++;
  }
  return { energy, brightness: changes / energy, activity: active * size / signal.length };
}

it('keeps water continuous between darker timber creaks and shorter, brighter rope pulls', () => {
  const base = mono(0, 0, 0);
  const wash = measure(mono(1, 0, 0), base);
  const wood = measure(mono(0, 1, 0), base);
  const rope = measure(mono(0, 0, 1), base);
  expect(wash.activity).toBeGreaterThan(.95);
  expect(wood.activity).toBeGreaterThan(.3);
  expect(wood.activity).toBeLessThan(.8);
  expect(rope.activity).toBeGreaterThan(.1);
  expect(rope.activity).toBeLessThan(wood.activity);
  expect(rope.brightness).toBeGreaterThan(1.2 * wood.brightness);
  expect(wood.energy).toBeGreaterThan(2 * wash.energy);
  expect(rope.energy).toBeGreaterThan(wash.energy);
});

it('keeps the timber and line clear over water in At Anchor', () => {
  const base = mono(.48, 0, 0);
  const creaks = measure(mono(.48, .4, .34), base);
  const wash = measure(base, mono(0, 0, 0));
  expect(creaks.energy).toBeGreaterThan(3 * wash.energy);
});
