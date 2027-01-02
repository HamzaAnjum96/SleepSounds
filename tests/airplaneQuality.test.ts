import { expect, it } from 'vitest';
import { AirplaneVoice } from '../src/audio/airplane';
import { Filter } from '../src/audio/voiceFilters';

type Sliders = [altitude: number, cabin: number, turbulence: number];

function createVoice(rate: number, seed = 32) {
  let state = seed;
  return new AirplaneVoice(rate, () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  });
}

const rate = 32000;
function render(seconds: number, sliders: Sliders, seed?: number) {
  const left = new Float32Array(rate * seconds), right = left.slice();
  createVoice(rate, seed).render(left, right, ...sliders);
  return { left, right, mono: left.map((x, i) => (x + right[i]) / 2) };
}

const power = (signal: Float32Array) => signal.reduce((sum, x) => sum + x * x, 0) / signal.length;

function filtered(signal: Float32Array, kind: 'high' | 'low', hz: number) {
  const first = new Filter(rate, kind, hz, .7), second = new Filter(rate, kind, hz, .7);
  return signal.map(x => second.sample(first.sample(x)));
}

/** Levels in decibels over consecutive windows, quietest first. */
function levels(signal: Float32Array, seconds: number) {
  const size = rate * seconds;
  return Array.from({ length: Math.floor(signal.length / size) }, (_, i) =>
    10 * Math.log10(power(signal.subarray(i * size, (i + 1) * size)))).sort((a, b) => a - b);
}

const spread = (signal: Float32Array, seconds: number) => {
  const sorted = levels(signal, seconds);
  return sorted[Math.floor(.95 * sorted.length)] - sorted[Math.floor(.05 * sorted.length)];
};

/** Strength of one pitch in each quarter second. */
function swell(signal: Float32Array, hz: number) {
  const size = rate / 4, step = 2 * Math.PI * hz / rate;
  return Array.from({ length: Math.floor(signal.length / size) }, (_, n) => {
    let re = 0, im = 0;
    for (let i = n * size; i < (n + 1) * size; i++) {
      re += signal[i] * Math.cos(step * i);
      im += signal[i] * Math.sin(step * i);
    }
    return 2 * Math.hypot(re, im) / size;
  });
}

it.each([32000, 44100, 48000, 96000])('holds its course across buffer sizes and sharp edits at %i Hz', hz => {
  const full = createVoice(hz), split = createVoice(hz);
  const left = new Float32Array(Math.floor(.6 * hz) + 37), right = left.slice();
  const l = left.slice(), r = right.slice();
  for (let corner = 0; corner < 8; corner++) {
    const sliders: Sliders = [corner & 1, (corner >> 1) & 1, corner >> 2];
    full.render(left, right, ...sliders);
    for (let i = 0; i < left.length; i += 173) {
      split.render(l.subarray(i, i + 173), r.subarray(i, i + 173), ...sliders);
    }
    expect(left.every((x, i) => x === l[i] && right[i] === r[i])).toBe(true);
    for (const side of [left, right]) {
      expect(side.reduce((peak, x) => Math.max(peak, Math.abs(x)), 0)).toBeLessThan(.9);
    }
  }
});

it('is a low roar with quiet air on top, not a hiss', () => {
  const { mono } = render(20, [.5, .6, .3]);
  const total = power(mono);
  expect(power(filtered(mono, 'low', 500)) / total).toBeGreaterThan(.8);
  expect(power(filtered(mono, 'high', 4000)) / total).toBeLessThan(.008);
});

// The ears share low notes in a cabin and hear separate things higher up. Two
// widths matter: lows that stay solid, and a roar that isn't stuck in the middle.
it('shares the lows between the ears and opens out above them', () => {
  const { left, right, mono } = render(20, [.5, .6, .3]);
  const sides = left.map((x, i) => (x - right[i]) / 2);
  const share = (low: number, high: number) => {
    const band = (signal: Float32Array) => power(filtered(filtered(signal, 'high', low), 'low', high));
    return band(sides) / band(mono);
  };
  expect(share(30, 120)).toBeLessThan(.03);
  expect(share(500, 1000)).toBeGreaterThan(.25);
  expect(share(500, 1000)).toBeLessThan(.8);
  expect(share(2000, 8000)).toBeGreaterThan(.5);
});

it('swells as two engines slide in and out of step, without ever cutting out', () => {
  const engine = swell(render(40, [1, 0, 0]).mono, 90).sort((a, b) => a - b);
  const low = engine[Math.floor(.1 * engine.length)], high = engine[Math.floor(.9 * engine.length)];
  expect(high).toBeGreaterThan(1.7 * low);
  expect(high).toBeLessThan(8 * low);
});

// The highest, roughest flight used to push one sample in twelve into the soft limiter.
it('keeps clear of its limiter at the top of the climb', () => {
  const { left } = render(40, [1, 0, 1]);
  expect(left.filter(x => Math.abs(x) > .5).length / left.length).toBeLessThan(.045);
});

it('climbs with Altitude, hushes with Cabin hush, and lurches with Turbulence', () => {
  const engine = (sliders: Sliders, hz: number) => swell(render(20, sliders).mono, hz).reduce((sum, x) => sum + x, 0);
  expect(engine([1, .6, 0], 90)).toBeGreaterThan(2 * engine([0, .6, 0], 64));

  const quiet = render(20, [.5, 0, 0]).mono, hushed = render(20, [.5, 1, 0]).mono;
  expect(power(filtered(hushed, 'high', 1500))).toBeGreaterThan(6 * power(filtered(quiet, 'high', 1500)));
  expect(power(filtered(hushed, 'low', 200))).toBeLessThan(1.1 * power(filtered(quiet, 'low', 200)));

  const smooth = render(60, [.5, .6, 0]).mono, rough = render(60, [.5, .6, 1]).mono;
  expect(spread(smooth, .5)).toBeLessThan(2.5);
  expect(spread(rough, .5)).toBeGreaterThan(1.8 * spread(smooth, .5));
});

// In 0.29 the level in a stretch of chop wandered by more than 4 dB, in short gusts.
it.each([32, 7, 83261])('rides over rough air without a jolt (seed %i)', seed => {
  expect(spread(render(60, [.5, .55, .75], seed).mono, .2)).toBeLessThan(3.6);
});

it('keeps Cruise centred on the cabin roar with a steady level', () => {
  const { mono } = render(20, [.5, .6, .3]);
  const low = power(filtered(mono, 'low', 125)) / power(mono);
  expect(low).toBeGreaterThan(.2);
  expect(low).toBeLessThan(.35);
  const windows = levels(mono, .25);
  expect(windows[.9 * windows.length] - windows[.1 * windows.length]).toBeLessThan(2.25);
});
