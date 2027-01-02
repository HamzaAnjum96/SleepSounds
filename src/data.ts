import ambientModule from './audio/ambient.worklet.ts?worker&url';
import fireModule from './audio/fire.worklet.ts?worker&url';
import noiseModule from './audio/noise.worklet.ts?worker&url';
import rainModule from './audio/rain.worklet.ts?worker&url';
import type { Preset, Sound, SoundQuality, SoundSource, SoundState } from './types';
import { SOUND_EDITOR_MODELS } from './components/soundEditorDefs';

// The procedural WAV generators are a sizeable DSP module that's only needed
// when a sound is first played (or retuned), never at page load — so it's
// code-split and imported on demand. The promise memoizes the one fetch.
let generatorsPromise: Promise<typeof import('./audio/generators')> | null = null;
const loadGenerators = () => (generatorsPromise ??= import('./audio/generators'));

// Rendering runs in a Web Worker: a 32 s render is a synchronous 100 ms–3 s
// DSP block (device-dependent), which on the main thread froze the whole UI
// on a sound's first play and on every variant/slider retune. The worker
// mints the blob URL in the same origin's blob store, so only the URL string
// crosses back. If the worker can't start (no Worker in the environment, CSP,
// test runners), rendering falls back to the main thread — same code, same
// deterministic output, just the old jank.
interface PendingRender {
  resolve: (url: string | null) => void;
  reject: (err: unknown) => void;
}
let genWorker: Worker | null = null;
let genWorkerBroken = false;
let renderSeq = 0;
const pendingRenders = new Map<number, PendingRender>();

function getGenWorker(): Worker | null {
  if (genWorkerBroken) return null;
  if (genWorker) return genWorker;
  try {
    genWorker = new Worker(new URL('./audio/genWorker.ts', import.meta.url), { type: 'module' });
  } catch {
    genWorkerBroken = true;
    return null;
  }
  genWorker.onmessage = (e: MessageEvent<{ seq: number; url?: string | null; error?: string }>) => {
    const pending = pendingRenders.get(e.data.seq);
    if (!pending) return;
    pendingRenders.delete(e.data.seq);
    if (e.data.error !== undefined) pending.reject(new Error(e.data.error));
    else pending.resolve(e.data.url ?? null);
  };
  genWorker.onerror = () => {
    // Worker infrastructure failed (script didn't load, crashed): mark it
    // broken so future renders go main-thread, and let the in-flight ones
    // reject into the same fallback.
    genWorkerBroken = true;
    const stranded = [...pendingRenders.values()];
    pendingRenders.clear();
    genWorker?.terminate();
    genWorker = null;
    for (const p of stranded) p.reject(new Error('generator worker failed'));
  };
  return genWorker;
}

function renderInWorker(id: string, params: Record<string, number>): Promise<string | null> | null {
  const worker = getGenWorker();
  if (!worker) return null;
  return new Promise<string | null>((resolve, reject) => {
    const seq = renderSeq++;
    pendingRenders.set(seq, { resolve, reject });
    worker.postMessage({ seq, soundId: id, params });
  });
}

/** Render a sound's WAV loop — in the worker when available, else inline. */
export async function generateSoundWav(
  id: string,
  params: Record<string, number>,
): Promise<string | null> {
  const viaWorker = renderInWorker(id, params);
  if (viaWorker) {
    try {
      return await viaWorker;
    } catch (err) {
      // Generator errors are deterministic — the fallback would throw the
      // same way — but worker-infrastructure failures deserve the retry.
      if (!genWorkerBroken) throw err;
    }
  }
  return (await loadGenerators()).regenerateSound(id, params);
}

// ── Sound library ──────────────────────────────────────────────────────────

/** A sound's editor defaults — the slider values it plays with when a preset
 *  doesn't override them, so what plays always matches what the editor shows. */
export function editorDefaults(soundId: string): Record<string, number> {
  return Object.fromEntries(
    (SOUND_EDITOR_MODELS[soundId]?.groups ?? [])
      .flatMap((group) => group.params)
      .map((param) => [param.key, param.def]),
  );
}

