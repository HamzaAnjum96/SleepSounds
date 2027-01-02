import { expect, it } from 'vitest';
import { AirplaneVoice } from '../src/audio/airplane';
import { random, seedRandom } from '../src/audio/dsp';
import { FanVoice } from '../src/audio/fan';
import { FireVoice } from '../src/audio/fire';
import { RainLayer } from '../src/audio/rainLayer';
import { defaultVolumeFor, editorDefaults } from '../src/data';

const rate = 48000;

function biquad(b0: number, b1: number, b2: number, a1: number, a2: number) {
  let z1 = 0, z2 = 0;
  return (x: number) => {
    const y = b0 * x + z1;
    z1 = b1 * x - a1 * y + z2;
    z2 = b2 * x - a2 * y;
    return y;
  };
}

// ITU-R BS.1770 K-weighting at 48 kHz. These are continuous beds, so
// compare ungated mean power after the first two seconds of startup.
function power(samples: Float32Array) {
  const shelf = biquad(1.53512485958697, -2.69169618940638, 1.19839281085285, -1.69065929318241, .73248077421585);
  const highPass = biquad(1, -2, 1, -1.99004745483398, .99007225036621);
  let total = 0;
  for (let i = 0; i < samples.length; i++) {
    const y = highPass(shelf(samples[i]));
    if (i >= rate * 2) total += y * y;
  }
  return total / (samples.length - rate * 2);
}

function level(id: string) {
  seedRandom(85412);
  const left = new Float32Array(rate * 12), right = left.slice();
  const p = editorDefaults(id);
  switch (id) {
    case 'rain': new RainLayer(rate, random).render(left, right, p); break;
    case 'fire': new FireVoice(rate, random).render(left, right, p); break;
    case 'fan': new FanVoice(rate, random).render(left, right, p.speed, p.hum, p.airflow, p.size); break;
    case 'airplane': new AirplaneVoice(rate, random).render(left, right, p.altitude, p.cabin, p.turbulence); break;
  }
  return -.691 + 10 * Math.log10((power(left) + power(right)) * defaultVolumeFor(id) ** 2);
}

it('keeps Rain, Fire, Fan and Airplane within 3 LU at their starting volumes before effects', () => {
  const ids = ['rain', 'fire', 'fan', 'airplane'];
  const levels = ids.map(level);
  const details = ids.map((id, i) => id + ' ' + levels[i].toFixed(2)).join(', ');
  expect(Math.max(...levels) - Math.min(...levels), details).toBeLessThan(3);
});
