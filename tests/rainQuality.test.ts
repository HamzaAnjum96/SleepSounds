import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { regenerateSound } from '../src/audio/generators';
import { RainLayer as RainVoice, rainLayerDefaults as rainDefaults } from '../src/audio/rainLayer';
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

// Stronger low-frequency correlation keeps the lower wash near the
// centre. The high-frequency first difference captures the stereo spray.
it('keeps the body of Steady more centred than the fine spray', () => {
  const samples = liveRain(tuning);
  const low = new Float32Array(samples.length), high = new Float32Array(samples.length);
  const cutoff = 1 - Math.exp(-2 * Math.PI * 360 / 48000);
  for (let i = 2; i < samples.length; i++) {
    low[i] = low[i - 2] + cutoff * (samples[i] - low[i - 2]);
    high[i] = samples[i] - samples[i - 2];
  }
  const body = measure(low).correlation;
  const spray = measure(high).correlation;
  expect(body - spray).toBeGreaterThan(.2);
  expect(spray).toBeGreaterThan(-.1);
});

// Compare one-second levels in stereo and folded to a single speaker.
// The slow wash should stay level even when nearby drops land in groups.
function rainLevels(settings: Record<string, number>) {
  seedRandom(228);
  const voice = new RainVoice(32000, random);
  const left = new Float32Array(128), right = new Float32Array(128);
  const stereo: number[] = [], mono: number[] = [], balance: number[] = [];
  for (let second = 0; second < 25; second++) {
    let l = 0, r = 0, sum = 0;
    for (let block = 0; block < 250; block++) {
      voice.render(left, right, settings);
      for (let i = 0; i < left.length; i++) {
        l += left[i] ** 2;
        r += right[i] ** 2;
        sum += (left[i] + right[i]) ** 2;
      }
    }
    if (!second) continue;
    stereo.push(10 * Math.log10((l + r) / 64000));
    mono.push(10 * Math.log10(sum / 128000));
    balance.push(10 * Math.log10(l / r));
  }
  return { stereo, mono, balance };
}

it.each(SOUND_EDITOR_MODELS.rain.variants!)(
  '$name keeps the wash steady in stereo and mono', ({ values }) => {
    const { stereo, mono } = rainLevels({ ...tuning, ...values });
    for (const levels of [stereo, mono]) {
      levels.sort((a, b) => a - b);
      expect(levels[22] - levels[1]).toBeLessThan(1.2);
    }
  },
);

// A single loud tap can hide in a perfectly even one-second average.
// Compare short bursts with the typical 4 ms energy of this same clip.
function tapLevels(pcm: Float32Array) {
  const energy: number[] = [];
  const length = 192 * 2;
  for (let i = 0; i + length <= pcm.length; i += length / 2) {
    let sum = 0;
    for (let j = i; j < i + length; j++) sum += pcm[j] ** 2;
    energy.push(sum);
  }
  energy.sort((a, b) => a - b);
  const median = energy[Math.floor(energy.length / 2)];
  const at = (p: number) => 10 * Math.log10(energy[Math.floor(p * (energy.length - 1))] / median);
  return { loud: at(.999), peak: at(1) };
}

it.each(SOUND_EDITOR_MODELS.rain.variants!)('$name keeps individual taps audible and gentle', ({ values }) => {
  const { loud, peak } = tapLevels(liveRain({ ...tuning, ...values }));
  expect(loud).toBeGreaterThan(1.5);
  expect(loud).toBeLessThan(6.5);
  expect(peak).toBeLessThan(8.5);
});

it('softness tames the loudest drops while keeping the level close', () => {
  const sharp = liveRain({ ...tuning, softness: 0 });
  const soft = liveRain({ ...tuning, softness: 1 });
  expect(tapLevels(sharp).loud - tapLevels(soft).loud).toBeGreaterThan(1);
  expect(Math.abs(measure(sharp).db - measure(soft).db)).toBeLessThan(2);
});

