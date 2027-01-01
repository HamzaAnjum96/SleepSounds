import { describe, it, expect } from 'vitest';
import { migrateSavedMixes, migrateSession } from '../src/storage/migrations';

const ids = new Set(['rain']);
const state = { rain: { enabled: true, volume: .3 } };

describe('saved artwork', () => {
  it.each(['builtin-rainfall', 'cover-viaduct', 'alt-northern-lights', 'cover-sound-rain', 'cover-sound-pink-noise'])(
    'preserves artwork %s independently of a named mix ID', (artworkId) => {
      const snapshot = { state, artworkId, masterVolume: .44 };
      const [mix] = migrateSavedMixes([{ ...snapshot, name: 'Rainy night', id: 'mix-1' }], ids);
      expect(mix).toMatchObject({ ...snapshot, id: 'mix-1' });
      expect(migrateSession({ ...snapshot, mixId: mix.id }, ids)).toEqual({ ...snapshot, mixId: 'mix-1' });
    },
  );

  it('preserves old and malformed records without accepting image URLs', () => {
    for (const artworkId of [null, undefined, { id: 'builtin-rainfall' }, 4, 'https://example.org/photo.jpg', 'builtin-../outside', 'cover-../outside', 'alt-image.png']) {
      const [mix] = migrateSavedMixes([{ state, artworkId }], ids);
      expect(mix.artworkId).toBeUndefined();
      expect(mix.state).toEqual(state);
      const session = migrateSession({ state, artworkId }, ids);
      expect(session?.artworkId).toBeUndefined();
      expect(session?.state).toEqual(state);
    }
  });
});
