import { expect, it } from 'vitest';
import { ShowerVoice } from '../src/audio/shower';

function shower(rate: number) {
  let seed = 32;
  return new ShowerVoice(rate, () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  });
}

function render(pressure: number, steam: number, room: number) {
  const left = new Float32Array(96000), right = left.slice();
  shower(48000).render(left, right, pressure, steam, room);
  let energy = 0, detail = 0, mono = 0;
  for (let i = 1; i < left.length; i++) {
    energy += left[i] ** 2 + right[i] ** 2;
    detail += (left[i] - left[i - 1]) ** 2 + (right[i] - right[i - 1]) ** 2;
    mono += .5 * (left[i] + right[i]) ** 2;
  }
  return { left, right, energy, brightness: detail / energy, retention: mono / energy };
}

it('pressure raises the flow, steam softens the spray, room spreads the reflections', () => {
  expect(render(1, .3, .5).energy).toBeGreaterThan(2 * render(0, .3, .5).energy);
  expect(render(.6, 0, .5).brightness).toBeGreaterThan(1.3 * render(.6, 1, .5).brightness);
  const dry = render(.6, .3, 0), wet = render(.6, .3, 1);
  expect(dry.retention - wet.retention).toBeGreaterThan(.05);
  expect(wet.retention).toBeGreaterThan(.78);
  expect(Math.abs(10 * Math.log10(dry.energy / wet.energy))).toBeLessThan(1);
});

it('Steady avoids distinct delayed copies of its own spray in stereo and mono', () => {
  const { left, right } = render(.6, .3, .5);
  const mono = left.map((x, i) => (x + right[i]) * .5);
  for (const channel of [left, right, mono]) {
    for (const ms of [9.7, 13.3, 17.1, 23.9]) {
      const lag = Math.round(48 * ms);
      let energy = 0, product = 0;
      for (let i = lag; i < channel.length; i++) {
        energy += channel[i] ** 2;
        product += channel[i] * channel[i - lag];
      }
      expect(Math.abs(product / energy)).toBeLessThan(.055);
    }
  }
});

it.each([32000, 44100, 48000, 96000])('eases sudden changes to Room at %i Hz', rate => {
  const original = shower(rate), edited = shower(rate);
  const length = Math.round(rate / 1000);
  const l = new Float32Array(length), r = l.slice(), x = l.slice(), y = l.slice();
  let first = 0, settled = 0;
  for (let ms = -100; ms < 200; ms++) {
    original.render(l, r, .6, .3, 0);
    edited.render(x, y, .6, .3, ms < 0 ? 0 : 1);
    let delta = 0;
    for (let i = 0; i < length; i++) delta += (l[i] - x[i]) ** 2 + (r[i] - y[i]) ** 2;
    if (ms === 0) first = delta;
    if (ms >= 100) settled += delta / 100;
  }
  expect(settled / length).toBeGreaterThan(.0005);
  expect(first).toBeLessThan(.01 * settled);
});
