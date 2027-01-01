import { expect, it } from 'vitest';
import { WaterfallVoice } from '../src/audio/waterfall';

const rate = 48000;
const defaults = [.55, .38, .54] as const;

function render(settings: readonly number[] = defaults, frames = rate, block = frames) {
  let state = 32;
  const voice = new WaterfallVoice(rate, () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  });
  const left = new Float32Array(frames), right = new Float32Array(frames);
  for (let i = 0; i < frames; i += block) {
    voice.render(left.subarray(i, i + block), right.subarray(i, i + block), settings[0], settings[1], settings[2]);
  }
  return { left, right };
}

it('keeps every sample of both banks across arbitrary render boundaries', () => {
  const whole = render();
  for (const block of [127, 128]) {
    const { left, right } = render(defaults, rate, block);
    expect(left.every((v, i) => v === whole.left[i] && right[i] === whole.right[i])).toBe(true);
  }
});

// Goertzel power in 20 ms windows. Probe the broad humps and dips of the
// field recording without storing a sample or requiring a full FFT.
function power(samples: Float32Array, hz: number) {
  const k = 2 * Math.cos(2 * Math.PI * hz / rate);
  const size = rate / 50;
  let energy = 0;
  for (let i = 0; i < samples.length; i += size) {
    let a = 0, b = 0;
    for (let j = i; j < i + size; j++) {
      const value = samples[j] + k * a - b;
      b = a;
      a = value;
    }
    energy += a * a + b * b - k * a * b;
  }
  return energy;
}

it('keeps the two bands of falling water audible and rolls off the fine mist', () => {
  const { left, right } = render(defaults, 8 * rate);
  const at = (hz: number) => power(left, hz) + power(right, hz);
  expect(at(950)).toBeGreaterThan(3 * at(600));
  expect(at(2000)).toBeGreaterThan(2 * at(1450));
  expect(at(6000)).toBeGreaterThan(2 * at(3400));
  expect(at(11000)).toBeLessThan(.05 * at(6000));

  const windows: number[] = [];
  for (let i = 0; i < left.length; i += rate / 5) {
    let energy = 0;
    for (let j = i; j < i + rate / 5; j++) energy += left[j] ** 2 + right[j] ** 2;
    windows.push(energy);
  }
  windows.sort((a, b) => a - b);
  const range = 10 * Math.log10(windows[Math.floor(windows.length * .95)] / windows[Math.floor(windows.length * .05)]);
  expect(range).toBeGreaterThan(.4);
  expect(range).toBeLessThan(1.8);
});

it('lets flow, spray and pool depth change distinct parts of the spectrum', () => {
  for (const [index, target, other] of [[0, 950, 250], [1, 6000, 950], [2, 250, 6000]]) {
    const vary = (value: number) => render(defaults.map((v, i) => i === index ? value : v)).left;
    const soft = vary(0), full = vary(1);
    expect(power(full, target)).toBeGreaterThan(4 * power(soft, target));
    expect(Math.abs(power(full, other) / power(soft, other) - 1)).toBeLessThan(.1);
  }
});
