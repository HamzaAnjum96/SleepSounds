import { AirplaneVoice } from './airplane';
import { BoatVoice } from './boat';
import { ChimesVoice } from './chimes';
import { ClockVoice } from './clock';
import { DriveVoice } from './drive';
import { DryerVoice } from './dryer';
import { FanVoice } from './fan';
import { ForestVoice } from './forest';
import { LeavesVoice } from './leaves';
import { OceanVoice } from './ocean';
import { PencilVoice } from './pencil';
import { ShowerVoice } from './shower';
import { StreamVoice } from './stream';
import { ThunderVoice } from './thunder';
import { TrafficVoice } from './traffic';
import { TrainVoice } from './train';
import { TypingVoice } from './typing';
import { UnderwaterVoice } from './underwater';
import { VinylVoice } from './vinyl';
import { WaterfallVoice } from './waterfall';
import { WindVoice } from './wind';

// Both playback paths use the same order and units. Editor defaults are
// checked in tests so the worklet needn't import the UI's preset catalog.
export const ambient = {
  ocean: { Voice: OceanVoice, keys: ['waveSize', 'foam', 'depth'], defaults: [.4, .28, .58] },
  stream: { Voice: StreamVoice, keys: ['flow', 'sparkle', 'depth'], defaults: [.46, .22, .5] },
  wind: { Voice: WindVoice, keys: ['gusts', 'whistle', 'tone'], defaults: [.35, .08, .4] },
  underwater: { Voice: UnderwaterVoice, keys: ['depth', 'bubbles', 'current'], defaults: [.6, .4, .5] },
  shower: { Voice: ShowerVoice, keys: ['pressure', 'steam', 'room'], defaults: [.6, .3, .5] },
  waterfall: { Voice: WaterfallVoice, keys: ['flow', 'spray', 'depth'], defaults: [.55, .38, .54] },
  traffic: { Voice: TrafficVoice, keys: ['density', 'distance', 'tyres'], defaults: [.5, .65, .4] },
  leaves: { Voice: LeavesVoice, keys: ['breeze', 'flutter', 'crispness'], defaults: [.45, .5, .32] },
  dryer: { Voice: DryerVoice, keys: ['speed', 'tumble', 'air'], defaults: [.5, .45, .4] },
  vinyl: { Voice: VinylVoice, keys: ['crackle', 'hiss', 'rumble'], defaults: [.48, .4, .52] },
  drive: { Voice: DriveVoice, keys: ['engine', 'road', 'wind'], defaults: [.45, .5, .4] },
  typing: { Voice: TypingVoice, keys: ['speed', 'taps', 'thud'], defaults: [.46, .42, .5] },
  boat: { Voice: BoatVoice, keys: ['water', 'wood', 'rope'], defaults: [.58, .2, .12] },
  pencil: { Voice: PencilVoice, keys: ['pace', 'grain', 'pressure'], defaults: [.45, .5, .4] },
  forest: { Voice: ForestVoice, keys: ['leaves', 'twigs', 'breeze'], defaults: [.52, .12, .34] },
  thunder: { Voice: ThunderVoice, keys: ['stormIntensity', 'rumble', 'distance'], defaults: [.18, .6, .72] },
  fan: { Voice: FanVoice, keys: ['speed', 'hum', 'airflow', 'size'], defaults: [.08, .5, .38, .18] },
  airplane: { Voice: AirplaneVoice, keys: ['altitude', 'cabin', 'turbulence'], defaults: [.5, .6, .3] },
  train: { Voice: TrainVoice, keys: ['speed', 'rumble', 'clatter'], defaults: [.5, .5, .35] },
  chimes: { Voice: ChimesVoice, keys: ['activity', 'tone', 'sustain'], defaults: [.42, .45, .5] },
  clock: { Voice: ClockVoice, keys: ['pace', 'contrast', 'brightness'], defaults: [.5, .5, .5] },
} as const;
export type AmbientId = keyof typeof ambient;
