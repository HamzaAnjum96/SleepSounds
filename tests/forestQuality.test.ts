import { expect, it } from 'vitest';
import { ForestVoice } from '../src/audio/forest';
import { Filter } from '../src/audio/voiceFilters';

function createVoice(rate: number, seed = 32) {
  let state = seed;
  return new ForestVoice(rate, () => {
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

function levels(signal: Float32Array, seconds: number) {
  const size = Math.round(rate * seconds), out: number[] = [];
  for (let i = 0; i + size <= signal.length; i += size) {
    let power = 0;
    for (let j = i; j < i + size; j++) power += signal[j] ** 2;
    out.push(10 * Math.log10(power / size));
  }
  return out;
}

const mean = (values: number[]) => values.reduce((sum, x) => sum + x, 0) / values.length;

/** Energy, plus brightness as the power of the slope over the power itself. */
function describeWind(signal: Float32Array) {
  let energy = 0, slope = 0;
  for (let i = 1; i < signal.length; i++) {
    energy += signal[i] ** 2;
    slope += (signal[i] - signal[i - 1]) ** 2;
  }
  return { energy, brightness: slope / energy };
}

it.each([32000, 44100, 48000, 96000])('keeps the same wind across buffer sizes and sharp edits at %i Hz', hz => {
  const full = createVoice(hz), split = createVoice(hz);
  const left = new Float32Array(Math.floor(1.6 * hz) + 37), right = left.slice();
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
  expect(peak).toBeLessThan(.8);
  // Five trees share one wind, so the picture is wide but survives one speaker.
  expect(mono / energy).toBeGreaterThan(.8);
  expect(mono / energy).toBeLessThan(.95);
});

it('opens in a lull, then swells and falls without cutting out', () => {
  const wind = levels(render(90, [.52, .12, .34]), .25);
  expect(mean(wind.slice(0, 4))).toBeLessThan(mean(wind.slice(40)) - 6);
  // Real wind rises and falls over seconds. It never drops away between breaths.
  const settled = wind.slice(40), average = mean(settled);
  const ordered = [...settled].sort((a, b) => a - b);
  const spread = ordered[Math.floor(.9 * ordered.length)] - ordered[Math.floor(.1 * ordered.length)];
  expect(spread).toBeGreaterThan(2);
  expect(spread).toBeLessThan(5.6);
  expect(average).toBeGreaterThan(-31);
  expect(average).toBeLessThan(-22);
  for (const db of settled) expect(db).toBeGreaterThan(average - 12);
  for (let i = 1; i < settled.length; i++) expect(Math.abs(settled[i] - settled[i - 1])).toBeLessThan(5);
});

it('brightens with Leaves, and grows with Breeze', () => {
  const wind = (leaves: number, breeze: number) => describeWind(render(40, [leaves, 0, breeze]));
  expect(wind(1, .34).brightness).toBeGreaterThan(2 * wind(0, .34).brightness);
  expect(wind(.5, 1).energy).toBeGreaterThan(4 * wind(.5, 0).energy);
});

it('adds separate creaks and knocks with Twigs', () => {
  // Listen at the pitches where wood rings, and count moments at least half a
  // second apart that stand out from the second of wind before them.
  const knocks = (twigs: number) => {
    const signal = render(120, [.4, twigs, .34]);
    return [270, 610].reduce((total, hz) => {
      const band = new Filter(rate, 'band', hz, 2);
      const short = levels(signal.map(x => band.sample(x)), .02);
      let last = 0;
      return total + short.filter((db, i) => {
        if (i < 50 || i < last + 25 || db < mean(short.slice(i - 50, i)) + 6) return false;
        last = i;
        return true;
      }).length;
    }, 0);
  };
  expect(knocks(1)).toBeGreaterThan(knocks(0) + 10);
});

// In 0.29 a knock could land 9 dB above the wind. Now the leaves half cover it.
it.each([32, 1, 2])('keeps every creak and knock inside the wind (seed %i)', seed => {
  const low = new Filter(rate, 'low', 1500, .7), high = new Filter(rate, 'high', 250, .7);
  const short = levels(render(100, [.5, 1, .5], seed).map(x => high.sample(low.sample(x))), .02);
  const above = short.slice(200).map((db, i) => db - mean(short.slice(i + 150, i + 200)));
  expect(Math.max(...above)).toBeLessThan(7.2);
});
