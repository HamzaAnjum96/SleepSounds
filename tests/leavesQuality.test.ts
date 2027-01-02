import { expect, it } from 'vitest';
import { LeavesVoice } from '../src/audio/leaves';

const rate = 48000;
const defaults = [.45, .5, .32] as const;

function render(settings: readonly number[] = defaults, frames = rate, block = frames, changeAt = 0) {
  let state = 32;
  const voice = new LeavesVoice(rate, () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  });
  const left = new Float32Array(frames), right = new Float32Array(frames);
  for (let i = 0; i < frames; i += block) {
    const [air, leaves, dry] = i < changeAt ? defaults : settings;
    voice.render(left.subarray(i, i + block), right.subarray(i, i + block), air, leaves, dry);
  }
  return { left, right };
}

it('preserves the exact timing of leaf contacts across render boundaries', () => {
  const whole = render();
  for (const block of [127, 128]) {
    const { left, right } = render(defaults, rate, block);
    expect(left.every((v, i) => v === whole.left[i] && right[i] === whole.right[i])).toBe(true);
  }
});

it('eases a preset change while the same branches keep moving', () => {
  const jump = [1, 1, 1], at = 1280;
  const before = render().left;
  const after = render(jump).left;
  const live = render(jump, rate, 128, at).left;
  expect(live[at]).toBeCloseTo(before[at], 3);
  expect(live.subarray(rate / 2).every((v, i) => v === after[i + rate / 2])).toBe(true);
});

// Power at one frequency across 20 ms Goertzel windows.
function power(x: Float32Array, hz: number) {
  const k = 2 * Math.cos(2 * Math.PI * hz / rate);
  let total = 0;
  for (let i = 0; i < x.length; i += 960) {
    let a = 0, b = 0;
    for (let j = i; j < i + 960; j++) {
      const y = x[j] + k * a - b;
      b = a;
      a = y;
    }
    total += a * a + b * b - k * a * b;
  }
  return total;
}

it('separates the low breeze, midrange flutter and bright leaf contacts', () => {
  for (const [index, target, other] of [[0, 150, 9000], [1, 2000, 150], [2, 9000, 150]]) {
    const vary = (v: number) => render(defaults.map((n, i) => i === index ? v : n)).left;
    const soft = vary(0), full = vary(1);
    expect(power(full, target)).toBeGreaterThan(5 * power(soft, target));
    expect(Math.abs(power(full, other) / power(soft, other) - 1)).toBeLessThan(.12);
  }
});

it('keeps the fine crinkles and slower swells of the Monieux recording', () => {
  const { left, right } = render(defaults, rate * 8, 128);
  const at = (hz: number) => power(left, hz) + power(right, hz);
  expect(at(9000)).toBeGreaterThan(.08 * at(2000));
  expect(at(16000)).toBeLessThan(.09 * at(9000));

  function spread(ms: number) {
    const size = ms * rate / 1000;
    const windows: number[] = [];
    for (let i = 0; i < left.length; i += size) {
      let energy = 0;
      for (let j = i; j < i + size; j++) energy += left[j] ** 2 + right[j] ** 2;
      windows.push(energy);
    }
    windows.sort((a, b) => a - b);
    return 10 * Math.log10(windows[windows.length * .95] / windows[windows.length * .05]);
  }
  const slow = spread(200), fast = spread(2);
  expect(slow).toBeGreaterThan(3);
  expect(slow).toBeLessThan(4);
  expect(fast - slow).toBeGreaterThan(1);
  expect(fast).toBeLessThan(6.3);
});
