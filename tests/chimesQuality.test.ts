import { expect, it } from 'vitest';
import { ChimesVoice } from '../src/audio/chimes';

type Sliders = [breeze: number, brightness: number, ring: number];

function createVoice(rate: number, seed = 32) {
  let state = seed;
  return new ChimesVoice(rate, () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  });
}

const rate = 32000;
function render(seconds: number, sliders: Sliders, seed = 32) {
  const left = new Float32Array(rate * seconds), right = left.slice();
  createVoice(rate, seed).render(left, right, ...sliders);
  return left.map((x, i) => (x + right[i]) / 2);
}

const firstSound = (signal: Float32Array) => signal.findIndex(x => Math.abs(x) > 1e-4) / rate;
const power = (signal: Float32Array) => signal.reduce((sum, x) => sum + x * x, 0) / signal.length;

/** Times at which the level leaps up within a hundredth of a second. */
function strikes(signal: Float32Array) {
  const size = rate / 100, out: number[] = [];
  const level = Array.from({ length: signal.length / size }, (_, i) =>
    Math.sqrt(power(signal.subarray(i * size, (i + 1) * size))));
  for (let i = 3; i < level.length; i++) {
    if (level[i] > 1e-3 && level[i] > 1.35 * Math.max(level[i - 2], level[i - 3]) && i / 100 - (out.at(-1) ?? -1) > .04) {
      out.push(i / 100);
    }
  }
  return out;
}

it.each([32000, 44100, 48000, 96000])('swings the same way across buffer sizes and sharp edits at %i Hz', hz => {
  const full = createVoice(hz), split = createVoice(hz);
  const left = new Float32Array(Math.floor(1.3 * hz) + 37), right = left.slice();
  const l = left.slice(), r = right.slice();
  let peak = 0;
  for (let corner = 0; corner < 8; corner++) {
    const sliders: Sliders = [corner & 1, (corner >> 1) & 1, corner >> 2];
    full.render(left, right, ...sliders);
    for (let i = 0; i < left.length; i += 173) {
      split.render(l.subarray(i, i + 173), r.subarray(i, i + 173), ...sliders);
    }
    expect(left.every((x, i) => x === l[i] && right[i] === r[i])).toBe(true);
    for (const side of [left, right]) peak = side.reduce((max, x) => Math.max(max, Math.abs(x)), peak);
  }
  expect(peak).toBeGreaterThan(.1);
  expect(peak).toBeLessThan(.85);
});

it('waits in silence, then opens on a strike and never the tail of one', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const opening = firstSound(render(4, [.42, .45, .5], seed));
    expect(opening).toBeGreaterThan(1.6);
    expect(opening).toBeLessThan(2.7);
  }
});

it('rings in tune on one of its five tubes', () => {
  const notes = [220, 246.94, 277.18, 329.63, 369.99];
  for (let seed = 1; seed <= 6; seed++) {
    const signal = render(4, [0, .45, .5], seed);
    const ring = signal.subarray(Math.round(firstSound(signal) * rate) + rate / 10);
    let best = { hz: 0, strength: 0 };
    for (let hz = 200; hz < 1300; hz += .5) {
      const step = 2 * Math.PI * hz / rate;
      let re = 0, im = 0;
      for (let i = 0; i < ring.length; i += 8) {
        re += ring[i] * Math.cos(step * i);
        im += ring[i] * Math.sin(step * i);
      }
      const strength = Math.hypot(re, im);
      if (strength > best.strength) best = { hz, strength };
    }
    expect(Math.min(...notes.map(note => Math.abs(best.hz / note - 1)))).toBeLessThan(.006);
  }
});

it('keeps real silence between the notes, with nothing hissing underneath', () => {
  const signal = render(90, [0, .35, 0]);
  const levels = Array.from({ length: 180 }, (_, i) => power(signal.subarray(i * rate / 2, (i + 1) * rate / 2))).slice(5);
  expect(Math.min(...levels)).toBeLessThan(1e-5 * Math.max(...levels));
});

it('dances in a stronger breeze, in flurries rather than an even beat', () => {
  const calm = strikes(render(120, [.2, .35, .55])), lively = strikes(render(120, [.75, .62, .42]));
  expect(lively.length).toBeGreaterThan(2.5 * calm.length);
  expect(calm.length).toBeGreaterThan(8);
  const gaps = lively.slice(1).map((t, i) => t - lively[i]).sort((a, b) => a - b);
  expect(gaps[Math.floor(.9 * gaps.length)]).toBeGreaterThan(5 * gaps[Math.floor(.2 * gaps.length)]);
});

it('brightens with Brightness and lingers with Ring', () => {
  const slope = (signal: Float32Array) => power(signal.map((x, i) => x - (signal[i - 1] ?? 0))) / power(signal);
  expect(slope(render(30, [.5, 1, .5]))).toBeGreaterThan(2 * slope(render(30, [.5, 0, .5])));
  const tail = (ring: number) => {
    const signal = render(6, [0, .45, ring]), start = Math.round(firstSound(signal) * rate);
    return power(signal.subarray(start + 2 * rate, start + 3 * rate)) / power(signal.subarray(start, start + rate));
  };
  expect(tail(1)).toBeGreaterThan(3 * tail(0));
});
