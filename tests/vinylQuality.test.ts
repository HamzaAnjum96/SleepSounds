import { expect, it } from 'vitest';
import { VinylVoice } from '../src/audio/vinyl';

const defaults = [.48, .4, .52] as const;
const rate = 48000;

function render(settings: readonly number[], seconds = 8, block = 128, hz = rate) {
  let state = 32;
  const voice = new VinylVoice(hz, () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  });
  const left = new Float32Array(seconds * hz), right = left.slice();
  for (let i = 0; i < left.length; i += block) {
    voice.render(left.subarray(i, i + block), right.subarray(i, i + block), settings[0], settings[1], settings[2]);
  }
  return { left, right };
}

it('keeps dust contacts and their tails intact across buffer boundaries', () => {
  const whole = render(defaults, 1, rate);
  for (const block of [37, 128]) {
    const { left, right } = render(defaults, 1, block);
    expect(left.every((v, i) => v === whole.left[i] && right[i] === whole.right[i])).toBe(true);
  }
});

// Count bright peaks in either channel after removing a 1 kHz low pass.
// Wait for 2 ms below threshold to avoid counting a single contact twice.
function measure(settings: readonly number[], seconds = 8) {
  const { left, right } = render(settings, seconds);
  const step = 1 - Math.exp(-2 * Math.PI * 1000 / rate);
  let l = 0, r = 0, power = 0, high = 0, peak = 0;
  for (let i = 0; i < left.length; i++) {
    power += left[i] ** 2 + right[i] ** 2;
    peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
  }
  const rms = Math.sqrt(power / (2 * left.length));
  const hits: number[] = [];
  let last = -rate, brightest = 0;
  for (let i = 0; i < left.length; i++) {
    l += step * (left[i] - l);
    r += step * (right[i] - r);
    const a = left[i] - l, b = right[i] - r;
    high += a * a + b * b;
    const bright = Math.max(Math.abs(a), Math.abs(b));
    brightest = Math.max(brightest, bright);
    if (bright > 2 * rms) {
      if (i - last > .002 * rate) hits.push(i);
      last = i;
    }
  }
  return { hits, rms, high, brightest: brightest / rms, fraction: high / power, crest: peak / rms };
}

it('keeps a low bed with irregular soft ticks at the measured runout rate', () => {
  const { hits, fraction, crest, brightest } = measure(defaults);
  // The reference has 61 distinct peaks in eight seconds.
  expect(hits.length).toBeGreaterThan(40);
  expect(hits.length).toBeLessThan(85);
  const gaps = hits.slice(1).map((t, i) => t - hits[i]);
  expect(Math.min(...gaps)).toBeLessThan(.02 * rate);
  expect(Math.max(...gaps)).toBeGreaterThan(.25 * rate);
  expect(fraction).toBeGreaterThan(.02);
  expect(fraction).toBeLessThan(.06);
  expect(crest).toBeLessThan(9);
  // Check the sharpest contact separately from peaks in the low rumble.
  expect(brightest).toBeLessThan(3.5);
});

it('adjusts tick density, surface noise and low rumble independently', () => {
  const vary = (index: number, value: number) => measure(defaults.map((v, i) => i === index ? value : v), 3);
  const clean = vary(0, 0), dusty = vary(0, 1);
  expect(dusty.hits.length).toBeGreaterThan(clean.hits.length + 30);
  expect(Math.abs(dusty.rms - clean.rms)).toBeLessThan(.005);
  const quiet = vary(1, 0), hiss = vary(1, 1);
  expect(hiss.high).toBeGreaterThan(2.5 * quiet.high);
  expect(Math.abs(hiss.hits.length - quiet.hits.length)).toBeLessThan(10);
  expect(vary(2, 1).rms).toBeGreaterThan(2 * vary(2, 0).rms);
});

it.each([32000, 44100, 48000, 96000])('leaves headroom at every slider corner at %i Hz', hz => {
  for (let mask = 0; mask < 8; mask++) {
    const { left, right } = render([mask & 1, mask >> 1 & 1, mask >> 2 & 1], 1, 128, hz);
    let peak = 0;
    for (let i = 0; i < left.length; i++) peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
    expect(peak).toBeGreaterThan(.05);
    expect(peak).toBeLessThan(.55);
  }
});
