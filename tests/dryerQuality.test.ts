import { expect, it } from 'vitest';
import { DryerVoice } from '../src/audio/dryer';

function createVoice(rate: number) {
  let state = 32;
  return new DryerVoice(rate, () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  });
}

it.each([32000, 44100, 48000, 96000])('keeps timing through edits and uneven buffers at %i Hz', rate => {
  const a = createVoice(rate), b = createVoice(rate);
  const left = new Float32Array(Math.floor(rate / 4) + 37), right = left.slice();
  const l = left.slice(), r = left.slice();
  for (let i = 0; i < 8; i++) {
    const speed = i & 1, tumble = (i >> 1) & 1, air = i >> 2;
    a.render(left, right, speed, tumble, air);
    for (let j = 0; j < l.length; j += 173) {
      b.render(l.subarray(j, j + 173), r.subarray(j, j + 173), speed, tumble, air);
    }
    let energy = 0, peak = 0;
    for (let j = 0; j < l.length; j++) {
      energy += l[j] ** 2 + r[j] ** 2;
      peak = Math.max(peak, Math.abs(l[j]), Math.abs(r[j]));
    }
    expect(left.every((v, j) => v === l[j] && right[j] === r[j])).toBe(true);
    expect(Math.sqrt(energy / (2 * left.length))).toBeGreaterThan(.02);
    expect(peak).toBeLessThan(.6);
  }
});

// Measure the level every 100 ms to follow each turn of the drum.
function measure(speed: number, tumble: number, air: number) {
  const rate = 32000;
  const voice = createVoice(rate);
  const left = new Float32Array(rate / 10), right = left.slice();
  const levels: number[] = [];
  let total = 0, changes = 0;
  for (let block = 0; block < 120; block++) {
    voice.render(left, right, speed, tumble, air);
    let power = 0;
    for (let i = 0; i < left.length; i++) {
      power += left[i] ** 2 + right[i] ** 2;
      if (i) changes += (left[i] - left[i - 1]) ** 2 + (right[i] - right[i - 1]) ** 2;
    }
    total += power;
    levels.push(10 * Math.log10(power / (2 * left.length)));
  }

  // Find the strongest modulation between 4 and 17 turns per 12 seconds.
  let frequency = 0, strongest = 0;
  for (let k = 4; k < 18; k++) {
    let x = 0, y = 0;
    for (let i = 0; i < levels.length; i++) {
      const angle = 2 * Math.PI * k * i / levels.length;
      x += levels[i] * Math.cos(angle);
      y += levels[i] * Math.sin(angle);
    }
    const strength = x * x + y * y;
    if (strength > strongest) {
      frequency = 10 * k / levels.length;
      strongest = strength;
    }
  }
  levels.sort((a, b) => a - b);
  return { frequency, spread: levels[108] - levels[12], brightness: changes / total };
}

it('keeps the recorded pulse near 0.87 Hz and varies it with drum speed', () => {
  expect(measure(.5, .45, .4).frequency).toBeCloseTo(.87, 1);
  expect(measure(0, .45, .4).frequency).toBeLessThan(.65);
  expect(measure(1, .45, .4).frequency).toBeGreaterThan(1);
});

it('brings the folds forward with tumble and brightens the vent with air', () => {
  expect(measure(.5, 1, .4).spread).toBeGreaterThan(2 * measure(.5, 0, .4).spread);
  expect(measure(.5, .45, 1).brightness).toBeGreaterThan(3 * measure(.5, .45, 0).brightness);
});

it('keeps a quiet 200 Hz cabinet tone and distinct short rattles in Cotton Sheets', () => {
  const rate = 44100;
  const left = new Float32Array(16 * rate);
  createVoice(rate).render(left, left.slice(), .5, .45, .4);
  let total = 0, real = 0, imaginary = 0, edge = 0;
  const levels: number[] = [];
  for (let i = 0; i < left.length; i++) {
    const phase = 2 * Math.PI * 200 * i / rate;
    total += left[i] ** 2;
    real += left[i] * Math.cos(phase);
    imaginary += left[i] * Math.sin(phase);
    // Second differences emphasize the short, bright rubs over the low motor.
    if (i >= 2) edge += (left[i] - 2 * left[i - 1] + left[i - 2]) ** 2;
    if ((i + 1) % 441 === 0) {
      levels.push(10 * Math.log10(edge));
      edge = 0;
    }
  }
  const share = 2 * (real ** 2 + imaginary ** 2) / (left.length * total);
  expect(share).toBeGreaterThan(.01);
  expect(share).toBeLessThan(.03);
  const sorted = [...levels].sort((a, b) => a - b);
  const median = sorted[sorted.length / 2];
  const contrast = sorted[sorted.length * .99] - median;
  expect(contrast).toBeGreaterThan(7);
  expect(contrast).toBeLessThan(16);
  let last = -8, count = 0;
  for (let i = 0; i < levels.length; i++) {
    if (levels[i] < median + 4) continue;
    if (i - last > 7) count++;
    last = i;
  }
  expect(count).toBeGreaterThan(25);
  expect(count).toBeLessThan(65);
});
