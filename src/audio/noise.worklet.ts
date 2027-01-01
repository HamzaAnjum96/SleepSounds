import { controls, defaults, NoiseVoice } from './noise';
import { registerVoice } from './registerVoice';

for (const colour of ['white', 'pink', 'brown'] as const) {
  registerVoice(colour + '-noise', controls[colour], defaults[colour],
    (rate, random) => new NoiseVoice(colour, rate, random));
}
