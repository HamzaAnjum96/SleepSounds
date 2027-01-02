import { expect, it } from 'vitest';
import { TrainVoice } from '../src/audio/train';
import { Filter } from '../src/audio/voiceFilters';

function createVoice(rate: number) {
  let state = 32;
  return new TrainVoice(rate, () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  });
}

const rate = 32000;
function render(seconds: number, sliders: [number, number, number]) {
  const left = new Float32Array(rate * seconds), right = left.slice();
  createVoice(rate).render(left, right, ...sliders);
  return left.map((x, i) => (x + right[i]) / 2);
}

/** Mean power in consecutive windows. */
function powers(signal: Float32Array, seconds: number) {
  const size = Math.round(rate * seconds), out: number[] = [];
  for (let i = 0; i + size <= signal.length; i += size) {
    let power = 0;
    for (let j = i; j < i + size; j++) power += signal[j] ** 2;
    out.push(power / size);
  }
  return out;
}

const mean = (values: number[]) => values.reduce((sum, x) => sum + x, 0) / values.length;

/** Energy, plus brightness as the power of the slope over the power itself. */
function describeTrain(signal: Float32Array) {
  let energy = 0, slope = 0;
  for (let i = 1; i < signal.length; i++) {
    energy += signal[i] ** 2;
    slope += (signal[i] - signal[i - 1]) ** 2;
  }
  return { energy, brightness: slope / energy };
}

it.each([32000, 44100, 48000, 96000])('keeps its place on the track across buffer sizes and sharp edits at %i Hz', hz => {
  const full = createVoice(hz), split = createVoice(hz);
  const left = new Float32Array(Math.floor(1.1 * hz) + 37), right = left.slice();
  const l = left.slice(), r = right.slice();
  let energy = 0, mono = 0, peak = 0;
  for (let corner = 0; corner < 8; corner++) {
    const sliders = [corner & 1, (corner >> 1) & 1, corner >> 2] as const;
    full.render(left, right, ...sliders);
    for (let i = 0; i < left.length; i += 173) {
      split.render(l.subarray(i, i + 173), r.subarray(i, i + 173), ...sliders);
    }
    expect(left.every((x, i) => x === l[i] && right[i] === r[i])).toBe(true);
    for (let i = 0; i < left.length; i++) {
      energy += (left[i] ** 2 + right[i] ** 2) / 2;
      mono += ((left[i] + right[i]) / 2) ** 2;
      peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
    }
  }
  expect(peak).toBeLessThan(.85);
  expect(mono / energy).toBeGreaterThan(.8);
  expect(mono / energy).toBeLessThan(.98);
});

it.each([0, .25, .5])('crosses a 19 m rail joint in time with its speed (%d)', speed => {
  const beat = 19 / ((40 + 180 * speed) / 3.6);
  const step = .01;
  const swell = powers(render(60, [speed, 0, 1]), step);
  const average = mean(swell);
  // How alike the rhythm is when laid over itself this many seconds later.
  const match = (seconds: number) => {
    const lag = Math.round(seconds / step);
    return mean(swell.slice(lag).map((x, i) => (x - average) * (swell[i] - average)));
  };
  const onTheBeat = Math.max(...[.97, .98, .99, 1, 1.01, 1.02, 1.03].map(x => match(beat * x)));
  expect(onTheBeat).toBeGreaterThan(1.5 * match(beat * .5));
  expect(onTheBeat).toBeGreaterThan(.1 * match(0));
});

it('lands each blow as a thunk, with no click or hiss', () => {
  // The brightest thing in a carriage is a blow, so judge the loudest moments.
  const signal = render(30, [.25, .5, 1]);
  const swell = powers(signal, .03);
  const loudest = swell.map((power, i) => [power, i]).sort((a, b) => b[0] - a[0]).slice(0, 40);
  const high = new Filter(rate, 'high', 4000, .7);
  const hiss = powers(signal.map(x => high.sample(x)), .03);
  for (const [power, i] of loudest) expect(hiss[i] / power).toBeLessThan(.01);
});

// With everything up, one sample in nine used to push into the soft limiter.
it('keeps clear of its limiter with every slider up', () => {
  const left = new Float32Array(rate * 30), right = left.slice();
  createVoice(rate).render(left, right, 1, 1, 1);
  expect(left.filter(x => Math.abs(x) > .5).length / left.length).toBeLessThan(.05);
});

it('deepens with Rumble, opens up with Speed, and lifts the joints with Rail clatter', () => {
  expect(describeTrain(render(20, [.5, 1, .35])).brightness).toBeLessThan(.6 * describeTrain(render(20, [.5, 0, .35])).brightness);
  const slow = describeTrain(render(20, [0, .5, 0])), quick = describeTrain(render(20, [1, .5, 0]));
  expect(quick.brightness).toBeGreaterThan(1.3 * slow.brightness);
  expect(quick.energy).toBeGreaterThan(slow.energy);
  // Compare the loudest twentieth of the ride with its quieter half.
  const contrast = (clatter: number) => {
    const sorted = powers(render(30, [.25, .5, clatter]), .03).sort((a, b) => a - b);
    return sorted[Math.floor(.95 * sorted.length)] / sorted[Math.floor(.5 * sorted.length)];
  };
  expect(contrast(.35)).toBeGreaterThan(1.25 * contrast(0));
  expect(contrast(1)).toBeGreaterThan(2 * contrast(0));
});

// In 0.29 one joint could lift the whole carriage by 6 dB in a fifth of a second.
it.each([
  ['Sleeper Car', [.5, .5, .35], 4.3],
  ['Old Local', [.25, .6, .72], 5.2],
  ['Express', [.85, .55, .45], 4.6],
] as const)('swells into each joint and never lurches: %s', (_, sliders, most) => {
  const signal = render(60, [...sliders]);
  const levels = powers(signal, .2).slice(1).map(x => 10 * Math.log10(x));
  expect(Math.max(...levels.slice(1).map((x, i) => x - levels[i]))).toBeLessThan(most);
  // Each blow used to push the sound a little to one side and leave it there.
  expect(Math.abs(mean(Array.from(signal)))).toBeLessThan(.0005);
});

// Moving Rumble in the middle of a joint used to click.
it('glides when a slider moves', () => {
  const sharpest = (play: (voice: TrainVoice, left: Float32Array, right: Float32Array) => void) => {
    const left = new Float32Array(rate * 24), right = left.slice();
    play(createVoice(rate), left, right);
    return left.reduce((most, x, i) => i < rate ? 0 : Math.max(most, Math.abs(x - 2 * left[i - 1] + left[i - 2])), 0);
  };
  const steady = Math.max(...[0, 1].map(rumble => sharpest((voice, left, right) => voice.render(left, right, .5, rumble, .35))));
  const moving = sharpest((voice, left, right) => {
    for (let i = 0, turn = 0; i < left.length; i += rate / 10, turn++) {
      voice.render(left.subarray(i, i + rate / 10), right.subarray(i, i + rate / 10), .5, turn & 1, .35);
    }
  });
  expect(moving / steady).toBeLessThan(1.2);
});

it('keeps the loudest joints rounded even with Rail clatter fully up', () => {
  const levels = powers(render(30, [.25, .5, 1]), .03).sort((a, b) => a - b);
  const rise = 10 * Math.log10(levels[.99 * levels.length] / levels[.5 * levels.length]);
  expect(rise).toBeGreaterThan(6);
  expect(rise).toBeLessThan(9);
});