/** Lazily render (and memoize) a sound's default WAV loop — synthesized on
 *  first use, never at page load, and seeded so it's identical every time. The
 *  promise is cached on success; a failure clears it so a later play can retry. */
function lazyWav(id: string): () => Promise<string> {
  let pending: Promise<string> | null = null;
  return () => {
    if (!pending) {
      // Render with the sound's editor defaults so the single source of truth for
      // a default WAV is its editor `def`s (which match the generator's internal
      // defaults today) — change a default once, in soundEditorDefs, and both the
      // played loop and the slider agree.
      pending = generateSoundWav(id, editorDefaults(id)).then((url) => {
        if (url == null) throw new Error(`no WAV generator for sound "${id}"`);
        return url;
      });
      pending.catch(() => { pending = null; });
    }
    return pending;
  };
}

interface SoundMeta { tags?: string[]; quality?: SoundQuality }

function wavSound(id: string, name: string, category: string, meta: SoundMeta = {}): Sound {
  return {
    id, name, category,
    source: { mode: 'wav', make: lazyWav(id) },
    tags: meta.tags ?? [],
    quality: meta.quality ?? 'good',
  };
}

/** A live AudioWorklet sound, with its procedural WAV loop as the fallback. */
function workletSound(id: string, name: string, category: string, module: string, processor: string, meta: SoundMeta = {}): Sound {
  const source: SoundSource = { mode: 'worklet', module, processor, params: editorDefaults(id), fallback: lazyWav(id) };
  return { id, name, category, source, tags: meta.tags ?? [], quality: meta.quality ?? 'good' };
}

// Ordered by build maturity — how many tuning passes each synth has survived —
// so the grid leads with the most convincing sounds. Rain and fire are the
// flagship worklets; fan / birdsong / insects are long-settled; then the rest,
// newest builds last. The hidden (pulled) sounds close the list.
export const SOUND_LIBRARY: Sound[] = [
  workletSound('rain',      'Rain',          'Water',    rainModule,               'rain-gen'),
  workletSound('fire',      'Fire',          'Fire',     fireModule,               'fire-synth'),
  workletSound('fan',       'Fan',           'Air',      ambientModule,            'fan'),
  workletSound('birdsong',  'Birdsong',      'Wildlife', 'birdsong.worklet.js',    'birdsong-synth'),
  wavSound('night',         'Night Insects', 'Wildlife'),
  workletSound('thunder',   'Thunder',       'Air',      ambientModule,            'thunder'),
  workletSound('forest',    'Windy Forest',  'Earth',    ambientModule,            'forest'),
  workletSound('ocean', 'Ocean', 'Water', ambientModule, 'ocean'),
  workletSound('wind', 'Wind', 'Air', ambientModule, 'wind'),
  workletSound('underwater', 'Underwater', 'Water', ambientModule, 'underwater'),
  workletSound('white-noise', 'White Noise', 'Noise', noiseModule, 'white-noise'),
  workletSound('pink-noise', 'Pink Noise', 'Noise', noiseModule, 'pink-noise'),
  workletSound('brown-noise', 'Brown Noise', 'Noise', noiseModule, 'brown-noise'),
  workletSound('train',     'Train',         'Urban',    ambientModule,            'train'),
  workletSound('airplane',  'Airplane',      'Urban',    ambientModule,            'airplane'),
  wavSound('heartbeat',     'Heartbeat',     'Cozy'),
  wavSound('purr',          'Cat Purr',      'Wildlife'),
  workletSound('chimes',    'Wind Chimes',   'Cozy',     ambientModule,            'chimes'),
  workletSound('clock',     'Ticking Clock', 'Cozy',     ambientModule,            'clock'),
  workletSound('stream', 'Stream', 'Water', ambientModule, 'stream'),
  workletSound('shower', 'Shower', 'Water', ambientModule, 'shower'),
  workletSound('waterfall', 'Waterfall', 'Water', ambientModule, 'waterfall'),
  workletSound('traffic', 'Distant Traffic', 'Urban', ambientModule, 'traffic'),
  workletSound('leaves', 'Rustling Leaves', 'Earth', ambientModule, 'leaves'),
  workletSound('dryer', 'Tumble Dryer', 'Cozy', ambientModule, 'dryer'),
  workletSound('vinyl', 'Vinyl Crackle', 'Cozy', ambientModule, 'vinyl'),
  workletSound('drive', 'Night Drive', 'Urban', ambientModule, 'drive'),
  workletSound('typing', 'Soft Typing', 'Cozy', ambientModule, 'typing'),
  workletSound('boat', 'Wooden Boat', 'Water', ambientModule, 'boat'),
  workletSound('pencil', 'Pencil Writing', 'Cozy', ambientModule, 'pencil'),
];

