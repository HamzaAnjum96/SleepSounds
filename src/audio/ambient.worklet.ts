import { ambient } from './ambient';
import { registerVoice } from './registerVoice';

for (const [id, { Voice, keys, defaults }] of Object.entries(ambient)) {
  registerVoice(id, keys, defaults, (rate, random) => new Voice(rate, random));
}
