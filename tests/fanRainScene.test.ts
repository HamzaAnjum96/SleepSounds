import { expect, it } from 'vitest';
import { random, seedRandom } from '../src/audio/dsp';
import { FanVoice } from '../src/audio/fan';
import { RainLayer } from '../src/audio/rainLayer';
import { SOUND_EDITOR_MODELS } from '../src/components/soundEditorDefs';
import { BUILTIN_PRESETS, editorDefaults } from '../src/data';
import type { SoundState } from '../src/types';

const rate = 48000;
const seconds = 30;

type Stereo = [left: Float32Array, right: Float32Array];
const scene = BUILTIN_PRESETS.find(p => p.id === 'builtin-fan-rain')!.state;

/** Both layers on their own, at the levels their sliders are set to. */
function render({ fan, rain }: Record<string, SoundState>): { fan: Stereo; rain: Stereo } {
  seedRandom(85412);
  const blank = (): Stereo => [new Float32Array(rate * seconds), new Float32Array(rate * seconds)];
  const air = blank(), shower = blank();
  const f = { ...editorDefaults('fan'), ...fan.tuning };
  new FanVoice(rate, random).render(...air, f.speed, f.hum, f.airflow, f.size);
  new RainLayer(rate, random).render(...shower, { ...editorDefaults('rain'), ...rain.tuning });
  for (const side of air) side.forEach((x, i) => { side[i] = x * fan.volume; });
  for (const side of shower) side.forEach((x, i) => { side[i] = x * rain.volume; });
  return { fan: air, rain: shower };
}

/** Second-order Butterworth filter at a corner frequency. */
function filter(samples: Float32Array, type: 'high' | 'low', hz: number) {
  const k = Math.tan(Math.PI * hz / rate), scale = 1 / (1 + Math.SQRT2 * k + k * k);
  const b0 = type === 'high' ? scale : k * k * scale, b1 = type === 'high' ? -2 * b0 : 2 * b0;
  const a1 = 2 * (k * k - 1) * scale, a2 = (1 - Math.SQRT2 * k + k * k) * scale;
  let z1 = 0, z2 = 0;
  return samples.map(x => {
    const y = b0 * x + z1;
    z1 = b1 * x - a1 * y + z2;
    z2 = b0 * x - a2 * y;
    return y;
  });
}

/** How far the sharpest 10 ms in 200 rise above the usual level, in dB, in what
 *  the two ears hear differently. That is where a drop on one side stands out. */
function sideTaps({ fan, rain }: { fan: Stereo; rain: Stereo }) {
  const side = fan[0].map((_, i) => (fan[0][i] - fan[1][i] + rain[0][i] - rain[1][i]) / 2);
  const band = filter(filter(side, 'high', 800), 'low', 3000);
  const powers: number[] = [];
  for (let i = rate * 2; i + 480 <= band.length; i += 480) {
    let total = 0;
    for (let j = i; j < i + 480; j++) total += band[j] ** 2;
    powers.push(total);
  }
  powers.sort((a, b) => a - b);
  return 10 * Math.log10(powers[Math.floor(powers.length * .995)] / powers[powers.length >> 1]);
}

/** Mean level above 60 Hz, so both layers are judged on what can be heard. */
function level(layer: Stereo) {
  let total = 0;
  for (const side of layer) filter(side, 'high', 60).forEach((x, i) => { if (i >= rate * 2) total += x * x; });
  return 10 * Math.log10(total);
}

it('keeps single drops under the wash in Fan & Rain', () => {
  const previous = {
    fan: { enabled: true, volume: .12 },
    rain: { enabled: true, volume: .75, tuning: SOUND_EDITOR_MODELS.rain.variants!.find(v => v.name === 'At a Window')!.values },
  };
  const before = sideTaps(render(previous)), now = sideTaps(render(scene));
  expect(before, 'the old window taps, as a check on the measurement').toBeGreaterThan(6);
  expect(now).toBeLessThan(4.5);
});

it('keeps the fan in front of the rain without burying it', () => {
  const layers = render(scene);
  const lead = level(layers.fan) - level(layers.rain);
  expect(lead).toBeGreaterThan(4);
  expect(lead).toBeLessThan(8);
});
