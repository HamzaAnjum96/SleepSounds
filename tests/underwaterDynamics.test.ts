import { expect, it } from 'vitest';
import { UnderwaterVoice } from '../src/audio/underwater';

function create(rate: number) {
  let seed = 32;
  return new UnderwaterVoice(rate, () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  });
}

// Track bubble activity over 40 ms windows using a comb of exact DFT
// bins across 925–2525 Hz. Compare each band with the full stereo signal.
function detail(bubbles: number) {
  const rate = 48000, voice = create(rate);
  const l = new Float32Array(1920), r = l.slice();
  const levels: number[] = [];
  let total = 0;
  for (let block = -25; block < 200; block++) {
    voice.render(l, r, .6, bubbles, .5);
    if (block < 0) continue;
    let power = 0;
    for (let hz = 925; hz <= 2525; hz += 100) {
      const k = 2 * Math.cos(2 * Math.PI * hz / rate);
      for (const side of [l, r]) {
        let a = 0, b = 0;
        for (let i = 0; i < side.length; i++) {
          const next = side[i] + k * a - b;
          b = a;
          a = next;
        }
        power += a * a + b * b - k * a * b;
      }
    }
    levels.push(power);
    for (let i = 0; i < l.length; i++) total += l[i] ** 2 + r[i] ** 2;
  }
  levels.sort((a, b) => a - b);
  return {
    spread: 10 * Math.log10(levels[190] / levels[10]),
    relative: 10 * Math.log10(levels.reduce((a, b) => a + b, 0) / total),
    total: 10 * Math.log10(total),
  };
}

it('gathers small bubbles into audible groups without surging the entire current', () => {
  const off = detail(0), normal = detail(.4), full = detail(1);
  expect(normal.spread).toBeGreaterThan(6);
  expect(normal.spread).toBeLessThan(14);
  expect(normal.relative - off.relative).toBeGreaterThan(1.5);
  expect(full.relative - normal.relative).toBeGreaterThan(1.5);
  expect(Math.abs(full.total - off.total)).toBeLessThan(1.5);
});

it.each([32000, 44100, 48000, 96000])('smooths live surface changes at %i Hz', rate => {
  const changed = create(rate), held = create(rate);
  const l = new Float32Array(Math.round(rate / 1000)), r = l.slice();
  const a = l.slice(), b = l.slice();
  let initial = 0, settled = 0;
  for (let ms = -400; ms < 300; ms++) {
    const active = ms < 0 ? 0 : 1;
    changed.render(l, r, active, active, active);
    held.render(a, b, 0, 0, 0);
    if (ms !== 0 && ms < 100) continue;
    let difference = 0;
    for (let i = 0; i < l.length; i++) {
      difference += (l[i] - a[i]) ** 2 + (r[i] - b[i]) ** 2;
    }
    if (ms === 0) initial = difference;
    else settled += difference / 200;
  }
  expect(settled / l.length).toBeGreaterThan(.0005);
  expect(initial).toBeLessThan(.01 * settled);
});

it('keeps the same bubble tails in the live worklet and offline block sizes', () => {
  const rate = 32000, frames = rate * 2;
  const single = create(rate), live = create(rate);
  const left = new Float32Array(frames), right = left.slice();
  const a = left.slice(), b = left.slice();
  single.render(left, right, .6, 1, .5);
  for (let i = 0; i < frames; i += 128) {
    live.render(a.subarray(i, i + 128), b.subarray(i, i + 128), .6, 1, .5);
  }
  expect(left.every((v, i) => v === a[i] && right[i] === b[i])).toBe(true);
});
