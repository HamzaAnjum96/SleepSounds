import type { Preset } from '../types';
import { BUILTIN_PRESETS } from '../data';

/** Full-bleed art is bundled for offline and native listening. */
export interface Scene {
  preset: Preset;
  mood: string;
  theme: string;
  cover: string;
  thumbnail: string;
  portrait: string;
  bedside?: string;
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

// Dark samples from the upper sky of each painting. Mobile browser chrome
// changes only when the selected scene settles, never during a drag.
const sky: Record<string, string> = {
  'starfall': '#18142e', 'snowfall': '#152439', 'desert-moon': '#27192b',
  'night-train': '#171c2d', 'hidden-falls': '#0b2028', 'fan-rain': '#191d2b',
  'rainfall': '#0d202d', 'distant-storm': '#191931', 'windy-forest': '#0c2023',
  'fireside': '#28191b', 'ocean-night': '#0b1a30', 'deep-rest': '#10112a',
  'underwater': '#052431', 'curled-up': '#201b2a', 'evening-porch': '#21182e',
};

// Vite fingerprints each size independently. The previous worker may still
// control a returning visitor's first navigation into a newer release.
const art = import.meta.glob<string>('../art/*.webp', { eager: true, query: '?url', import: 'default' });
export const portraitMedia = '(max-width: 920px) and (orientation: portrait)';

export const SCENES: Scene[] = BUILTIN_PRESETS.map(preset => {
  // The lake's original id is stored in local favourites and paused mixes.
  const slug = preset.id === 'builtin-moonlit-lake' ? 'northern-lights' : preset.id.slice(8);
  return {
    preset,
    mood: moods[preset.id],
    theme: sky[slug] ?? '#091322',
    cover: art[`../art/${slug}.webp`],
    thumbnail: art[`../art/${slug}-sm.webp`],
    portrait: art[`../art/${slug}-phone.webp`],
    bedside: art[`../art/${slug}-bedside.webp`],
  };
});

/** Sound ids active in a preset, in library order. */
export function presetSoundIds(preset: Preset): string[] {
  return Object.entries(preset.state)
    .filter(([, s]) => s.enabled)
    .map(([id]) => id);
}

const setting: Record<string, string> = {
  rain: 'rainfall', fire: 'fireside', thunder: 'distant-storm', forest: 'windy-forest',
  fan: 'fan-rain', stream: 'hidden-falls', shower: 'rainfall', underwater: 'underwater',
  ocean: 'ocean-night', chimes: 'evening-porch', clock: 'curled-up', train: 'night-train',
  wind: 'desert-moon', 'brown-noise': 'deep-rest', 'white-noise': 'deep-rest', 'pink-noise': 'desert-moon',
};

/** Restore an explicit scene, with a sound-based fallback for older mixes. */
export function artworkFor(artworkId?: string, lead?: string) {
  return SCENES.find(s => s.preset.id === artworkId)
    ?? SCENES.find(s => s.preset.id === 'builtin-' + setting[lead ?? ''])
    ?? SCENES[0];
}
