import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { regenerateSound } from '../src/audio/generators';
import { RainVoice, rainDefaults } from '../src/audio/rain';
import { random, seedRandom } from '../src/audio/dsp';
import { SOUND_EDITOR_MODELS } from '../src/components/soundEditorDefs';
import { editorDefaults } from '../src/data';

const tuning = editorDefaults('rain');

type Processor = { process(inputs: [], outputs: Float32Array[][], params: Record<string, number[]>): void };
let Rain: { new (): Processor; parameterDescriptors: { name: string; defaultValue: number }[] };

beforeAll(async () => {
  vi.stubGlobal('sampleRate', 48000);
  vi.stubGlobal('AudioWorkletProcessor', class {});
  vi.stubGlobal('registerProcessor', (name: string, constructor: typeof Rain) => {
    expect(name).toBe('rain-gen');
    Rain = constructor;
  });
  await import('../src/audio/rain.worklet');
});

afterAll(() => vi.unstubAllGlobals());

// The worklet captures its random source once. Supply a deterministic
// stream during construction, leaving the rest of the host untouched.
function liveRain(values: Record<string, number>) {
  seedRandom(85412);
  const realMath = Math;
  let processor: Processor;
  try {
    vi.stubGlobal('Math', Object.assign(Object.create(Math), { random }));
    processor = new Rain();
  } finally {
    vi.stubGlobal('Math', realMath);
  }
  const params = Object.fromEntries(Object.entries({ ...values, running: 1 }).map(([k, v]) => [k, [v]]));
  const out = [new Float32Array(128), new Float32Array(128)];
  const pcm = new Float32Array(48000 * 6 * 2);
  for (let i = 0; i < pcm.length; i += 256) {
    processor.process([], [out], params);
    for (let j = 0; j < 128; j++) {
      pcm[i + j * 2] = out[0][j];
      pcm[i + j * 2 + 1] = out[1][j];
    }
  }
  return pcm.subarray(48000 * 2); // omit initial fade
}

async function fallbackRain(values: Record<string, number>) {
  const url = regenerateSound('rain', values)!;
  try {
    const wav = await (await fetch(url)).arrayBuffer();
    expect(new DataView(wav).getUint16(22, true)).toBe(2);
    return Float32Array.from(new Int16Array(wav, 44), n => n / 32768);
  } finally {
    URL.revokeObjectURL(url);
  }
}

function measure(pcm: Float32Array) {
  let power = 0, cross = 0, peak = 0;
  for (let i = 0; i < pcm.length; i += 2) {
    const l = pcm[i], r = pcm[i + 1];
    power += l * l + r * r;
    cross += l * r;
    peak = Math.max(peak, Math.abs(l), Math.abs(r));
  }
  const db = 10 * Math.log10(power / pcm.length);
  expect(db).toBeGreaterThan(-50);
  expect(peak).toBeLessThan(0.85);
  return { db, correlation: 2 * cross / power };
}

it('rain fallback keeps the live level and stereo spread', async () => {
  const live = measure(liveRain(tuning));
  const wav = measure(await fallbackRain(tuning));
  expect(Math.abs(live.db - wav.db)).toBeLessThan(2);
  expect(Math.abs(live.correlation - wav.correlation)).toBeLessThan(0.15);
  expect(wav.correlation).toBeGreaterThan(0.2);
  expect(wav.correlation).toBeLessThan(0.8);
}, 15000);

it('overlapping drops stay finite and audible at maximum width', async () => {
  const full = Object.fromEntries(Object.keys(tuning).map(k => [k, 1]));
  measure(liveRain(full));
  measure(await fallbackRain(full));
}, 15000);

it('keeps saved rain parameters in sync with both renderers', () => {
  const defaults = Object.fromEntries(Rain.parameterDescriptors.map(({ name, defaultValue }) => [name, defaultValue]));
  expect(defaults).toEqual({ ...tuning, running: 0 });
  expect(rainDefaults).toEqual(tuning);
});

// Listen for distinct fast changes above the continuous background.
// A first difference emphasizes the splash. Compare 2 ms windows with
// their own median, so merely increasing the gain cannot pass the test.
function splashesPerSecond(pcm: Float32Array) {
  const frames = 96;
  const powers: number[] = [];
  let previous = 0;
  for (let i = 0; i < pcm.length; i += 2 * frames) {
    let energy = 0;
    for (let j = i; j < i + 2 * frames; j += 2) {
      const sample = (pcm[j] + pcm[j + 1]) / 2;
      energy += (sample - previous) ** 2;
      previous = sample;
    }
    powers.push(energy);
  }
  const median = [...powers].sort((a, b) => a - b)[Math.floor(powers.length / 2)];
  let count = 0;
  for (let i = 1; i < powers.length - 1; i++) {
    if (powers[i] < median * Math.sqrt(10) || powers[i] < powers[i - 1] || powers[i] < powers[i + 1]) continue;
    count++;
    i += 5; // combine adjacent peaks within 12 ms
  }
  return count * 500 / powers.length;
}

it.each(['Steady', 'On a Roof', 'At a Window', 'Downpour'])('%s has irregular patter without constant crackle', name => {
  const variant = SOUND_EDITOR_MODELS.rain.variants!.find(v => v.name === name)!;
  const rate = splashesPerSecond(liveRain({ ...tuning, ...variant.values }));
  expect(rate).toBeGreaterThan(1);
  expect(rate).toBeLessThan(20);
});

it.each([32000, 44100, 48000, 96000])('holds its level at %i Hz', rate => {
  seedRandom(47);
  const voice = new RainVoice(rate, random);
  const l = new Float32Array(128), r = new Float32Array(128);
  const pcm = new Float32Array(2 * rate * 3);
  for (let i = 0; i < pcm.length; i += 256) {
    voice.render(l, r, tuning);
    for (let j = 0; j < 128; j++) {
      pcm[i + j * 2] = l[j];
      pcm[i + j * 2 + 1] = r[j];
    }
  }
  const { db, correlation } = measure(pcm);
  expect(Math.abs(db + 38.5)).toBeLessThan(1.5);
  expect(correlation).toBeGreaterThan(.2);
  expect(correlation).toBeLessThan(.65);
});
