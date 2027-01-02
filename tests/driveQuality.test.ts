import { expect, it } from 'vitest';
import { DriveVoice } from '../src/audio/drive';
import { Filter } from '../src/audio/voiceFilters';

function createVoice(rate: number) {
  let state = 32;
  return new DriveVoice(rate, () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  });
}

it.each([32000, 44100, 48000, 96000])('keeps the cabin stable through edits at %i Hz', rate => {
  const full = createVoice(rate), split = createVoice(rate);
  const left = new Float32Array(Math.floor(rate / 2) + 37), right = left.slice();
  const l = left.slice(), r = right.slice();
  let previous = 0;
  for (let corner = 0; corner < 8; corner++) {
    const engine = corner & 1, road = (corner >> 1) & 1, wind = corner >> 2;
    full.render(left, right, engine, road, wind);
    for (let i = 0; i < l.length; i += 173) {
      split.render(l.subarray(i, i + 173), r.subarray(i, i + 173), engine, road, wind);
    }
    expect(left.every((v, i) => v === l[i] && right[i] === r[i])).toBe(true);
    let energy = 0, mono = 0, peak = 0, step = 0;
    for (let i = 0; i < l.length; i++) {
      energy += (l[i] ** 2 + r[i] ** 2) / 2;
      mono += ((l[i] + r[i]) / 2) ** 2;
      peak = Math.max(peak, Math.abs(l[i]), Math.abs(r[i]));
      step = Math.max(step, Math.abs(l[i] - previous));
      previous = l[i];
    }
    expect(Math.sqrt(energy / l.length)).toBeGreaterThan(.02);
    expect(peak).toBeLessThan(.6);
    expect(step).toBeLessThan(.03);
    expect(mono / energy).toBeGreaterThan(.81);
    expect(mono / energy).toBeLessThan(.98);
  }
});

function measure(engine: number, road: number, wind: number) {
  const rate = 32000;
  const voice = createVoice(rate);
  const left = new Float32Array(rate / 4), right = left.slice();
  // At the upper end of the engine control the hum moves towards 60 Hz.
  const hum = new Filter(rate, 'band', 60, 18);
  const floor = new Filter(rate, 'low', 70, .707);
  const glass = new Filter(rate, 'high', 870, .707);
  const levels: number[] = [];
  let motor = 0, bass = 0, air = 0, total = 0;
  for (let block = 0; block < 32; block++) {
    voice.render(left, right, engine, road, wind);
    let sum = 0;
    for (let i = 0; i < left.length; i++) {
      const mid = (left[i] + right[i]) * .5;
      motor += hum.sample(mid) ** 2;
      bass += floor.sample(mid) ** 2;
      air += glass.sample(mid) ** 2;
      sum += (left[i] ** 2 + right[i] ** 2) * .5;
    }
    levels.push(10 * Math.log10(sum / left.length));
    total += sum;
  }
  levels.sort((a, b) => a - b);
  return { motor, bass, air, spread: levels[28] - levels[3], rms: 10 * Math.log10(total / (rate * 8)) };
}

it('keeps a steady low rumble with gentle variations at cruising speed', () => {
  const { rms, spread, bass, air } = measure(.45, .5, .4);
  expect(rms).toBeGreaterThan(-27);
  expect(rms).toBeLessThan(-24);
  expect(spread).toBeGreaterThan(1.5);
  expect(spread).toBeLessThan(4);
  expect(bass).toBeGreaterThan(60 * air);
});

it('separates the engine hum, uneven road and wind at the windows', () => {
  expect(measure(1, .5, .4).motor).toBeGreaterThan(2 * measure(0, .5, .4).motor);
  const rough = measure(.45, 1, .4), smooth = measure(.45, 0, .4);
  expect(rough.bass).toBeGreaterThan(5 * smooth.bass);
  expect(rough.spread).toBeGreaterThan(1.3 * smooth.spread);
  expect(measure(.45, .5, 1).air).toBeGreaterThan(6 * measure(.45, .5, 0).air);
});

it('lets seams move the cabin without a sharp tick at the window', () => {
  const rate = 44100;
  const left = new Float32Array(16 * rate), right = left.slice();
  createVoice(rate).render(left, right, .45, .5, .4);
  // Second differences expose bright trim contacts above the low engine.
  const levels: number[] = [];
  let energy = 0;
  for (let i = 2; i < left.length; i++) {
    energy += (left[i] - 2 * left[i - 1] + left[i - 2]) ** 2
      + (right[i] - 2 * right[i - 1] + right[i - 2]) ** 2;
    if ((i + 1) % (rate / 100) === 0) {
      levels.push(10 * Math.log10(energy));
      energy = 0;
    }
  }
  levels.sort((a, b) => a - b);
  const crest = levels[levels.length - 1] - levels[levels.length / 2];
  expect(crest).toBeGreaterThan(7);
  expect(crest).toBeLessThan(13.5);
});

it('keeps the road audible when a small mono speaker rolls off the bass', () => {
  const rate = 32000;
  const voice = createVoice(rate);
  const left = new Float32Array(rate / 4), right = left.slice();
  // Approximate steep speaker roll-off with a fourth-order Butterworth high-pass.
  const first = new Filter(rate, 'high', 320, .5412);
  const second = new Filter(rate, 'high', 320, 1.3066);
  let stereo = 0, small = 0;
  for (let block = 0; block < 32; block++) {
    voice.render(left, right, .45, .5, .4);
    for (let i = 0; i < left.length; i++) {
      stereo += (left[i] ** 2 + right[i] ** 2) / 2;
      small += second.sample(first.sample((left[i] + right[i]) / 2)) ** 2;
    }
  }
  const loss = 10 * Math.log10(stereo / small);
  expect(loss).toBeGreaterThan(13);
  expect(loss).toBeLessThan(17);
});
