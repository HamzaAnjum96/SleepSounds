import { defaultVolumeFor, editorDefaults } from '../data';
import { SOUND_EDITOR_MODELS } from '../components/soundEditorDefs';
import type { Preset, SoundState } from '../types';

// Migrations: turn whatever is in localStorage (possibly from an older build,
// possibly corrupt) into clean, current-shape data. They never throw and never
// trust the input — the app must start even if storage is garbage.

const clamp01 = (v: unknown, fallback = 0.5): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : fallback;

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** Keep only finite-number slider values; param ranges vary per sound, so
 *  these aren't clamped to 0..1. Returns undefined when nothing survives. */
function sanitizeTuning(raw: unknown): Record<string, number> | undefined {
  if (!isObject(raw)) return undefined;
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (typeof v === 'number' && Number.isFinite(v)) out[k] = v;
  }
  return Object.keys(out).length ? out : undefined;
}

// Saved mixes through 0.30 filled every unused slot, either with the old
// library default or with 50% when saved from a scene.
const oldLibraryLevels: Record<string, number> = {
  birdsong: .34, waterfall: .29, traffic: .36, leaves: .29, dryer: .38,
  vinyl: .38, drive: .39, typing: .35, boat: .29, pencil: .32,
};

/** Build a full sound-state map, taking only known ids and clamped volumes from
 *  `raw`; everything else defaults to disabled. */
function migrateState(raw: unknown, validIds: Set<string>, legacyMix = false): { state: Record<string, SoundState>; enabledCount: number } {
  const state: Record<string, SoundState> = {};
  for (const id of validIds) state[id] = { enabled: false, volume: defaultVolumeFor(id) };
  let enabledCount = 0;
  if (isObject(raw)) {
    for (const [id, item] of Object.entries(raw)) {
      if (!validIds.has(id) || !isObject(item)) continue; // drop unknown sounds
      const enabled = Boolean(item.enabled);
      const tuning = sanitizeTuning(item.tuning);
      if (legacyMix && !enabled && !tuning && (item.volume === .5 || item.volume === oldLibraryLevels[id])) continue;
      const volume = clamp01(item.volume, defaultVolumeFor(id));
      state[id] = tuning ? { enabled, volume, tuning } : { enabled, volume };
      if (enabled) enabledCount++;
    }
  }
  // In 0.27 the tent was a separate layer. Fold its level and all three
  // settings into Rain, including sessions that played both surfaces.
  if (validIds.has('rain') && !validIds.has('tent') && isObject(raw) && isObject(raw.tent) && raw.tent.enabled) {
    const open = state.rain;
    const old = sanitizeTuning(raw.tent.tuning);
    const outside = open.enabled ? open.volume : 0;
    const tent = clamp01(raw.tent.volume);
    const total = outside ** 2 + tent ** 2;
    state.rain = {
      enabled: true,
      volume: Math.min(1, Math.sqrt(total)),
      tuning: {
        ...(open.enabled && open.tuning),
        canopy: total ? tent ** 2 / total : 1,
        outside: clamp01(old?.rain ?? .46),
        fabric: clamp01(old?.fabric ?? .48),
        patter: clamp01(old?.drops ?? .38),
      },
    };
    if (!open.enabled) enabledCount++;
  }
  return { state, enabledCount };
}

// Store only artwork identifiers. The UI resolves each against its own local
// catalogue, so retired IDs and old records fall back to the sound's artwork.
function migrateArtworkId(value: unknown): string | undefined {
  if (value === 'cover-sound-tent') return 'cover-campsite';
  return typeof value === 'string' && /^(?:builtin|cover|alt)-[a-z0-9-]+$/.test(value) ? value : undefined;
}

/** Normalise the saved-mixes list. Unknown sounds are dropped, volumes clamped,
 *  missing names become "Untitled Mix", missing ids/timestamps are filled. */
export function migrateSavedMixes(raw: unknown, validIds: Set<string>): Preset[] {
  if (!Array.isArray(raw)) return [];
  const out: Preset[] = [];
  for (const entry of raw) {
    if (!isObject(entry)) continue;
    const { state } = migrateState(entry.state, validIds, entry.volumeDefaults == null);
    const name = typeof entry.name === 'string' && entry.name.trim() ? entry.name : 'Untitled Mix';
    const id = typeof entry.id === 'string' && entry.id ? entry.id : safeId();
    const createdAt = typeof entry.createdAt === 'string' ? entry.createdAt : new Date(0).toISOString();
    const masterVolume = typeof entry.masterVolume === 'number' && Number.isFinite(entry.masterVolume)
      ? clamp01(entry.masterVolume)
      : undefined;
    out.push({ id, name, createdAt, state, masterVolume, artworkId: migrateArtworkId(entry.artworkId) });
  }
  return out;
}

/** Normalise the resume-your-night session. Returns null when nothing playable
 *  survives (no known, enabled sounds). */
export function migrateSession(
  raw: unknown,
  validIds: Set<string>,
): { state: Record<string, SoundState>; masterVolume: number; mixId?: string; artworkId?: string } | null {
  if (!isObject(raw)) return null;
  const { state, enabledCount } = migrateState(raw.state, validIds);
  if (enabledCount === 0) return null;
  const masterVolume = typeof raw.masterVolume === 'number' && Number.isFinite(raw.masterVolume)
    ? clamp01(raw.masterVolume)
    : 0.8;
  const mixId = typeof raw.mixId === 'string' ? raw.mixId : undefined;
  const artworkId = migrateArtworkId(raw.artworkId);
  // Night Train used to include window rain. Only replace the untouched
  // scene on resume. Keep hand edits as a separate mix with the same cover.
  if (mixId === 'builtin-night-train' && state.rain?.enabled) {
    const windowRain = SOUND_EDITOR_MODELS.rain.variants?.find(v => v.name === 'At a Window');
    const unchanged = (layer: SoundState, expected: Record<string, number>) =>
      Object.entries(layer.tuning ?? {}).every(([key, value]) => value === expected[key]);
    if (enabledCount === 2 && state.train?.enabled && state.train.volume === .34 && state.rain.volume === .54
      && unchanged(state.train, editorDefaults('train'))
      && unchanged(state.rain, { ...editorDefaults('rain'), ...windowRain?.values })) {
      state.rain = { enabled: false, volume: defaultVolumeFor('rain') };
    } else {
      return { state, masterVolume, artworkId: artworkId ?? mixId };
    }
  }
  return { state, masterVolume, mixId, artworkId };
}

/** A unique id that never throws: `crypto.randomUUID` is undefined in insecure
 *  contexts (plain http on a non-localhost host) and older browsers, so fall
 *  back to a timestamp+random id there rather than crash the caller. */
export function safeId(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return `mix-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  }
}
