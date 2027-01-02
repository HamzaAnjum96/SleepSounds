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

// Whole rolls from a recorded storm stay within 8 dB of their loudest moment
// for about 5 seconds. Ours once let go after 3.
it('lets a roll linger before it fades', () => {
  const lingers: number[] = [];
  for (let seed = 1; seed <= 5; seed++) {
    const storm = levels(render(100, [.18, .6, .72], seed), .25);
    for (let roll = 0; roll < 2; roll++) {
      const loudest = Math.max(...storm), at = storm.indexOf(loudest), from = Math.max(0, at - 48);
      lingers.push(storm.slice(from, at + 48).filter(db => db > loudest - 8).length / 4);
      storm.fill(-200, from, at + 48);
    }
  }
  expect(lingers.sort((a, b) => a - b)[4]).toBeGreaterThan(4);
});

// A long rest used to run its full course, up to a minute, whatever you did.
it.each([1, 4, 5])('wakes within seconds when Activity is turned up during a long rest (seed %i)', seed => {
  const voice = createVoice(rate, seed), left = new Float32Array(rate * 90), right = left.slice();
  const turned = 19 * rate;
  voice.render(left.subarray(0, turned), right.subarray(0, turned), 0, .6, .72);
  voice.render(left.subarray(turned), right.subarray(turned), 1, .6, .72);
  let quiet = 0, longest = 0;
  for (const db of levels(left.subarray(turned), .5)) {
    quiet = db < -70 ? quiet + .5 : 0;
    longest = Math.max(longest, quiet);
  }
  expect(longest).toBeLessThan(20);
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
    expect(Math.max(...levels(render(120, sliders, seed), .5))).toBeLessThan(-20);
  }
});

// In 0.29 a surge could climb 20 dB in 60 ms, straight out of a lull.
it.each([1, 2, 3])('climbs into every surge and never jumps (seed %i)', seed => {
  const storm = levels(render(240, [.18, .6, .72], seed), .02), loudest = Math.max(...storm);
  // Average over 40 ms, so that one slow wave isn't mistaken for a surge.
  const smooth = storm.slice(1).map((db, i) => 10 * Math.log10((10 ** (db / 10) + 10 ** (storm[i] / 10)) / 2));
  const leaps = smooth.map((db, i) => i >= 3 && db > loudest - 15 ? db - smooth[i - 3] : 0);
  expect(Math.max(...leaps)).toBeLessThan(9);
});

// Moving Distance during a roll used to click, because the hills changed in one step.
it('glides when Distance moves in the middle of a roll', () => {
  const sharpest = (distance: (turn: number) => number) => {
    const voice = createVoice(rate), left = new Float32Array(rate * 40), right = left.slice(), step = rate / 10;
    for (let i = 0, turn = 0; i < left.length; i += step, turn++) {
      voice.render(left.subarray(i, i + step), right.subarray(i, i + step), .7, .6, distance(turn));
    }
    return left.reduce((most, x, i) => i < 2 ? 0 : Math.max(most, Math.abs(x - 2 * left[i - 1] + left[i - 2])), 0);
  };
  expect(sharpest(turn => turn & 1)).toBeLessThan(1.5 * Math.max(sharpest(() => 0), sharpest(() => 1)));
});
