import type { Preset } from '../types';
import { BUILTIN_PRESETS, releasableSounds } from '../data';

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
  'starfall': '#01152d', 'snowfall': '#17283b', 'desert-moon': '#27192b',
  'night-train': '#021d3e', 'hidden-falls': '#142223', 'fan-rain': '#1e1c2b',
  'rainfall': '#102a32', 'distant-storm': '#090f21', 'windy-forest': '#11181c',
  'fireside': '#090f21', 'ocean-night': '#020f22', 'deep-rest': '#030f29',
  'alt-northern-lights': '#021329', 'alt-rainfall': '#141d31', 'alt-ocean-night': '#0a2547',
  'alt-snowfall': '#07172e', 'alt-starfall': '#020f23',
  'cover-windmill': '#0d1b31', 'cover-greenhouse': '#031429',
  'cover-viaduct': '#0d1f38', 'cover-lagoon': '#081c34',
  'cover-library': '#0f151f', 'cover-watermill': '#202032',
  'cover-ice': '#092943', 'cover-courtyard': '#182033',
  'underwater': '#133b4d', 'curled-up': '#0d2640', 'evening-porch': '#0e121e',
  'sound-fire': '#071424', 'sound-fan': '#12223a', 'sound-thunder': '#222641',
  'sound-forest': '#0c2336', 'sound-ocean': '#02152a', 'sound-wind': '#011834',
  'sound-underwater': '#0b3644', 'sound-stream': '#051824', 'sound-white-noise': '#07172e',
  'sound-pink-noise': '#262e5b', 'sound-brown-noise': '#1d1e40', 'sound-airplane': '#091c43',
  'sound-train': '#0c1e33', 'sound-chimes': '#293125', 'sound-clock': '#1d1523',
  'sound-shower': '#0f2636', 'sound-rain': '#0a2634',
  'sound-waterfall': '#0d1b2b', 'sound-traffic': '#1a294c',
  'sound-leaves': '#101d32', 'sound-dryer': '#211c22', 'sound-vinyl': '#251622',
  'sound-tent': '#0c1a29', 'sound-drive': '#141a35', 'sound-typing': '#25191c',
  'sound-boat': '#0b1e31', 'sound-pencil': '#281b1a',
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

// Additional mix covers.
export const MIX_COVERS: Artwork[] = [
  painting('cover-windmill', 'Windmill'),
  painting('cover-greenhouse', 'Glasshouse'),
  painting('cover-viaduct', 'Stone Arches'),
  painting('cover-lagoon', 'Blue Lagoon'),
  painting('cover-library', 'Lamplight'),
  painting('cover-watermill', 'Autumn Mill'),
  painting('cover-ice', 'Ice Cavern'),
  painting('cover-courtyard', 'Courtyard'),
  painting('cover-campsite', 'Campsite', 'sound-tent'),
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

// One painting per released sound, shared by its tile, player and mix picker.
// The cover- prefix keeps these IDs compatible with saved mixes and sessions.
export const SOUND_ART = releasableSounds(false).map(({ id, name }) =>
  painting(`cover-sound-${id}`, name, `sound-${id}`));

const byId = new Map<string, Artwork>(
  [...SCENES, ...MIX_COVERS, ...ALTERNATE_ART, ...SOUND_ART].map(a => [a.id, a]),
);

/** Restore a chosen cover, with a sound-based fallback for older mixes. */
export function artworkFor(artworkId?: string, lead?: string): Artwork {
  return byId.get(artworkId ?? '') ?? byId.get(`cover-sound-${lead}`) ?? SCENES[0];
}
