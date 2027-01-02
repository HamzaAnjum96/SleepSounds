import { expect, it } from 'vitest';
import { FanVoice } from '../src/audio/fan';

type Sliders = [speed: number, hum: number, airflow: number, size: number];
const bedside: Sliders = [.08, .5, .38, .18];
const workshop: Sliders = [.45, .55, .9, .75];

function createVoice(rate: number) {
  let state = 32;
  return new FanVoice(rate, () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  });
}

const rate = 32000;
function render(seconds: number, sliders: Sliders) {
  const left = new Float32Array(rate * seconds), right = left.slice();
  createVoice(rate).render(left, right, ...sliders);
  return left;
}

/** Strength of one pitch, averaged over one-second stretches. */
function pitch(signal: ArrayLike<number>, sampleRate: number, hz: number) {
  const step = 2 * Math.PI * hz / sampleRate;
  let total = 0, stretches = 0;
  for (let start = 0; start + sampleRate <= signal.length; start += sampleRate) {
    let re = 0, im = 0;
    for (let i = 0; i < sampleRate; i++) {
      re += signal[start + i] * Math.cos(step * i);
      im += signal[start + i] * Math.sin(step * i);
    }
    total += (re * re + im * im) / sampleRate ** 2;
    stretches++;
  }
  return total / stretches;
}

/** How often, and how deeply, the blades chop the air. Needs hum at zero. */
function flutter(signal: Float32Array) {
  const envelope = new Float64Array(signal.length / 32);
  signal.forEach((x, i) => { envelope[i >> 5] += Math.abs(x) / 32; });
  const mean = envelope.reduce((sum, x) => sum + x, 0) / envelope.length;
  let best = { hz: 0, depth: 0 };
  for (let hz = 40; hz <= 180; hz++) {
    const depth = 2 * Math.sqrt(pitch(envelope, rate / 32, hz)) / mean;
    if (depth > best.depth) best = { hz, depth };
  }
  return best;
}

/** Brightness as the power of the slope over the power itself. */
function brightness(signal: Float32Array) {
  let energy = 0, slope = 0;
  for (let i = 1; i < signal.length; i++) {
    energy += signal[i] ** 2;
    slope += (signal[i] - signal[i - 1]) ** 2;
  }
  return slope / energy;
}

it.each([32000, 44100, 48000, 96000])('turns the same way across buffer sizes and sharp edits at %i Hz', hz => {
  const full = createVoice(hz), split = createVoice(hz);
  const left = new Float32Array(Math.floor(.4 * hz) + 37), right = left.slice();
  const l = left.slice(), r = right.slice();
  for (let corner = 0; corner < 16; corner++) {
    const sliders: Sliders = [corner & 1, (corner >> 1) & 1, (corner >> 2) & 1, corner >> 3];
    full.render(left, right, ...sliders);
    for (let i = 0; i < left.length; i += 173) {
      split.render(l.subarray(i, i + 173), r.subarray(i, i + 173), ...sliders);
    }
    expect(left.every((x, i) => x === l[i] && right[i] === r[i])).toBe(true);
    // A fan is one small thing in one place, and sounded worse when widened.
    expect(left.every((x, i) => x === right[i])).toBe(true);
    expect(left.reduce((peak, x) => Math.max(peak, Math.abs(x)), 0)).toBeLessThan(.9);
  }
});

it('chops the air gently by the bed, and slower and deeper in a workshop', () => {
  const small = flutter(render(20, [.08, 0, .38, .18]));
  const large = flutter(render(20, [.45, 0, .9, .75]));
  expect(small.hz).toBeGreaterThan(75);
  expect(small.hz).toBeLessThan(85);
  expect(small.depth).toBeGreaterThan(.03);
  expect(small.depth).toBeLessThan(.15);
  expect(large.hz).toBeLessThan(70);
  expect(large.depth).toBeGreaterThan(1.5 * small.depth);
});

it('spins faster with Speed', () => {
  const slow = flutter(render(15, [0, 0, .5, .3])), fast = flutter(render(15, [1, 0, .5, .3]));
  expect(fast.hz).toBeGreaterThan(2 * slow.hz);
});

it('adds the motor with Hum and leaves the air alone', () => {
  const still = render(10, [.08, 0, .38, .18]), humming = render(10, [.08, 1, .38, .18]);
  for (const hz of [120, 240, 360]) {
    expect(pitch(humming, rate, hz)).toBeGreaterThan(10 * pitch(still, rate, hz));
  }
  const between = (signal: Float32Array) => [500, 700, 900, 1100].reduce((sum, hz) => sum + pitch(signal, rate, hz), 0);
  expect(between(humming) / between(still)).toBeCloseTo(1, 1);
});

it('moves more air with Airflow, and more of the low notes with Fan size', () => {
  const power = (signal: Float32Array) => signal.reduce((sum, x) => sum + x * x, 0) / signal.length;
  expect(power(render(10, [.08, .5, 1, .18]))).toBeGreaterThan(1.5 * power(render(10, [.08, .5, 0, .18])));
  expect(brightness(render(10, [.08, .5, .38, 0]))).toBeGreaterThan(1.3 * brightness(render(10, [.08, .5, .38, .5])));
});

// Real household fans have little above 4 kHz. 0.0539 here sounded of hiss.
it('keeps the rush soft, like a fan across the room', () => {
  expect(brightness(render(10, bedside))).toBeLessThan(.04);
  expect(brightness(render(10, workshop))).toBeLessThan(.052);
});

it.each([['bedside', bedside], ['workshop', workshop]] as const)('holds a steady hush: %s', (_, sliders) => {
  const signal = render(40, sliders);
  const levels = Array.from({ length: 80 }, (_, i) =>
    10 * Math.log10(signal.subarray(i * rate / 2, (i + 1) * rate / 2).reduce((sum, x) => sum + x * x, 0)),
  ).sort((a, b) => a - b);
  expect(levels[75] - levels[4]).toBeLessThan(2);
});

// With Speed and Hum both up, the blades' overtones used to rub against the motor's.
it('keeps its hum mellow when it runs fast', () => {
  const edge = (speed: number) => {
    const signal = render(20, [speed, 1, .38, .18]);
    return pitch(signal, rate, 360) / pitch(signal, rate, 120);
  };
  expect(edge(1)).toBeLessThan(.65 * edge(0));
});

it('keeps the motor audible behind the air in Bedroom Fan', () => {
  const signal = render(10, bedside);
  const power = signal.reduce((sum, x) => sum + x * x, 0) / signal.length;
  const share = 2 * pitch(signal, rate, 120) / power;
  expect(share).toBeGreaterThan(.014);
  expect(share).toBeLessThan(.028);
});

it('eases the air path when changing the fan size during playback', () => {
  const unchanged = createVoice(rate), changed = createVoice(rate);
  const l = new Float32Array(128), a = l.slice(), r = l.slice();
  let start = 0, end = 0;
  for (let block = 0; block <= 400; block++) {
    unchanged.render(l, r, ...bedside);
    changed.render(a, r, ...(block < 250 ? bedside : workshop));
    if (block === 250 || block === 400) {
      const delta = a.reduce((sum, x, i) => sum + (x - l[i]) ** 2, 0);
      const energy = l.reduce((sum, x) => sum + x * x, 0);
      if (block === 250) start = delta / energy;
      else end = delta / energy;
    }
  }
  expect(start).toBeLessThan(.012);
  expect(end).toBeGreaterThan(.08);
});
