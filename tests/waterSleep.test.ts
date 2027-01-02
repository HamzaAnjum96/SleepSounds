import { expect, it } from 'vitest';
import { ShowerVoice } from '../src/audio/shower';
import { StreamVoice } from '../src/audio/stream';
import { UnderwaterVoice } from '../src/audio/underwater';
import { Filter } from '../src/audio/voiceFilters';
import { WaterfallVoice } from '../src/audio/waterfall';

const rate = 48000, frames = rate / 50;

function random(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

type Render = (left: Float32Array, right: Float32Array) => void;

// Keep the low current from hiding isolated splashes. The two sections
// make a fourth-order Butterworth high-pass, as in the listening notes.
function peakAboveMedian(render: Render, cutoff: number) {
  const channels = [0, 1].map(() => ({
    samples: new Float32Array(frames),
    first: new Filter(rate, 'high', cutoff, .541196),
    second: new Filter(rate, 'high', cutoff, 1.306563),
  }));
  const levels = [];
  for (let block = -50; block < 400; block++) {
    render(channels[0].samples, channels[1].samples);
    let power = 0;
    for (const { samples, first, second } of channels) {
      for (const x of samples) power += second.sample(first.sample(x)) ** 2;
    }
    if (block >= 0) levels.push(power);
  }
  levels.sort((a, b) => a - b);
  return 10 * Math.log10(levels[399] / levels[200]);
}

it('keeps bright splashes close to the current in Babbling Brook', () => {
  const brook = new StreamVoice(rate, random(42));
  const peak = peakAboveMedian((l, r) => brook.render(l, r, .46, .22, .5), 2500);
  expect(peak).toBeGreaterThan(1);
  expect(peak).toBeLessThan(3.5);
});

it('keeps bubble groups audible without a large initial peak in Gentle Current', () => {
  const sea = new UnderwaterVoice(rate, random(32));
  const peak = peakAboveMedian((l, r) => sea.render(l, r, .6, .4, .5), 850);
  expect(peak).toBeGreaterThan(3);
  expect(peak).toBeLessThan(6.5);
});

it('preserves the current without concentrating pressure in sub-bass', () => {
  const sea = new UnderwaterVoice(rate, random(83261));
  const sub = new Filter(rate, 'low', 35, Math.SQRT1_2);
  const l = new Float32Array(frames), r = l.slice();
  let total = 0, rumble = 0;
  for (let block = 0; block < 500; block++) {
    sea.render(l, r, .6, .4, .5);
    for (let i = 0; i < frames; i++) {
      const mid = .5 * (l[i] + r[i]);
      total += mid * mid;
      rumble += sub.sample(mid) ** 2;
    }
  }
  // The gradual roll-off of this filter includes some audible bass.
  expect(rumble / total).toBeLessThan(.16);
  expect(rumble / total).toBeGreaterThan(.08);
  expect(Math.abs(10 * Math.log10(total / (10 * rate)) + 23)).toBeLessThan(.65);
});

// Integrate exact 50 Hz bins over 20 ms windows using Goertzel's
// algorithm. Divide by full stereo power so turning down cannot pass.
function bandShare(render: Render, start: number, end: number) {
  const l = new Float32Array(frames), r = l.slice();
  let band = 0, total = 0;
  for (let block = 0; block < 100; block++) {
    render(l, r);
    for (const samples of [l, r]) {
      for (const x of samples) total += x * x;
      for (let hz = start; hz < end; hz += 50) {
        const k = 2 * Math.cos(2 * Math.PI * hz / rate);
        let a = 0, b = 0;
        for (let i = 0; i < frames; i++) {
          const next = samples[i] + k * a - b;
          b = a;
          a = next;
        }
        band += a * a + b * b - k * a * b;
      }
    }
  }
  return 2 * band / (frames * total);
}

it('keeps the shower spray broad without concentrating it around 4–8 kHz', () => {
  const shower = new ShowerVoice(rate, random(32));
  const share = bandShare((l, r) => shower.render(l, r, .6, .3, .5), 4000, 8000);
  expect(share).toBeGreaterThan(.38);
  expect(share).toBeLessThan(.46);
});

it('limits hiss above the waterfall mist', () => {
  const falls = new WaterfallVoice(rate, random(32));
  const share = bandShare((l, r) => falls.render(l, r, .55, .38, .54), 8000, 10000);
  expect(share).toBeLessThan(.0019);
});
