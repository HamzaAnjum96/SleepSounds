import { expect, it } from 'vitest';
import { controls, defaults, NoiseVoice, type Colour } from '../src/audio/noise';
import { editorDefaults } from '../src/data';

function render(id: Colour, rate: number, settings: readonly number[] = defaults[id]) {
  let state = 32;
  const voice = new NoiseVoice(id, rate, () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  });
  const left = new Float32Array(rate);
  const right = new Float32Array(rate);
  // Exercise the filter memory across 128-frame worklet boundaries.
  for (let i = 0; i < rate; i += 128) {
    voice.render(left.subarray(i, i + 128), right.subarray(i, i + 128), settings[0], settings[1], settings[2]);
  }
  let energy = 0, diff = 0, side = 0, peak = 0;
  for (let i = 1; i < rate; i++) {
    const l = left[i], r = right[i];
    energy += (l * l + r * r) * .5;
    diff += (l - left[i - 1]) ** 2;
    side += ((l - r) / 2) ** 2;
    peak = Math.max(peak, Math.abs(l), Math.abs(r));
  }
  return { left, right, db: 10 * Math.log10(energy / rate), slope: diff / energy, side: side / energy, peak };
}

const colours = ['white', 'pink', 'brown'] as const;

it.each(colours)('%s noise keeps level, stereo image and editor defaults across devices', colour => {
  const settings = editorDefaults(colour + '-noise');
  expect(controls[colour].map(key => settings[key])).toEqual(defaults[colour]);
  const levels = [32000, 44100, 48000, 96000].map(rate => {
    const { side, peak, db } = render(colour, rate);
    expect(peak).toBeLessThan(.95);
    expect(db).toBeGreaterThan(-22);
    expect(db).toBeLessThan(-15);
    if (colour === 'brown') expect(side).toBe(0);
    else expect(side).toBeGreaterThan(.03);
    expect(side).toBeLessThan(.32);
    return db;
  });
  expect(Math.max(...levels) - Math.min(...levels)).toBeLessThan(1.25);
});

it.each(colours)('%s noise responds independently to every control without clipping', colour => {
  for (const i of [0, 1, 2]) {
    const vary = (value: number) => render(colour, 48000,
      defaults[colour].map((n, j) => j === i ? value : n));
    const a = vary(0), b = vary(1);
    expect(Math.max(a.peak, b.peak)).toBeLessThan(1);
    let difference = 0;
    for (let j = 0; j < a.left.length; j++) difference += (a.left[j] - b.left[j]) ** 2;
    expect(Math.sqrt(difference / a.left.length)).toBeGreaterThan(.001);
  }
});

it('the three colours progressively soften the upper frequencies', () => {
  const [white, pink, brown] = colours.map(c => render(c, 48000).slope);
  expect(white).toBeGreaterThan(2 * pink);
  expect(pink).toBeGreaterThan(4 * brown);
});

it.each(['white', 'pink'] as const)('%s stereo detail has no fixed 24 or 26 ms echo', colour => {
  const { left, right } = render(colour, 48000);
  for (const lag of [24 * 48, 26 * 48]) {
    let xy = 0, xx = 0, yy = 0;
    for (let i = lag + 1; i < left.length; i++) {
      const x = left[i] - left[i - 1], y = right[i - lag] - right[i - lag - 1];
      xy += x * y;
      xx += x * x;
      yy += y * y;
    }
    expect(Math.abs(xy) / Math.sqrt(xx * yy)).toBeLessThan(.04);
  }
});
