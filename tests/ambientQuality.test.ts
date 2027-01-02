import { expect, it } from 'vitest';
import { ambient, type AmbientId } from '../src/audio/ambient';
import { fireParams, FireVoice, renderFire } from '../src/audio/fire';
import { editorDefaults } from '../src/data';

function seeded() {
  let state = 32;
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

const rates = [32000, 44100, 48000, 96000];
const ids = Object.keys(ambient) as AmbientId[];
// These open in a lull or leave real silence between events, so two seconds
// say little about them. Their own tests listen for longer.
const slow: AmbientId[] = ['thunder', 'clock', 'forest', 'chimes'];
// A fan is one small thing, so it stays dead centre. Everything else has width.
const centred: AmbientId[] = ['fan'];

it.each(ids)('%s starts from the editor defaults', id => {
  const params = editorDefaults(id);
  expect(ambient[id].keys.map(key => params[key])).toEqual(ambient[id].defaults);
});

it.each(ids.filter(id => !slow.includes(id)))('%s keeps energy in mono and responds safely to rapid edits', id => {
  const { Voice, keys, defaults } = ambient[id];
  for (const rate of rates) {
    const voice = new Voice(rate, seeded());
    const left = new Float32Array(128), right = new Float32Array(128);
    let energy = 0, mono = 0, peak = 0, minBlock = Infinity;
    const blocks = Math.ceil(2 * rate / left.length);
    for (let block = 0; block < blocks + 160; block++) {
      // Cycle through every slider corner after two seconds at defaults.
      const [a, b, c, d = 0] = block < blocks ? defaults : keys.map((_, i) => (block >> i) & 1);
      voice.render(left, right, a, b, c, d);
      let total = 0;
      for (let i = 0; i < left.length; i++) {
        const l = left[i], r = right[i];
        peak = Math.max(peak, Math.abs(l), Math.abs(r));
        if (block < blocks) {
          total += (l * l + r * r) / 2;
          mono += ((l + r) / 2) ** 2;
        }
      }
      if (block < blocks) minBlock = Math.min(minBlock, total);
      energy += total;
    }
    const rms = 10 * Math.log10(energy / (blocks * left.length));
    expect(minBlock).toBeGreaterThan(0);
    expect(peak).toBeLessThan(1);
    expect(rms).toBeGreaterThan(-31);
    expect(rms).toBeLessThan(-15);
    expect(mono / energy).toBeGreaterThan(.80);
    if (!centred.includes(id)) expect(mono / energy).toBeLessThan(.995);
  }
});

it('Fire keeps the same defaults, timing and calibrated output on both paths', () => {
  const params = editorDefaults('fire');
  expect(Object.fromEntries(Object.entries(fireParams).map(([key, [value]]) => [key, value]))).toEqual(params);
  const rate = 32000;
  const left = new Float32Array(rate * 3), right = left.slice();
  renderFire(rate, seeded(), left, right, {});
  const voice = new FireVoice(rate, seeded());
  const l = new Float32Array(left.length), r = new Float32Array(right.length);
  for (let i = 0; i < l.length; i += 128) {
    voice.render(l.subarray(i, i + 128), r.subarray(i, i + 128), params);
  }
  expect(l.every((v, i) => v === left[i] && r[i] === right[i])).toBe(true);
  const db = 10 * Math.log10(l.reduce((sum, v) => sum + v * v, 0) / l.length);
  expect(db).toBeGreaterThan(-36);
  expect(db).toBeLessThan(-26);
});
