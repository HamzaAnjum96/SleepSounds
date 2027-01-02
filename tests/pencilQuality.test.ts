import { expect, it } from 'vitest';
import { PencilVoice } from '../src/audio/pencil';

const rate = 48000;
const defaults = [.45, .5, .4] as const;

function render(settings: readonly number[], seconds = 8, block = 128, hz = rate) {
  let state = 32;
  const voice = new PencilVoice(hz, () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  });
  const left = new Float32Array(seconds * hz), right = left.slice();
  for (let i = 0; i < left.length; i += block) {
    voice.render(left.subarray(i, i + block), right.subarray(i, i + block), settings[0], settings[1], settings[2]);
  }
  return { left, right };
}

it('preserves strokes, lifts and rests across arbitrary buffer boundaries', () => {
  const whole = render(defaults, 1, rate);
  for (const size of [37, 128]) {
    const { left, right } = render(defaults, 1, size);
    expect(left.every((v, i) => v === whole.left[i] && right[i] === whole.right[i])).toBe(true);
  }
});

// Follow the pencil's bright scrape with 10 ms windows of residual
// power after subtracting a 3 kHz one-pole low pass.
function measure(settings: readonly number[]) {
  const { left, right } = render(settings);
  const step = 1 - Math.exp(-2 * Math.PI * 3000 / rate);
  let l = 0, r = 0, power = 0, high = 0;
  const windows: number[] = [];
  const size = rate / 100;
  for (let i = 0; i < left.length; i += size) {
    let energy = 0;
    for (let j = i; j < i + size; j++) {
      l += step * (left[j] - l);
      r += step * (right[j] - r);
      energy += (left[j] - l) ** 2 + (right[j] - r) ** 2;
      power += left[j] ** 2 + right[j] ** 2;
    }
    high += energy;
    windows.push(energy);
  }
  let last = -100, active = 0;
  const starts: number[] = [];
  windows.forEach((energy, i) => {
    if (energy > .5 * high / windows.length) {
      active++;
      if (i - last > 2) starts.push(i * 10);
      last = i;
    }
  });
  return { starts, active: active / windows.length, fraction: high / power, level: 10 * Math.log10(power / (2 * left.length)) };
}

it('alternates brief strokes and rests at the recorded pace', () => {
  const { starts, active, fraction, level } = measure(defaults);
  const gaps = starts.slice(1).map((time, i) => time - starts[i]);
  // The eight-second reference has 39 strokes with 43.6% of windows active.
  expect(starts.length).toBeGreaterThan(31);
  expect(starts.length).toBeLessThan(46);
  expect(active).toBeGreaterThan(.38);
  expect(active).toBeLessThan(.5);
  expect(Math.min(...gaps)).toBeLessThan(120);
  expect(Math.max(...gaps)).toBeGreaterThan(400);
  expect(fraction).toBeGreaterThan(.32);
  // Limit the bright scrape while leaving the strokes distinguishable.
  expect(fraction).toBeLessThan(.35);
  expect(level).toBeGreaterThan(-28);
  expect(level).toBeLessThan(-24);
});

it('changes pace, paper grain and pencil pressure independently', () => {
  const vary = (index: number, value: number) => measure(defaults.map((v, i) => i === index ? value : v));
  const slow = vary(0, 0), fast = vary(0, 1);
  expect(fast.starts.length).toBeGreaterThan(1.5 * slow.starts.length);
  expect(Math.abs(fast.level - slow.level)).toBeLessThan(2);
  const smooth = vary(1, 0), coarse = vary(1, 1);
  expect(coarse.fraction).toBeGreaterThan(2 * smooth.fraction);
  const light = vary(2, 0), firm = vary(2, 1);
  expect(firm.level).toBeGreaterThan(light.level + 5);
  expect(Math.abs(firm.starts.length - light.starts.length)).toBeLessThan(4);
});

it.each([32000, 44100, 48000, 96000])('keeps stereo width and headroom at every slider corner at %i Hz', hz => {
  for (let mask = 0; mask < 8; mask++) {
    const { left, right } = render([mask & 1, mask >> 1 & 1, mask >> 2 & 1], 2, 128, hz);
    let peak = 0, l = 0, r = 0, cross = 0;
    for (let i = 0; i < left.length; i++) {
      peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
      l += left[i] ** 2;
      r += right[i] ** 2;
      cross += left[i] * right[i];
    }
    const mono = .5 + cross / (l + r);
    expect(peak).toBeGreaterThan(.1);
    expect(peak).toBeLessThan(.49);
    expect(mono).toBeGreaterThan(.81);
    expect(mono).toBeLessThan(.98);
    expect(cross / Math.sqrt(l * r)).toBeLessThan(.985);
  }
});