it('zero width centres both runoff and spray', () => {
  const roof = SOUND_EDITOR_MODELS.rain.variants!.find(v => v.name === 'On a Roof')!;
  const mono = liveRain({ ...tuning, ...roof.values, space: 0 });
  expect(measure(mono).correlation).toBeCloseTo(1, 7);
});

it('maximum movement relocates drops without turning the rain up and down', () => {
  const still = rainLevels({ ...tuning, movement: 0 });
  const moving = rainLevels({ ...tuning, movement: 1 });
  const difference = (a: number[], b: number[]) =>
    a.reduce((sum, x, i) => sum + Math.abs(x - b[i]), 0) / a.length;
  expect(difference(still.balance, moving.balance)).toBeGreaterThan(.05);
  expect(difference(still.stereo, moving.stereo)).toBeLessThan(.2);
  expect(Math.max(...moving.stereo) - Math.min(...moving.stereo)).toBeLessThan(1.3);
});

it('Puddles plays with comparable level and width in fallback', async () => {
  const preset = SOUND_EDITOR_MODELS.rain.variants!.find(v => v.name === 'Puddles')!;
  const controls = { ...tuning, ...preset.values };
  const live = measure(liveRain(controls));
  const wav = measure(await fallbackRain(controls));
  expect(Math.abs(live.db - wav.db)).toBeLessThan(2);
  expect(Math.abs(live.correlation - wav.correlation)).toBeLessThan(.15);
}, 15000);

// Compare the wooden tap and the splash in the same render. Two passes
// of a Q=2.5 bandpass keep broadband rain out of the neighbouring band.
function bandPower(samples: Float32Array, hz: number, q = 2.5) {
  const angle = 2 * Math.PI * hz / 48000;
  const alpha = Math.sin(angle) / (2 * q);
  const a = 2 * Math.cos(angle) / (1 + alpha);
  const b = (1 - alpha) / (1 + alpha);
  const gain = alpha / (1 + alpha);
  const filtered = samples.slice();
  let power = 0;
  for (let channel = 0; channel < 2; channel++) {
    for (let pass = 0; pass < 2; pass++) {
      let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
      for (let i = channel; i < filtered.length; i += 2) {
        const x = filtered[i];
        const y = gain * (x - x2) + a * y1 - b * y2;
        filtered[i] = y;
        x2 = x1; x1 = x;
        y2 = y1; y1 = y;
        if (pass === 1) power += y * y;
      }
    }
  }
  return power / samples.length;
}

it('wood carries the lower taps while glass and open rain keep brighter splashes', () => {
  function warmth(name: string) {
    const preset = SOUND_EDITOR_MODELS.rain.variants!.find(v => v.name === name)!;
    const samples = liveRain({ ...tuning, ...preset.values });
    return 10 * Math.log10(bandPower(samples, 620) / bandPower(samples, 5400));
  }
  const roof = warmth('On a Roof');
  const glass = warmth('At a Window');
  expect(roof).toBeGreaterThan(3);
  expect(roof - glass).toBeGreaterThan(3);
  expect(glass - warmth('Steady')).toBeGreaterThan(1);
});

it('keeps the soft upper spray and short variations heard in the Illinois rain', () => {
  const samples = liveRain(tuning);
  // The field recording has about 12 dB less power at 9.8 than 2.7 kHz
  // through these same filters. Keep some fine spray above the patter.
  const rolloff = 10 * Math.log10(bandPower(samples, 2700) / bandPower(samples, 9800));
  expect(rolloff).toBeGreaterThan(10);
  expect(rolloff).toBeLessThan(15);

  // The spray changes over tens of milliseconds even in a steady shower.
  const window = 2400 * 2; // 50 ms stereo
  const powers: number[] = [];
  for (let i = 0; i < samples.length; i += window) {
    let sum = 0;
    for (let j = i; j < i + window; j++) sum += samples[j] ** 2;
    powers.push(sum);
  }
  powers.sort((a, b) => a - b);
  const spread = 10 * Math.log10(powers[95] / powers[5]);
  expect(spread).toBeGreaterThan(1.4);
  expect(spread).toBeLessThan(2.6);
});

