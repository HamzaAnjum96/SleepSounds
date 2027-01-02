import { expect, it } from 'vitest';
import { ThunderVoice } from '../src/audio/thunder';

function createVoice(rate: number, seed = 32) {
  let state = seed;
  return new ThunderVoice(rate, () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  });
}

const rate = 32000;
function render(seconds: number, sliders: [number, number, number], seed?: number) {
  const left = new Float32Array(rate * seconds), right = left.slice();
  createVoice(rate, seed).render(left, right, ...sliders);
  return left.map((x, i) => (x + right[i]) / 2);
}

/** RMS level in dB over consecutive windows. Silence reads as -200. */
function levels(signal: Float32Array, seconds: number) {
  const size = Math.round(rate * seconds), out: number[] = [];
  for (let i = 0; i + size <= signal.length; i += size) {
    let power = 0;
    for (let j = i; j < i + size; j++) power += signal[j] ** 2;
    out.push(10 * Math.log10(power / size + 1e-20));
  }
  return out;
}

/** Energy, plus brightness as the power of the slope over the power itself. */
function describeStorm(signal: Float32Array) {
  let energy = 0, slope = 0;
  for (let i = 1; i < signal.length; i++) {
    energy += signal[i] ** 2;
    slope += (signal[i] - signal[i - 1]) ** 2;
  }
  return { energy, brightness: slope / energy };
}

it.each([32000, 44100, 48000, 96000])('rolls the same way across buffer sizes and sharp edits at %i Hz', hz => {
  const full = createVoice(hz), split = createVoice(hz);
  const left = new Float32Array(Math.floor(3.5 * hz) + 37), right = left.slice();
  const l = left.slice(), r = right.slice();
  let energy = 0, mono = 0, peak = 0;
  for (let corner = 0; corner < 8; corner++) {
    const sliders = [corner & 1, (corner >> 1) & 1, corner >> 2] as const;
    full.render(left, right, ...sliders);
    for (let i = 0; i < left.length; i += 173) {
      split.render(l.subarray(i, i + 173), r.subarray(i, i + 173), ...sliders);
    }
    expect(left.every((x, i) => x === l[i] && right[i] === r[i])).toBe(true);
    for (let i = 0; i < left.length; i++) {
      energy += (left[i] ** 2 + right[i] ** 2) / 2;
      mono += ((left[i] + right[i]) / 2) ** 2;
      peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
    }
  }
  expect(peak).toBeGreaterThan(.05);
  expect(peak).toBeLessThan(.7);
  expect(mono / energy).toBeGreaterThan(.8);
  expect(mono / energy).toBeLessThan(.98);
});

it.each([1, 2, 3, 4, 5, 6])('opens in silence, then a distant roll that never lands as a crack (seed %i)', seed => {
  const signal = render(20, [1, .6, 0], seed);
  expect(signal.subarray(0, 5 * rate).every(x => x === 0)).toBe(true);
  const roll = levels(signal, .02);
  const loudest = Math.max(...roll);
  expect(loudest).toBeGreaterThan(-45);
  // Nothing within 12 dB of the loudest moment may leap out of the 60 ms before it.
  for (let i = 3; i < roll.length; i++) {
    if (roll[i] < loudest - 12) continue;
    expect(roll[i] - (roll[i - 1] + roll[i - 2] + roll[i - 3]) / 3).toBeLessThan(22);
  }
});

it('leaves true silence between strikes, and less of it as the storm builds', () => {
  const quiet = (storm: number) => levels(render(240, [storm, .6, .72]), 1).filter(db => db < -120).length / 240;
  const calm = quiet(.12), heavy = quiet(.9);
  expect(calm).toBeGreaterThan(.3);
  expect(heavy).toBeLessThan(.6 * calm);
});

it('deepens with Rumble, and darkens with Distance', () => {
  const storm = (rumble: number, distance: number) => describeStorm(render(120, [.7, rumble, distance]));
  expect(storm(1, .5).brightness).toBeLessThan(.8 * storm(0, .5).brightness);
  expect(storm(.6, 1).brightness).toBeLessThan(.6 * storm(.6, 0).brightness);
});

it.each([
  ['the default', [.18, .6, .72]],
  ['a heavy storm close by', [1, 1, 0]],
] as [string, [number, number, number]][])('never lets one surge tower over the storm: %s', (_, sliders) => {
  for (let seed = 1; seed <= 3; seed++) {
    expect(Math.max(...levels(render(120, sliders, seed), .5))).toBeLessThan(-18);
  }
});
