import { expect, it } from 'vitest';
import { TypingVoice } from '../src/audio/typing';
import { SOUND_EDITOR_MODELS } from '../src/components/soundEditorDefs';

const rate = 48000;
const defaults = [.46, .42, .5] as const;

function render(settings: readonly number[], seconds = 8, block = 128, hz = rate) {
  let state = 32;
  const voice = new TypingVoice(hz, () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  });
  const left = new Float32Array(seconds * hz), right = left.slice();
  for (let i = 0; i < left.length; i += block) {
    voice.render(left.subarray(i, i + block), right.subarray(i, i + block), settings[0], settings[1], settings[2]);
  }
  return { left, right };
}

it('preserves presses, releases and rests across arbitrary buffer boundaries', () => {
  const whole = render(defaults, 1, rate);
  for (const size of [37, 128]) {
    const { left, right } = render(defaults, 1, size);
    expect(left.every((v, i) => v === whole.left[i] && right[i] === whole.right[i])).toBe(true);
  }
});

// Identify bright contacts, including key returns, in 5 ms windows.
// Require 20 ms below threshold to count a fresh contact.
function measure(settings: readonly number[]) {
  const { left, right } = render(settings);
  const step = 1 - Math.exp(-2 * Math.PI * 1000 / rate);
  let l = 0, r = 0, power = 0, high = 0, low = 0;
  const windows: number[] = [];
  const size = rate / 200;
  for (let i = 0; i < left.length; i += size) {
    let energy = 0;
    for (let j = i; j < i + size; j++) {
      l += step * (left[j] - l);
      r += step * (right[j] - r);
      energy += (left[j] - l) ** 2 + (right[j] - r) ** 2;
      low += l * l + r * r;
      power += left[j] ** 2 + right[j] ** 2;
    }
    high += energy;
    windows.push(energy / (2 * size));
  }
  const mean = power / (2 * left.length);
  let last = -100;
  const hits: number[] = [];
  windows.forEach((energy, i) => {
    if (energy > .4 * mean) {
      if (i - last > 4) hits.push(i * 5);
      last = i;
    }
  });
  return { hits, high, low, fraction: high / power, level: 10 * Math.log10(mean) };
}

it('clusters taps around the recorded pace with occasional longer pauses', () => {
  const { hits, fraction, level } = measure(defaults);
  const gaps = hits.slice(1).map((t, i) => t - hits[i]);
  // Eight seconds of the laptop recording have 61 contacts and 67% high-pass power.
  expect(hits.length).toBeGreaterThan(50);
  expect(hits.length).toBeLessThan(90);
  expect(Math.min(...gaps)).toBeLessThan(50);
  expect(Math.max(...gaps)).toBeGreaterThan(300);
  expect(fraction).toBeGreaterThan(.55);
  expect(fraction).toBeLessThan(.72);
  expect(level).toBeGreaterThan(-31);
  expect(level).toBeLessThan(-26);
});

it('adjusts pace, key taps and low desk resonance independently', () => {
  const vary = (index: number, value: number) => measure(defaults.map((v, i) => i === index ? value : v));
  expect(vary(0, 1).hits.length).toBeGreaterThan(1.5 * vary(0, 0).hits.length);
  const soft = vary(1, 0), bright = vary(1, 1);
  expect(bright.high).toBeGreaterThan(4 * soft.high);
  const light = vary(2, 0), heavy = vary(2, 1);
  expect(heavy.low).toBeGreaterThan(1.8 * light.low);
  expect(Math.abs(heavy.high / light.high - 1)).toBeLessThan(.15);
});

it.each([32000, 44100, 48000, 96000])('keeps stereo width and headroom at every slider corner at %i Hz', hz => {
  for (let mask = 0; mask < 8; mask++) {
    const { left, right } = render([mask & 1, mask >> 1 & 1, mask >> 2 & 1], 2, 128, hz);
    let peak = 0, l = 0, r = 0, cross = 0;
    for (let i = 0; i < left.length; i++) {
      peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
      l += left[i] ** 2;
      r += right[i] ** 2;
      cross += left[i] * right[i];
    }
    const mono = .5 + cross / (l + r);
    expect(peak).toBeGreaterThan(.1);
    expect(peak).toBeLessThan(.41);
    expect(mono).toBeGreaterThan(.81);
    expect(mono).toBeLessThan(.98);
    expect(cross / Math.sqrt(l * r)).toBeLessThan(.985);
  }
});

it('rounds the loudest taps in every preset without filling the pauses with noise', () => {
  for (const preset of SOUND_EDITOR_MODELS.typing.variants!) {
    const values = { speed: defaults[0], taps: defaults[1], thud: defaults[2], ...preset.values };
    const { left, right } = render([values.speed, values.taps, values.thud]);
    // Five milliseconds catches the front of a key press. Compare with
    // the middle of the same take so lowering the fader alone cannot pass.
    const size = rate / 200;
    const power: number[] = [];
    for (let i = 0; i < left.length; i += size) {
      let energy = 0;
      for (let j = i; j < i + size; j++) energy += left[j] ** 2 + right[j] ** 2;
      power.push(energy / (2 * size));
    }
    power.sort((a, b) => a - b);
    const crest = 10 * Math.log10(power[power.length - 1] / power[power.length / 2]);
    const quiet = 10 * Math.log10(power[Math.floor(.05 * power.length)]);
    expect(crest, preset.name).toBeLessThan(18);
    expect(crest, preset.name).toBeGreaterThan(10);
    expect(quiet, preset.name).toBeLessThan(-39);
  }
});
