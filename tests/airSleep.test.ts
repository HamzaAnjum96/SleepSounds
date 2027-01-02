import { expect, it } from 'vitest';
import { WindVoice } from '../src/audio/wind';
import { defaults, NoiseVoice } from '../src/audio/noise';
import { Filter } from '../src/audio/voiceFilters';

const rate = 32000;
const kinds = ['wind', 'white', 'pink', 'brown'] as const;
type Kind = typeof kinds[number];

function create(kind: Kind) {
  let state = 83261;
  const random = () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  return kind === 'wind' ? new WindVoice(rate, random) : new NoiseVoice(kind, rate, random);
}

it.each(kinds)('%s keeps the same motion through edits and odd buffer sizes', kind => {
  const full = create(kind), split = create(kind);
  const left = new Float32Array(28317), right = left.slice(), l = left.slice(), r = left.slice();
  for (const v of [0, 1, .2]) {
    full.render(left, right, v, v, v);
    for (let i = 0; i < l.length; i += 107) {
      split.render(l.subarray(i, i + 107), r.subarray(i, i + 107), v, v, v);
    }
    expect(l.every((x, i) => left[i] === x && right[i] === r[i])).toBe(true);
  }
});

function measure(kind: Kind, settings: readonly number[], cutoff: number, seconds = 10) {
  const voice = create(kind);
  const filter = new Filter(rate, kind === 'brown' ? 'low' : 'high', cutoff, Math.SQRT1_2);
  const left = new Float32Array(rate / 5), right = left.slice();
  const levels: number[] = [];
  let energy = 0, band = 0;
  for (let block = 0; block < seconds * 5; block++) {
    voice.render(left, right, settings[0], settings[1], settings[2]);
    let p = 0;
    for (let i = 0; i < left.length; i++) {
      const mono = (left[i] + right[i]) * .5;
      p += mono * mono;
      band += filter.sample(mono) ** 2;
    }
    energy += p;
    levels.push(10 * Math.log10(p / left.length));
  }
  const jump = Math.max(...levels.slice(1).map((x, i) => Math.abs(x - levels[i])));
  levels.sort((a, b) => a - b);
  return { share: band / energy, jump, level: 10 * Math.log10(energy / (seconds * rate)),
    spread: levels[Math.floor(levels.length * .95)] - levels[Math.floor(levels.length * .05)] };
}

it('allows longer gusts without pumping or a sharp whistle at the eaves', () => {
  const plain = measure('wind', [.35, .08, .4], 2500, 40);
  const eaves = measure('wind', [.55, .62, .42], 2500, 40);
  const gale = measure('wind', [.85, .35, .68], 2500, 40);
  // Open Hillside measured −21.3 dBFS here before the change. Keep
  // Wind in balance with the other layers in existing scenes and mixes.
  expect(Math.abs(plain.level + 21.3)).toBeLessThan(.75);
  expect(plain.spread).toBeGreaterThan(2);
  expect(plain.spread).toBeLessThan(5);
  expect(eaves.spread).toBeLessThan(7);
  expect(gale.spread).toBeGreaterThan(plain.spread * 1.4);
  expect(gale.share).toBeGreaterThan(plain.share);
  for (const gust of [plain, eaves, gale]) expect(gust.jump).toBeLessThan(2.2);
});

it('keeps white and pink noise soft on top and limits sub-bass in brown noise', () => {
  const white = measure('white', defaults.white, 8000);
  const pink = measure('pink', defaults.pink, 5000);
  const brown = measure('brown', defaults.brown, 35);
  expect(white.share).toBeLessThan(.1);
  expect(pink.share).toBeLessThan(.025);
  expect(brown.share).toBeLessThan(.1);
  expect(brown.share).toBeGreaterThan(.03);
});

it.each(kinds)('%s eases sudden slider changes without restarting the sound', kind => {
  const reference = create(kind), edited = create(kind);
  const left = new Float32Array(128), right = left.slice(), l = left.slice(), r = left.slice();
  const relativeChange = () => {
    let delta = 0, energy = 0;
    for (let i = 0; i < l.length; i++) {
      energy += left[i] ** 2 + right[i] ** 2;
      delta += (left[i] - l[i]) ** 2 + (right[i] - r[i]) ** 2;
    }
    return Math.sqrt(delta / energy);
  };
  for (let block = 0; block < 350; block++) {
    reference.render(left, right, 0, 0, 0);
    const pos = block < 250 ? 0 : 1;
    edited.render(l, r, pos, pos, pos);
    if (block === 250) expect(relativeChange()).toBeLessThan(.15);
  }
  expect(relativeChange()).toBeGreaterThan(.15);
});

// Track the strongest narrow resonance at the eaves. A broadband
// volume reduction alone cannot change its share of the total power.
it('lets a faint whistle through without a sustained piercing note', () => {
  const resonance = (whistle: number) => {
    const voice = create('wind');
    const bands = [260, 280, 300, 320, 340, 360, 380, 400].map(hz => new Filter(rate, 'band', hz, 14));
    const l = new Float32Array(rate / 4), r = l.slice();
    const shares = [];
    for (let block = 0; block < 160; block++) {
      voice.render(l, r, .55, whistle, .42);
      const energy = bands.map(() => 0);
      let total = 0;
      for (let i = 0; i < l.length; i++) {
        const mid = (l[i] + r[i]) * .5;
        total += mid * mid;
        for (let j = 0; j < bands.length; j++) energy[j] += bands[j].sample(mid) ** 2;
      }
      shares.push(Math.max(...energy) / total);
    }
    return shares.sort((a, b) => a - b)[Math.ceil(.95 * shares.length) - 1];
  };
  const eaves = resonance(.62);
  expect(eaves).toBeGreaterThan(1.4 * resonance(0));
  expect(eaves).toBeLessThan(.16);
  expect(resonance(1)).toBeLessThan(.29);
});