it('eases abrupt changes of surface and width without cutting the current drops', () => {
  function edited(change: boolean) {
    seedRandom(85412);
    const voice = new RainVoice(48000, random);
    const left = new Float32Array(128), right = new Float32Array(128);
    for (let i = 0; i < 250; i++) voice.render(left, right, tuning);
    const settings = change ? { ...tuning, heaviness: 1, surface: 0, drops: 1, space: 0 } : tuning;
    voice.render(left, right, settings);
    const first = [left[0], right[0]];
    for (let i = 0; i < 250; i++) voice.render(left, right, settings);
    return { first, width: Math.abs(left[0] - right[0]) };
  }
  const before = edited(false), after = edited(true);
  expect(after.first[0]).toBeCloseTo(before.first[0], 4);
  expect(after.first[1]).toBeCloseTo(before.first[1], 4);
  expect(before.width).toBeGreaterThan(.0001);
  expect(after.width).toBeLessThan(.000001);
});

it.each(['Drizzle', 'On a Roof', 'At a Window'])(
  '%s changes position without changing the rain level or the arrival pattern', name => {
    const preset = SOUND_EDITOR_MODELS.rain.variants!.find(v => v.name === name)!;
    function render(space: number) {
      seedRandom(85412);
      const voice = new RainVoice(48000, random);
      const settings = { ...tuning, ...preset.values, space };
      const l = new Float32Array(128), r = new Float32Array(128);
      let power = 0, cross = 0;
      for (let n = 0; n < 1500; n++) {
        voice.render(l, r, settings);
        if (n < 375) continue;
        for (let i = 0; i < l.length; i++) {
          power += l[i] ** 2 + r[i] ** 2;
          cross += 2 * l[i] * r[i];
        }
      }
      // Same seed and arrival clocks consume the same random stream.
      return { power, correlation: cross / power, next: random() };
    }
    const mono = render(0), normal = render(.18), wide = render(1);
    expect(mono.next).toBe(wide.next);
    expect(normal.next).toBe(wide.next);
    for (const take of [normal, wide]) {
      expect(Math.abs(10 * Math.log10(take.power / mono.power))).toBeLessThan(.35);
    }
    expect(mono.correlation).toBeCloseTo(1, 6);
    expect(normal.correlation).toBeGreaterThan(wide.correlation);
    expect(wide.correlation).toBeGreaterThan(-.05);
  },
);

it('Through glass carries the two pane resonances above a softer outdoor wash', () => {
  const preset = SOUND_EDITOR_MODELS.rain.variants!.find(v => v.name === 'At a Window')!;
  const pane = liveRain({ ...tuning, ...preset.values });
  const open = liveRain({ ...tuning, ...preset.values, glass: 0 });
  const change = (hz: number) => 10 * Math.log10(
    bandPower(pane, hz, 22) / bandPower(open, hz, 22),
  );
  // Moving the layer fader alone cannot change either contrast.
  expect(change(1180) - change(1370)).toBeGreaterThan(2);
  expect(change(1670) - change(1950)).toBeGreaterThan(2);
  expect(change(270) - change(4800)).toBeGreaterThan(4);
  expect(change(4800)).toBeLessThan(-1);
  expect(Math.abs(measure(open).db - measure(pane).db)).toBeLessThan(2);
});

it('closing the window does not redraw the shower or shift the next drop', () => {
  const render = (glass: number) => {
    seedRandom(78921);
    const voice = new RainVoice(48000, random);
    const l = new Float32Array(128), r = l.slice();
    const edited = { ...tuning, glass };
    // Let all the changed tails die out after opening the pane again.
    for (let n = 0; n < 900; n++) voice.render(l, r, n < 300 ? edited : tuning);
    return [l, r];
  };
  expect(render(1)).toEqual(render(0));
});
