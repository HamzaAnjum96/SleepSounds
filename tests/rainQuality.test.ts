import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { regenerateSound } from '../src/audio/generators';
import { editorDefaults } from '../src/data';

const tuning = editorDefaults('rain');

// Run the actual worklet with repeatable weather and the browser's usual
// 128-frame quantum. No browser decoding, mixer EQ or master processing.
function liveRain(values: Record<string, number>) {
  const code = readFileSync('public/worklets/rain.worklet.js', 'utf8');
  const register = new Function('sampleRate', 'AudioWorkletProcessor', 'registerProcessor', 'Math', code);
  type Processor = { process(inputs: [], outputs: Float32Array[][], params: Record<string, number[]>): void };
  let processor!: Processor;
  register(48000, class {}, (name: string, Rain: new () => Processor) => {
    expect(name).toBe('rain-gen');
    processor = new Rain();
  }, Object.assign(Object.create(Math), { random: () => 0.125 }));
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