/** Ids whose audio is a live worklet (params apply instantly, and persist on the
 *  node across plays — so they must be re-asserted when context changes). */
export const WORKLET_SOUND_IDS = new Set(
  SOUND_LIBRARY.filter((s) => s.source.mode === 'worklet').map((s) => s.id),
);

/** Finished sounds pulled from the library for now. Unlike `experimental`, these
 *  are always hidden (the feature flag doesn't reveal them) — delete an id to
 *  bring a sound back into the lineup. Their generators and editors stay intact,
 *  so saved mixes or presets that reference them still play. */
export const HIDDEN_SOUND_IDS = new Set(['birdsong', 'night', 'purr', 'heartbeat']);

/** The library minus hidden sounds, and minus unfinished (experimental) ones
 *  unless the experimentalSounds feature flag is on. `includeHidden` (dev
 *  mode's moon toggle) brings the pulled sounds back for auditioning. */
export function releasableSounds(includeExperimental: boolean, includeHidden = false): Sound[] {
  return SOUND_LIBRARY.filter(
    (s) =>
      (includeHidden || !HIDDEN_SOUND_IDS.has(s.id)) &&
      (includeExperimental || s.quality !== 'experimental'),
  );
}

// Filter order: the elemental families people reach for first (water, fire,
// wind, wildlife), then the indoor/textural ones.
export const CATEGORIES = ['All', 'Water', 'Fire', 'Air', 'Wildlife', 'Cozy', 'Earth', 'Noise', 'Urban'] as const;
export type Category = typeof CATEGORIES[number];

// Match new layers to Rain at about −38 LUFS through the sleep-safe mixer.
// Use whole slider steps. Changing generator gain would also change saved mixes.
const DEFAULT_VOLUME: Record<string, number> = {
  rain: .50, fire: .41, fan: .06, thunder: .36, forest: .16, ocean: .14,
  wind: .08, underwater: .13, 'white-noise': .05, 'pink-noise': .07,
  'brown-noise': .09, train: .08, airplane: .06, chimes: .14, clock: .21,
  stream: .07, shower: .10, waterfall: .08, traffic: .14, leaves: .09,
  dryer: .16, vinyl: .19, drive: .17, typing: .21, boat: .15, pencil: .14,
  birdsong: .34,
};
export const defaultVolumeFor = (id: string): number => DEFAULT_VOLUME[id] ?? 0.5;

// ── Built-in presets ───────────────────────────────────────────────────────

/** An active layer in a built-in preset: id, volume, and optional editor
 *  tuning (slider overrides) so a scene can shape a sound, not just set its
 *  level — e.g. an even shower behind the fan in "Fan & Rain". */
type ActiveLayer = [string, number] | [string, number, Record<string, number>];

function builtinState(active: ActiveLayer[]): Record<string, SoundState> {
  const result: Record<string, SoundState> = {};
  for (const s of SOUND_LIBRARY) result[s.id] = { enabled: false, volume: defaultVolumeFor(s.id) };
  for (const [id, vol, tuning] of active) {
    result[id] = tuning
      ? { enabled: true, volume: vol, tuning }
      : { enabled: true, volume: vol };
  }
  return result;
}

// Share tunings with the editor so the selected character stays in sync.
function character(id: string, name: string) {
  const variant = SOUND_EDITOR_MODELS[id].variants?.find(v => v.name === name);
  if (!variant) throw new Error(`No ${name} variant for ${id}`);
  return { ...variant.values };
}

