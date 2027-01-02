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

/** Brightness as the power of the slope over the power itself. */
const slope = (signal: Float32Array) => power(signal.map((x, i) => i ? x - signal[i - 1] : 0)) / power(signal);
const middle = (values: number[]) => [...values].sort((a, b) => a - b)[values.length >> 1];

/** Times at which a fresh knock stands out. Ringing tubes waver, so this
 *  listens to the very top of the sound, which fades almost at once. */
function strikes(signal: Float32Array) {
  const size = rate / 50;
  const edge = signal.map((x, i) => i > 1 ? x - 2 * signal[i - 1] + signal[i - 2] : 0);
  const level = Array.from({ length: signal.length / size }, (_, i) =>
    Math.sqrt(power(edge.subarray(i * size, (i + 1) * size))));
  const loudest = level.reduce((max, x) => Math.max(max, x), 0);
  return level.flatMap((x, i) =>
    i > 3 && x > .004 * loudest && x > 1.6 * Math.max(...level.slice(i - 4, i)) ? [i / 50] : []);
}

/** How far the lowest note of the opening strike strays from a straight fade, in dB. */
function shimmer(ring: Float32Array) {
  const size = Math.round(.08 * rate);
  const follow = (hz: number) => {
    const out: number[] = [], step = 2 * Math.PI * hz / rate;
    for (let at = 0; at + size <= ring.length; at += size / 2) {
      let re = 0, im = 0;
      for (let i = 0; i < size; i++) {
        const w = 1 - Math.cos(2 * Math.PI * i / size);
        re += w * ring[at + i] * Math.cos(step * i);
        im += w * ring[at + i] * Math.sin(step * i);
      }
      out.push(20 * Math.log10(Math.hypot(re, im)));
    }
    return out;
  };
  const sum = (values: number[]) => values.reduce((total, x) => total + x, 0);
  const [levels] = [220, 246.94, 277.18, 329.63, 369.99].map(follow).sort((a, b) => sum(b) - sum(a));
  const n = levels.length, mean = sum(levels) / n, centre = (n - 1) / 2;
  const fade = sum(levels.map((y, i) => (i - centre) * (y - mean))) / sum(levels.map((_, i) => (i - centre) ** 2));
  return Math.sqrt(sum(levels.map((y, i) => (y - mean - fade * (i - centre)) ** 2)) / n);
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

// Recorded tubes start 3 to 6 times brighter than they are half a second later,
// and a recorded porch set strays 2.5 dB from a straight fade.
it('strikes bright, settles to a pure note and shimmers as it fades', () => {
  const openings = Array.from({ length: 11 }, (_, seed) => {
    const signal = render(5, [0, .45, .5], seed + 1);
    return signal.subarray(Math.round(firstSound(signal) * rate));
  });
  expect(middle(openings.map(ring =>
    slope(ring.subarray(0, .05 * rate)) / slope(ring.subarray(.4 * rate, .6 * rate))))).toBeGreaterThan(2);
  const stray = middle(openings.map(ring => shimmer(ring.subarray(.05 * rate, 2.05 * rate))));
  expect(stray).toBeGreaterThan(1.6);
  expect(stray).toBeLessThan(4);
});

it('keeps real silence between the notes, with nothing hissing underneath', () => {
  const signal = render(90, [0, .35, 0]);
  const levels = Array.from({ length: 180 }, (_, i) => power(signal.subarray(i * rate / 2, (i + 1) * rate / 2))).slice(5);
  expect(Math.min(...levels)).toBeLessThan(1e-5 * Math.max(...levels));
});

it('dances in a stronger breeze, in flurries rather than an even beat', () => {
  const calm = strikes(render(120, [.2, .35, .55]));
  const lively = [1, 2, 3, 4].map(seed => strikes(render(90, [.75, .62, .42], seed)));
  expect(middle(lively.map(times => times.length)) / 90).toBeGreaterThan(2.5 * calm.length / 120);
  expect(calm.length).toBeGreaterThan(8);
  // One long gust can fill a minute, so judge the unevenness over several breezes.
  expect(middle(lively.map(times => {
    const gaps = times.slice(1).map((t, i) => t - times[i]).sort((a, b) => a - b);
    return gaps[Math.floor(.9 * gaps.length)] / gaps[Math.floor(.2 * gaps.length)];
  }))).toBeGreaterThan(5);
});

// In 0.29 the hardest of these stood 9 dB above the average, louder than any gust.
it('breaks a silence with a light note', () => {
  for (const seed of [3, 5]) {
    const signal = render(160, [.42, .45, .5], seed), at = strikes(signal);
    const loud = at.map(t => power(signal.subarray(Math.round(t * rate), Math.round((t + .05) * rate))));
    const first = loud.filter((_, i) => i && at[i] - at[i - 1] > 3);
    expect(first.length).toBeGreaterThan(5);
    expect(10 * Math.log10(Math.max(...first) / power(signal))).toBeLessThan(7);
  }
});

// In 0.29 the calmest preset hit 1 dB harder than the default. Over the quiet
// wind of Evening Porch, a strong note lifted the whole scene by 14 dB.
it('keeps its notes close to a quiet night, and lands them softest on a still evening', () => {
  const loudest = (sliders: Sliders) => [1, 2, 3, 4, 5].reduce((sum, seed) => {
    const signal = render(50, sliders, seed * 7919), size = rate / 50;
    const level = Array.from({ length: signal.length / size }, (_, i) => power(signal.subarray(i * size, (i + 1) * size)));
    return sum + 2 * Math.log10(level.reduce((max, x) => Math.max(max, x), 0));
  }, 0);
  const breeze = loudest([.42, .45, .5]);
  expect(breeze).toBeLessThan(-17);
  expect(loudest([.2, .35, .55])).toBeLessThan(breeze - 1);
});

it('brightens with Brightness and lingers with Ring', () => {
  expect(slope(render(30, [.5, 1, .5]))).toBeGreaterThan(2 * slope(render(30, [.5, 0, .5])));
  const tail = (ring: number) => {
    const signal = render(6, [0, .45, ring]), start = Math.round(firstSound(signal) * rate);
    return power(signal.subarray(start + 2 * rate, start + 3 * rate)) / power(signal.subarray(start, start + rate));
  };
  expect(tail(1)).toBeGreaterThan(3 * tail(0));
});

it.each([
  { name: 'Still Evening', sliders: [.20, .35, .55] as Sliders, maxPeak: .4, maxBrightness: 2.3 },
  { name: 'On a Breeze', sliders: [.42, .45, .50] as Sliders, maxPeak: .45, maxBrightness: 2.8 },
])('softens the first knock in $name while keeping a distinct attack', ({ sliders, maxPeak, maxBrightness }) => {
  const edges = [];
  for (let seed = 1; seed <= 11; seed++) {
    const signal = render(4, sliders, seed);
    const ring = signal.subarray(Math.round(firstSound(signal) * rate));
    const attack = ring.subarray(0, .05 * rate);
    const peak = attack.reduce((max, x) => Math.max(max, Math.abs(x)), 0);
    expect(peak).toBeLessThan(maxPeak);
    edges.push(slope(attack) / slope(ring.subarray(.4 * rate, .6 * rate)));
  }
  expect(middle(edges)).toBeGreaterThan(1.6);
  expect(middle(edges)).toBeLessThan(maxBrightness);
});
