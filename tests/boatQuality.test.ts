import { expect, it } from 'vitest';
import { ambient } from '../src/audio/ambient';
import { SOUND_EDITOR_MODELS } from '../src/components/soundEditorDefs';
import { BoatVoice } from '../src/audio/boat';
import { Filter } from '../src/audio/voiceFilters';

function createVoice(rate: number) {
  let state = 32;
  return new BoatVoice(rate, () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  });
}

it.each([32000, 44100, 48000, 96000])('preserves each creak across edits and buffer sizes at %i Hz', rate => {
  const full = createVoice(rate), split = createVoice(rate);
  const left = new Float32Array(Math.floor(.3 * rate) + 37), right = left.slice();
  const l = left.slice(), r = right.slice();
  // Start the edits during the first board movement, not in the quiet lead-in.
  const lead = new Float32Array(Math.round(5.8 * rate));
  for (const voice of [full, split]) voice.render(lead, lead.slice(), .58, 1, 0);
  for (let corner = 0; corner < 8; corner++) {
    const water = corner & 1, wood = (corner >> 1) & 1, rope = corner >> 2;
    full.render(left, right, water, wood, rope);
    for (let i = 0; i < left.length; i += 173) {
      split.render(l.subarray(i, i + 173), r.subarray(i, i + 173), water, wood, rope);
    }
    expect(left.every((v, i) => v === l[i] && right[i] === r[i])).toBe(true);
    let energy = 0, mono = 0, peak = 0;
    for (let i = 0; i < left.length; i++) {
      energy += (l[i] ** 2 + r[i] ** 2) / 2;
      mono += ((l[i] + r[i]) / 2) ** 2;
      peak = Math.max(peak, Math.abs(l[i]), Math.abs(r[i]));
    }
    expect(Math.sqrt(energy / left.length)).toBeGreaterThan(.01);
    expect(peak).toBeLessThan(.6);
    expect(mono / energy).toBeGreaterThan(.81);
    expect(mono / energy).toBeLessThan(.98);
  }
});

const rate = 32000;

function mono(water: number, wood: number, rope: number, seconds = 12) {
  const left = new Float32Array(rate * seconds), right = left.slice();
  createVoice(rate).render(left, right, water, wood, rope);
  return left.map((v, i) => (v + right[i]) / 2);
}

// Subtract two renders with identical timing to isolate each slider.
// Count active 10 ms windows and compare high-frequency content.
function measure(signal: Float32Array, base: Float32Array) {
  const size = rate / 100;
  let energy = 0, changes = 0, previous = 0, active = 0, step = 0, peak = 0;
  for (let i = 0; i < signal.length; i += size) {
    let power = 0;
    for (let j = i; j < i + size; j++) {
      const x = signal[j] - base[j];
      power += x * x;
      changes += (x - previous) ** 2;
      step = Math.max(step, Math.abs(x - previous));
      peak = Math.max(peak, Math.abs(x));
      previous = x;
    }
    energy += power;
    if (power > .001) active++;
  }
  return { energy, step, peak, brightness: changes / energy, activity: active * size / signal.length };
}

it('keeps water continuous between darker timber creaks and shorter, brighter rope pulls', () => {
  const base = mono(0, 0, 0);
  const wash = measure(mono(1, 0, 0), base);
  const wood = measure(mono(0, 1, 0), base);
  const rope = measure(mono(0, 0, 1), base);
  expect(wash.activity).toBeGreaterThan(.95);
  expect(wood.activity).toBeGreaterThan(.025);
  expect(wood.activity).toBeLessThan(.2);
  expect(rope.activity).toBeGreaterThan(.01);
  expect(rope.activity).toBeLessThan(wood.activity);
  // Catching a taut line or loading a board should not step its gain.
  expect(wood.step).toBeLessThan(.19 * wood.peak);
  expect(rope.step).toBeLessThan(.19 * rope.peak);
  expect(rope.brightness).toBeGreaterThan(1.2 * wood.brightness);
  expect(wood.energy).toBeLessThan(.35 * wash.energy);
  expect(rope.energy).toBeLessThan(.25 * wash.energy);
});

it.each([
  ['At Anchor', ...ambient.boat.defaults],
  ['a previously saved mix', .48, .4, .34],
] as const)('keeps the water in front in %s', (_, water, wood, rope) => {
  const base = mono(water, 0, 0, 24);
  const signal = mono(water, wood, rope, 24);
  const detail = measure(signal, base);
  const wash = measure(base, new Float32Array(base.length));
  // Long, uninterrupted stretches of water, even with the old default tuning.
  expect(signal.subarray(0, rate * 4).every((v, i) => v === base[i])).toBe(true);
  expect(detail.activity).toBeGreaterThan(0);
  expect(detail.activity).toBeLessThan(.10);
  expect(detail.energy / wash.energy).toBeLessThan(.01);

  const frames = [];
  const size = rate / 4;
  for (let i = size; i < signal.length; i += size) {
    let energy = 0;
    for (let j = i; j < i + size; j++) energy += signal[j] ** 2;
    frames.push(10 * Math.log10(energy / size));
  }
  frames.sort((a, b) => a - b);
  const q = (p: number) => frames[Math.floor(p * frames.length)];
  expect(q(.90) - q(.10)).toBeGreaterThan(1);
  expect(q(.90) - q(.10)).toBeLessThan(4.5);
  expect(q(.99) - q(.50)).toBeLessThan(5);
}, 15000);

it('Sheltered Cove leaves just water, including after switching from loud rigging', () => {
  const cove = SOUND_EDITOR_MODELS.boat.variants!.find(v => v.name === 'Sheltered Cove')!;
  const { water, wood, rope } = cove.values;
  expect(wood).toBe(0);
  expect(rope).toBe(0);
  const voice = createVoice(rate), quiet = createVoice(rate);
  const l = new Float32Array(rate * 5), r = l.slice();
  const a = l.slice(), b = r.slice();
  voice.render(l, r, water, 1, 1);
  quiet.render(a, b, water, 0, 0);
  expect(l.some((x, i) => x !== a[i])).toBe(true);
  voice.render(l, r, water, wood, rope);
  quiet.render(a, b, water, 0, 0);
  // After the short level ramp, the same laps continue at the same samples.
  expect(l.every((x, i) => i < rate || (x === a[i] && r[i] === b[i]))).toBe(true);
});

// Compare 50 ms envelopes after folding down to a single speaker. The
// old water simply raised the hollow bottom and bright spray in sync.
it('lets a wave meet the hull before the water runs back down', () => {
  const samples = mono(...ambient.boat.defaults, 32);
  function envelope(hz: number, q: number) {
    const band = new Filter(rate, 'band', hz, q);
    const frames: number[] = [];
    let energy = 0;
    for (let i = 0; i < samples.length; i++) {
      energy += band.sample(samples[i]) ** 2;
      if ((i + 1) % (rate / 20) === 0) {
        if (i >= rate / 2) frames.push(Math.log(energy));
        energy = 0;
      }
    }
    const mean = frames.reduce((sum, x) => sum + x, 0) / frames.length;
    const scale = Math.sqrt(frames.reduce((sum, x) => sum + (x - mean) ** 2, 0));
    return frames.map(x => (x - mean) / scale);
  }
  const wood = envelope(310, 2.5);
  const spray = envelope(2900, 1.6);
  const match = (lag: number) => wood.slice(0, -10).reduce((sum, v, i) => sum + v * spray[i + lag], 0);
  const trailing = Math.max(...[4, 5, 6, 7].map(match));
  expect(trailing).toBeGreaterThan(.35);
  expect(trailing).toBeGreaterThan(match(0) + .12);
});