// Balance the lead and its background by ear and by dry, fader-weighted
// loudness. The mixer applies its EQ and masking adjustments afterwards.
export const BUILTIN_PRESETS: Preset[] = [
  { id: 'builtin-moonlit-lake', name: 'Northern Lights', createdAt: '', masterVolume: 0.75,
    state: builtinState([['ocean', 0.46, { waveSize: 0.10, foam: 0.18, depth: 0.30 }], ['forest', 0.24], ['wind', 0.18, character('wind', 'Night Breeze')]]) },
  { id: 'builtin-starfall', name: 'Starfall', createdAt: '', masterVolume: 0.72,
    state: builtinState([['pink-noise', 0.29, { warmth: 0.74, focus: 0.3, air: 0.12 }], ['chimes', 0.24], ['wind', 0.17, { gusts: 0.17, whistle: 0.03, tone: 0.3 }]]) },
  { id: 'builtin-snowfall', name: 'Snowfall', createdAt: '', masterVolume: 0.75,
    state: builtinState([['stream', 0.22, { flow: 0.43, sparkle: 0.06, depth: 0.78 }], ['fire', 0.44, character('fire', 'Hearth')], ['forest', 0.24]]) },
  { id: 'builtin-rainfall', name: 'Rainfall', createdAt: '', masterVolume: 0.8, state: builtinState([['rain', 0.62, character('rain', 'On a Roof')]]) },
  { id: 'builtin-night-train', name: 'Night Train', createdAt: '', masterVolume: 0.76,
    state: builtinState([['train', 0.34]]) },
  { id: 'builtin-desert-moon', name: 'Desert Moon', createdAt: '', masterVolume: 0.72,
    state: builtinState([['wind', 0.42, { gusts: 0.3, whistle: 0.04, tone: 0.3 }], ['pink-noise', 0.19, { warmth: 0.88, focus: 0.25, air: 0.10 }]]) },
  { id: 'builtin-hidden-falls', name: 'Hidden Falls', createdAt: '', masterVolume: 0.76,
    state: builtinState([['stream', 0.25, { flow: 0.78, sparkle: 0.36, depth: 0.62 }], ['forest', 0.32]]) },
  { id: 'builtin-fireside', name: 'Fireside', createdAt: '', masterVolume: 0.8, state: builtinState([['fire', 0.74, character('fire', 'Hearth')], ['wind', 0.09, character('wind', 'Night Breeze')]]) },
  { id: 'builtin-ocean-night', name: 'Ocean Night', createdAt: '', masterVolume: 0.78, state: builtinState([['ocean', 0.55], ['wind', 0.18]]) },
  { id: 'builtin-windy-forest', name: 'Windy Forest', createdAt: '', masterVolume: 0.8, state: builtinState([['forest', 0.60], ['wind', 0.22]]) },
  { id: 'builtin-distant-storm', name: 'Distant Storm', createdAt: '', masterVolume: 0.78, state: builtinState([['thunder', 0.62], ['rain', 0.68], ['wind', 0.16]]) },
  { id: 'builtin-curled-up', name: 'Window Seat', createdAt: '', masterVolume: 0.75, state: builtinState([['clock', 0.20], ['rain', 0.78, character('rain', 'Drizzle')]]) },
  { id: 'builtin-deep-rest', name: 'Deep Rest', createdAt: '', masterVolume: 0.7, state: builtinState([['brown-noise', 0.50], ['wind', 0.15]]) },
  // A low fan about 4 dB in front of an even shower. Single drops stay
  // under the wash, because a tap on one side is what wakes a light sleeper.
  { id: 'builtin-fan-rain', name: 'Fan & Rain', createdAt: '', masterVolume: 0.8,
    state: builtinState([
      ['fan', 0.25, { speed: 0.06, hum: 0.62, airflow: 0.12, size: 0.32 }],
      ['rain', 0.63, { softness: 0.84, intensity: 0.80, heaviness: 0.12, surface: 0.55, bed: 0.90, drops: 0.05, movement: 0.30, space: 0.40 }],
    ]) },
  { id: 'builtin-underwater', name: 'Underwater', createdAt: '', masterVolume: 0.75, state: builtinState([['underwater', 0.60]]) },
  { id: 'builtin-evening-porch', name: 'Evening Porch', createdAt: '', masterVolume: 0.78, state: builtinState([['chimes', 0.52], ['wind', 0.24, character('wind', 'Night Breeze')]]) },
];
