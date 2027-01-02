import { expect, it } from 'vitest';
import { ClockVoice } from '../src/audio/clock';

function createVoice(rate: number) {
  let state = 32;
  return new ClockVoice(rate, () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  });
}

const rate = 32000;
function render(seconds: number, pace: number, contrast: number, brightness: number) {
  const left = new Float32Array(rate * seconds), right = left.slice();
  createVoice(rate).render(left, right, pace, contrast, brightness);
  return left;
}

/** Sample positions where sound starts after at least 100 ms of silence. */
function beats(signal: Float32Array) {
  const starts: number[] = [];
  let quiet = rate;
  signal.forEach((x, i) => {
    if (Math.abs(x) < 1e-4) quiet++;
    else {
      if (quiet > rate / 10) starts.push(i);
      quiet = 0;
    }
  });
  return starts;
}

/** Energy, plus brightness as the power of the slope over the power itself. */
function describeBeat(signal: Float32Array, start: number) {
  let energy = 0, slope = 0;
  for (let i = start; i < start + rate / 5; i++) {
    energy += signal[i] ** 2;
    slope += (signal[i + 1] - signal[i]) ** 2;
  }
  return { energy, brightness: slope / energy };
}

it.each([32000, 44100, 48000, 96000])('keeps every beat the same across buffer sizes and sharp edits at %i Hz', hz => {
  const full = createVoice(hz), split = createVoice(hz);
  const left = new Float32Array(Math.floor(1.3 * hz) + 37), right = left.slice();
  const l = left.slice(), r = right.slice();
  let peak = 0;
  for (let corner = 0; corner < 8; corner++) {
    const sliders = [corner & 1, (corner >> 1) & 1, corner >> 2] as const;
    full.render(left, right, ...sliders);
    for (let i = 0; i < left.length; i += 173) {
      split.render(l.subarray(i, i + 173), r.subarray(i, i + 173), ...sliders);
    }
    expect(left.every((x, i) => x === l[i] && right[i] === r[i])).toBe(true);
    // The mechanism is one small object, so it stays in the centre.
    expect(left.every((x, i) => x === right[i])).toBe(true);
    peak = left.reduce((max, x) => Math.max(max, Math.abs(x)), peak);
  }
  expect(peak).toBeGreaterThan(.2);
  expect(peak).toBeLessThan(.8);
});

it.each([[0, 2], [.5, 1], [1, .5]])('at pace %d it beats every %d seconds', (pace, interval) => {
  const starts = beats(render(13, pace, 0, .5));
  const gaps = starts.slice(1).map((start, i) => (start - starts[i]) / rate);
  expect(starts.length).toBeGreaterThanOrEqual(6);
  for (const gap of gaps) expect(Math.abs(gap - interval)).toBeLessThan(.01);
});

it('falls completely silent between beats', () => {
  const signal = render(8, 0, .7, .35);
  const starts = beats(signal);
  for (const start of starts.slice(0, -1)) {
    const gap = signal.subarray(start + .8 * rate, start + 1.8 * rate);
    expect(gap.every(x => x === 0)).toBe(true);
  }
});

// Over a minute the recorded clock's ticks spread by 1.1 dB and its tocks by .5.
it('beats about as evenly as a real clock, without a jump or a copy', () => {
  const signal = render(82, .5, .5, .5);
  const energy = beats(signal).slice(0, 80).map(start => 10 * Math.log10(describeBeat(signal, start).energy));
  const sides = [0, 1].map(side => energy.filter((_, i) => i % 2 === side));
  for (const side of sides) {
    const mean = side.reduce((sum, x) => sum + x, 0) / side.length;
    const spread = Math.sqrt(side.reduce((sum, x) => sum + (x - mean) ** 2, 0) / side.length);
    expect(spread).toBeGreaterThan(.3);
    expect(spread).toBeLessThan(.9);
    expect(Math.max(...side) - Math.min(...side)).toBeLessThan(3);
  }
  const [tick, tock] = sides.map(side => side.reduce((sum, x) => sum + x, 0) / side.length);
  expect(tick - tock).toBeGreaterThan(1);
  expect(tick - tock).toBeLessThan(3);
});

it('separates tick from tock with Tick–tock, and lifts the pitch with Brightness', () => {
  const pair = (contrast: number, brightness: number) => {
    const signal = render(6, .5, contrast, brightness);
    const [, tick, tock, tick2, tock2] = beats(signal).map(start => describeBeat(signal, start));
    return { tick: (tick.brightness + tick2.brightness) / 2, tock: (tock.brightness + tock2.brightness) / 2 };
  };
  const difference = ({ tick, tock }: ReturnType<typeof pair>) => Math.abs(Math.log(tick / tock));
  expect(difference(pair(1, .5))).toBeGreaterThan(2 * difference(pair(0, .5)));
  const dark = pair(.5, 0), clear = pair(.5, 1);
  expect(clear.tick).toBeGreaterThan(1.8 * dark.tick);
  expect(clear.tock).toBeGreaterThan(1.8 * dark.tock);
});

// In 0.29 a slow pendulum struck as hard as a quick clock, out of complete silence.
it('lands a slow tick softly, on felt, and a quick one lightly', () => {
  const loudest = (pace: number, contrast: number, brightness: number) => {
    const signal = render(40, pace, contrast, brightness);
    return 10 * Math.log10(Math.max(...beats(signal).slice(0, -1).map(start => describeBeat(signal, start).energy)));
  };
  const everyday = loudest(.5, .5, .5);
  expect(loudest(.06, .7, .35)).toBeLessThan(everyday - 3);
  expect(loudest(.95, .3, .72)).toBeLessThan(everyday - 1);
});

it.each([
  { name: 'Slow Pendulum', sliders: [.06, .70, .35], maxPeak: .37, maxBrightness: .12 },
  { name: 'Bare Tick', sliders: [.50, .50, .50], maxPeak: .54, maxBrightness: .19 },
])('keeps the pallet contact gentle in $name', ({ sliders, maxPeak, maxBrightness }) => {
  const [pace, contrast, brightness] = sliders;
  const signal = render(12, pace, contrast, brightness);
  const peak = signal.reduce((max, x) => Math.max(max, Math.abs(x)), 0);
  const starts = beats(signal).filter(i => i + rate / 5 < signal.length);
  const edges = starts.map(i => describeBeat(signal, i).brightness).sort((a, b) => a - b);
  expect(starts.length).toBeGreaterThan(5);
  expect(peak).toBeGreaterThan(.2);
  expect(peak).toBeLessThan(maxPeak);
  // Normalized slope distinguishes softening the pallet from a volume change.
  const median = edges[edges.length >> 1];
  expect(median).toBeGreaterThan(.07);
  expect(median).toBeLessThan(maxBrightness);
});
