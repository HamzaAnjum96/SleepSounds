import { expect, it } from 'vitest';
import { TentVoice } from '../src/audio/tent';

const defaults = [.46, .48, .38];
const rate = 48000;

function render(settings = defaults, frames = rate, sampleRate = rate, block = 128, changeAt = 0) {
  let state = 32;
  const voice = new TentVoice(sampleRate, () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  });
  const left = new Float32Array(frames), right = new Float32Array(frames);
  for (let i = 0; i < frames; i += block) {
    const [rain, fabric, drops] = i < changeAt ? defaults : settings;
    voice.render(left.subarray(i, i + block), right.subarray(i, i + block), rain, fabric, drops);
  }
  return { left, right };
}

it('keeps drop timing across block boundaries and eases live changes without restarting', () => {
  const at = 1280;
  const before = render(), unbroken = render(defaults, rate, rate, rate);
  const full = render([1, 1, 1]), edited = render([1, 1, 1], rate, rate, 128, at);
  for (const side of ['left', 'right'] as const) {
    expect(before[side].every((v, i) => v === unbroken[side][i])).toBe(true);
    expect(edited[side][at]).toBeCloseTo(before[side][at], 3);
    expect(edited[side].subarray(rate * .75).every((v, i) => v === full[side][i + rate * .75])).toBe(true);
  }
});

it.each([32000, 44100, 48000, 96000])('keeps soft peaks and stereo detail at every slider corner at %i Hz', sr => {
  for (let corner = 0; corner < 8; corner++) {
    const { left, right } = render([corner & 1, corner >> 1 & 1, corner >> 2], sr, sr);
    let l = 0, r = 0, cross = 0, peak = 0;
    for (let i = 0; i < sr; i++) {
      l += left[i] ** 2;
      r += right[i] ** 2;
      cross += left[i] * right[i];
      peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
    }
    const mono = .5 + cross / (l + r);
    expect(peak).toBeLessThan(.72);
    expect(mono).toBeGreaterThan(.81);
    expect(mono).toBeLessThan(.98);
    expect(cross / Math.sqrt(l * r)).toBeLessThan(.985);
  }
});

// Goertzel power over consecutive 20 ms windows at 48 kHz.
function power(samples: Float32Array, hz: number) {
  const k = 2 * Math.cos(2 * Math.PI * hz / rate);
  let total = 0;
  for (let i = 0; i < samples.length; i += 960) {
    let a = 0, b = 0;
    for (let j = i; j < i + 960; j++) {
      const y = samples[j] + k * a - b;
      b = a;
      a = y;
    }
    total += a * a + b * b - k * a * b;
  }
  return total;
}

function spread({ left, right }: ReturnType<typeof render>, ms: number) {
  const size = rate * ms / 1000;
  const power: number[] = [];
  for (let i = 0; i < left.length; i += size) {
    let energy = 0;
    for (let j = i; j < i + size; j++) energy += left[j] ** 2 + right[j] ** 2;
    power.push(energy);
  }
  power.sort((a, b) => a - b);
  return 10 * Math.log10(power[power.length * .95] / power[power.length * .05]);
}

it('separates the steady outside rain, low fabric vibration and close patter', () => {
  for (const [control, target, other, ratio] of [[0, 3000, 50, 1.8], [1, 50, 3000, 20], [2, 800, 50, 10]]) {
    const vary = (value: number) => render(defaults.map((v, i) => i === control ? value : v));
    const low = vary(0), high = vary(1);
    const change = (hz: number) => power(high.left, hz) / power(low.left, hz);
    expect(change(target)).toBeGreaterThan(ratio);
    expect(Math.abs(change(other) - 1)).toBeLessThan(.25);
    if (control === 0) expect(spread(high, 2)).toBeLessThan(spread(low, 2) - 2);
    if (control === 2) expect(spread(high, 2)).toBeGreaterThan(spread(low, 2) + 2);
  }
});

it('keeps the field recording’s quick patter without large swells or isolated pops', () => {
  const rain = render(defaults, rate * 8);
  const fast = spread(rain, 2), slow = spread(rain, 200);
  expect(fast).toBeGreaterThan(9);
  expect(fast).toBeLessThan(13);
  expect(slow).toBeLessThan(2.7);
  const { left, right } = rain;
  const at = (hz: number) => power(left, hz) + power(right, hz);
  expect(at(800)).toBeGreaterThan(6 * at(4000));
  expect(at(16000)).toBeLessThan(.05 * at(4000));
  let energy = 0, peak = 0;
  for (let i = 0; i < left.length; i++) {
    peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
    energy += left[i] ** 2 + right[i] ** 2;
  }
  const rms = Math.sqrt(energy / (2 * left.length));
  expect(Math.abs(20 * Math.log10(rms) + 25)).toBeLessThan(.5);
  expect(peak / rms).toBeLessThan(10);
});
