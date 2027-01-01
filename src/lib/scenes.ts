import type { Preset } from '../types';
import { BUILTIN_PRESETS } from '../data';

/** Full-bleed art is bundled for offline and native listening. */
export interface Artwork {
  id: string;
  name: string;
  theme: string;
  cover: string;
  /** Opaque square for system media controls, including circular masks. */
  album: string;
  thumbnail: string;
  portrait: string;
  bedside?: string;
  /** Original playable scene for alternate versions of its painting. */
  sceneId?: string;
}

export interface Scene extends Artwork {
  preset: Preset;
  mood: string;
}

const moods: Record<string, string> = {
  'builtin-starfall': 'Pink noise · Chimes · Alpine air',
  'builtin-snowfall': 'Slow stream · Hearth · Pines',
  'builtin-desert-moon': 'Soft wind · Warm pink noise',
  'builtin-night-train': 'Rhythmic rails · Rain on glass',
  'builtin-hidden-falls': 'Rushing creek · Forest canopy',
  'builtin-moonlit-lake': 'Soft waves · Pines · Night breeze',
  'builtin-fan-rain': 'Whirring fan · Rain on glass',
  'builtin-rainfall': 'Steady rain on a garden roof',
  'builtin-distant-storm': 'Distant thunder · Steady rain · Wind',
  'builtin-windy-forest': 'Rustling pines · Mountain air',
  'builtin-fireside': 'Crackling logs · Soft breeze',
  'builtin-ocean-night': 'Rolling waves · Coastal wind',
  'builtin-deep-rest': 'Deep brown noise · Soft wind',
  'builtin-underwater': 'Muted currents below the surface',
  'builtin-curled-up': 'Light rain · Ticking clock',
  'builtin-evening-porch': 'Wind chimes · Night breeze',
};

// Dark colours based on the top edge of the framed paintings. Browser chrome
// changes only when the selected scene settles, never during a drag.
const sky: Record<string, string> = {
  'starfall': '#050e20', 'snowfall': '#17283b', 'desert-moon': '#27192b',
  'night-train': '#020f23', 'hidden-falls': '#142223', 'fan-rain': '#111c32',
  'rainfall': '#152926', 'distant-storm': '#090f21', 'windy-forest': '#11181c',
  'fireside': '#090f21', 'ocean-night': '#020f22', 'deep-rest': '#030f29',
  'alt-northern-lights': '#021329', 'alt-rainfall': '#141d31', 'alt-ocean-night': '#020e1f',
  'alt-snowfall': '#07172e', 'alt-starfall': '#020f23',
  'cover-windmill': '#0d1b31', 'cover-greenhouse': '#031429',
  'cover-viaduct': '#0d1f38', 'cover-lagoon': '#081c34',
  'cover-library': '#080d13', 'cover-watermill': '#28151a',
  'cover-ice': '#092943', 'cover-courtyard': '#1c2022',
  'underwater': '#133b4d', 'curled-up': '#0c1a2b', 'evening-porch': '#0d0d16',
};

// Vite fingerprints each size independently. The previous worker may still
// control a returning visitor's first navigation into a newer release.
const art = import.meta.glob<string>('../art/*.webp', { eager: true, query: '?url', import: 'default' });
export const portraitMedia = '(max-width: 920px) and (orientation: portrait)';

function painting(id: string, name: string, slug = id): Artwork {
  return {
    id, name,
    theme: sky[slug] ?? '#091322',
    cover: art[`../art/${slug}.webp`],
    album: art[`../art/${slug}-album.webp`],
    thumbnail: art[`../art/${slug}-sm.webp`],
    portrait: art[`../art/${slug}-phone.webp`],
    bedside: art[`../art/${slug}-bedside.webp`],
  };
}

// Additional mix covers. Some also illustrate individual sounds.
export const MIX_COVERS: Artwork[] = [
  painting('cover-windmill', 'Windmill'),
  painting('cover-greenhouse', 'Glasshouse'),
  painting('cover-viaduct', 'Stone Arches'),
  painting('cover-lagoon', 'Blue Lagoon'),
  painting('cover-library', 'Lamplight'),
  painting('cover-watermill', 'Autumn Mill'),
  painting('cover-ice', 'Ice Cavern'),
  painting('cover-courtyard', 'Courtyard'),
];

export const SCENES: Scene[] = BUILTIN_PRESETS.map(preset => {
  // The lake's original id is stored in local favourites and paused mixes.
  const slug = preset.id === 'builtin-moonlit-lake' ? 'northern-lights' : preset.id.slice(8);
  return { ...painting(preset.id, preset.name, slug), preset, mood: moods[preset.id] };
});

// These are alternative illustrations of the same scenes, never new presets.
export const ALTERNATE_ART = [
  { ...painting('alt-northern-lights', 'Northern Lights'), sceneId: 'builtin-moonlit-lake' },
  { ...painting('alt-rainfall', 'Rainfall'), sceneId: 'builtin-rainfall' },
  { ...painting('alt-snowfall', 'Snowfall'), sceneId: 'builtin-snowfall' },
  { ...painting('alt-starfall', 'Starfall'), sceneId: 'builtin-starfall' },
  { ...painting('alt-ocean-night', 'Ocean Night'), sceneId: 'builtin-ocean-night' },
];

export type SceneArt = Partial<Record<string, Artwork>>;

/** Sound ids active in a preset, in library order. */
export function presetSoundIds(preset: Preset): string[] {
  return Object.entries(preset.state)
    .filter(([, s]) => s.enabled)
    .map(([id]) => id);
}

// The sound tile and the player share one painting unless a saved mix
// explicitly picks its own cover. These are artwork ids, not audio presets.
const setting: Record<string, string> = {
  rain: 'builtin-rainfall', fire: 'builtin-fireside', thunder: 'builtin-distant-storm',
  forest: 'builtin-windy-forest', fan: 'builtin-fan-rain', stream: 'builtin-hidden-falls',
  shower: 'cover-greenhouse', underwater: 'builtin-underwater', ocean: 'builtin-ocean-night',
  chimes: 'builtin-evening-porch', clock: 'builtin-curled-up', train: 'builtin-night-train',
  wind: 'cover-windmill', airplane: 'builtin-starfall', 'brown-noise': 'builtin-deep-rest',
  'white-noise': 'cover-ice', 'pink-noise': 'builtin-desert-moon',
};
const byId = new Map<string, Artwork>([...SCENES, ...MIX_COVERS, ...ALTERNATE_ART].map(a => [a.id, a]));

/** Restore a chosen cover, with a sound-based fallback for older mixes. */
export function artworkFor(artworkId?: string, lead?: string): Artwork {
  return byId.get(artworkId ?? '') ?? byId.get(setting[lead ?? '']) ?? SCENES[0];
}
