import { describe, it, expect } from 'vitest';
import { BUILTIN_PRESETS, defaultVolumeFor, editorDefaults } from '../src/data';
import { SOUND_EDITOR_MODELS } from '../src/components/soundEditorDefs';
import { migrateSavedMixes, migrateSession } from '../src/storage/migrations';

const ids = new Set(['rain', 'fire', 'fan']);

describe('migrateSavedMixes', () => {
  it('returns [] for any non-array / garbage input', () => {
    for (const bad of [null, undefined, 42, 'nope', {}, true]) {
      expect(migrateSavedMixes(bad, ids)).toEqual([]);
    }
  });

  it('skips non-object entries', () => {
    expect(migrateSavedMixes([null, 5, 'x', []], ids)).toEqual([]);
  });

  it('rebuilds state with only known sounds and clamps volumes', () => {
    const [mix] = migrateSavedMixes([{
      id: 'a', name: 'Test', createdAt: 't',
      state: { rain: { enabled: true, volume: 9 }, bogus: { enabled: true, volume: 0.5 } },
      masterVolume: 0.7,
    }], ids);
    expect(Object.keys(mix.state).sort()).toEqual(['fan', 'fire', 'rain']); // only known
    expect(mix.state.rain).toEqual({ enabled: true, volume: 1 });            // clamped
    expect(mix.state).not.toHaveProperty('bogus');                          // dropped
    expect(mix.masterVolume).toBe(0.7);
  });

  it('fills missing id / name / createdAt and clamps master volume', () => {
    const [mix] = migrateSavedMixes([{ state: { fan: { enabled: true, volume: 0.3 } }, masterVolume: -2 }], ids);
    expect(mix.id).toBeTruthy();
    expect(mix.name).toBe('Untitled Mix');
    expect(typeof mix.createdAt).toBe('string');
    expect(mix.masterVolume).toBe(0);
  });

  it('leaves masterVolume undefined when absent', () => {
    const [mix] = migrateSavedMixes([{ id: 'b', name: 'X', createdAt: 't', state: {} }], ids);
    expect(mix.masterVolume).toBeUndefined();
  });
});

describe('migrateSession', () => {
  it('returns null for garbage or empty sessions', () => {
    for (const bad of [null, 'x', 42, {}, { state: {} }, { state: { rain: { enabled: false } } }]) {
      expect(migrateSession(bad, ids)).toBeNull();
    }
  });

  it('drops unknown sounds, and is null if nothing enabled survives', () => {
    expect(migrateSession({ state: { ghost: { enabled: true, volume: 0.5 } } }, ids)).toBeNull();
  });

  it('keeps enabled known sounds, clamps volumes, defaults master to 0.8', () => {
    const s = migrateSession({ state: { rain: { enabled: true, volume: 5 } } }, ids);
    expect(s).not.toBeNull();
    expect(s!.state.rain).toEqual({ enabled: true, volume: 1 });
    expect(s!.masterVolume).toBe(0.8);
  });

  it('clamps an out-of-range master volume', () => {
    const s = migrateSession({ state: { fire: { enabled: true, volume: 0.5 } }, masterVolume: 9 }, ids);
    expect(s!.masterVolume).toBe(1);
  });

  it('preserves a layer\'s finite tuning so a resumed mix keeps its character', () => {
    const s = migrateSession(
      { state: { rain: { enabled: true, volume: 0.5, tuning: { intensity: 0.2, drops: 0.55, junk: 'x', bad: NaN } } } },
      ids,
    );
    // Only finite numbers survive; the string and NaN are dropped.
    expect(s!.state.rain.tuning).toEqual({ intensity: 0.2, drops: 0.55 });
  });
});

describe('Night Train sessions', () => {
  const sounds = new Set(['train', 'rain', 'fan']);
  const windowRain = SOUND_EDITOR_MODELS.rain.variants!.find(v => v.name === 'At a Window')!.values;
  const train = { enabled: true, volume: .34, tuning: editorDefaults('train') };
  const rain = { enabled: true, volume: .54, tuning: { ...editorDefaults('rain'), ...windowRain } };
  const session = { mixId: 'builtin-night-train', state: { train, rain }, masterVolume: .29 };

  it('updates the old scene on resume while keeping the listener’s master volume', () => {
    const result = migrateSession(session, sounds)!;
    expect(result.mixId).toBe(session.mixId);
    expect(result.masterVolume).toBe(.29);
    expect(result.state.train).toEqual(train);
    expect(result.state.rain).toEqual({ enabled: false, volume: defaultVolumeFor('rain') });
  });

  it('keeps edited layers as a custom mix with the train artwork and leaves named mixes alone', () => {
    for (const state of [
      { train, rain: { ...rain, volume: .49 } },
      { train: { ...train, tuning: { ...train.tuning, speed: .6 } }, rain },
      { train, rain: { ...rain, tuning: { ...rain.tuning, glass: .5 } } },
      { train, rain, fan: { enabled: true, volume: .12 } },
    ]) {
      const result = migrateSession({ ...session, state }, sounds)!;
      expect(result).toMatchObject({ state, artworkId: session.mixId });
      expect(result.mixId).toBeUndefined();
    }
    expect(migrateSession({ ...session, mixId: 'my-train' }, sounds)?.state.rain).toEqual(rain);
    expect(migrateSavedMixes([session], sounds)[0].state.rain).toEqual(rain);
  });
});

describe('Fan & Rain sessions', () => {
  const sounds = new Set(['train', 'rain', 'fan']);
  const scene = BUILTIN_PRESETS.find(p => p.id === 'builtin-fan-rain')!;
  const windowRain = SOUND_EDITOR_MODELS.rain.variants!.find(v => v.name === 'At a Window')!.values;
  const fan = { enabled: true, volume: .12, tuning: editorDefaults('fan') };
  const rain = { enabled: true, volume: .75, tuning: { ...editorDefaults('rain'), ...windowRain } };
  const session = { mixId: scene.id, state: { fan, rain }, masterVolume: .44 };

  it('moves the old scene to the calmer layers while keeping the listener’s master volume', () => {
    const result = migrateSession(session, sounds)!;
    expect(result).toMatchObject({ mixId: scene.id, masterVolume: .44 });
    expect(result.state.fan).toEqual(scene.state.fan);
    expect(result.state.rain).toEqual(scene.state.rain);
  });

  it('leaves edited layers, other mixes and the current scene as they were', () => {
    for (const state of [
      { fan, rain: { ...rain, volume: .7 } },
      { fan: { ...fan, tuning: { ...fan.tuning, size: .5 } }, rain },
      { fan, rain: { ...rain, tuning: { ...rain.tuning, glass: .2 } } },
      { fan, rain, train: { enabled: true, volume: .2 } },
      { fan: scene.state.fan, rain: scene.state.rain },
    ]) {
      const result = migrateSession({ ...session, state }, sounds)!;
      expect(result.mixId).toBe(scene.id);
      expect(result.state).toMatchObject(state);
    }
    expect(migrateSession({ ...session, mixId: 'my-fan' }, sounds)!.state).toMatchObject({ fan, rain });
    expect(migrateSavedMixes([session], sounds)[0].state).toMatchObject({ fan, rain });
  });
});

describe('starting levels', () => {
  const sounds = new Set(['fan', 'airplane', 'waterfall', 'fire', 'train']);

  it('resumes the exact mix but starts missing or malformed layers at their own levels', () => {
    const { state, masterVolume } = migrateSession({ masterVolume: .31, state: {
      fan: { enabled: true, volume: .5 },
      train: { enabled: true, volume: 0 },
      fire: { enabled: true, volume: 'oops' },
    } }, sounds)!;
    expect(masterVolume).toBe(.31);
    expect(state.fan.volume).toBe(.5);
    expect(state.train.volume).toBe(0);
    expect(state.fire.volume).toBe(defaultVolumeFor('fire'));
    expect(state.airplane).toEqual({ enabled: false, volume: defaultVolumeFor('airplane') });
  });

  it('replaces only old unused slider defaults when reopening a saved mix', () => {
    const state = {
      fan: { enabled: false, volume: .5 },
      waterfall: { enabled: false, volume: .29 },
      airplane: { enabled: true, volume: .5 },
      train: { enabled: false, volume: .27 },
      fire: { enabled: false, volume: .5, tuning: { size: .2 } },
    };
    const [old, current] = migrateSavedMixes([{ state }, { state, volumeDefaults: 1 }], sounds);
    expect(old.state).toEqual({
      ...state,
      fan: { enabled: false, volume: defaultVolumeFor('fan') },
      waterfall: { enabled: false, volume: defaultVolumeFor('waterfall') },
    });
    expect(current.state).toEqual(state);
  });
});

describe('retired tent sound', () => {
  const tent = { enabled: true, volume: .4, tuning: { rain: .7, fabric: .5, drops: .6 } };
  it('keeps the old artwork and all three controls on the new Rain preset', () => {
    const snapshot = { state: { tent }, artworkId: 'cover-sound-tent' };
    const [mix] = migrateSavedMixes([snapshot], ids);
    expect(mix.artworkId).toBe('cover-campsite');
    expect(mix.state).not.toHaveProperty('tent');
    expect(mix.state.rain).toEqual({
      enabled: true, volume: .4, tuning: { canopy: 1, outside: .7, fabric: .5, patter: .6 },
    });
    expect(migrateSession(snapshot, ids)?.state).toEqual(mix.state);
    expect(migrateSavedMixes([mix], ids)[0]).toEqual(mix);
  });

  it('blends both original sounds in proportion to their levels', () => {
    const rain = { enabled: true, volume: .3, tuning: { drops: .2 } };
    const session = migrateSession({ state: { rain, tent } }, ids)!;
    expect(session.state.rain.volume).toBeCloseTo(.5);
    expect(session.state.rain.tuning?.canopy).toBeCloseTo(.64);
    expect(session.state.rain.tuning).toMatchObject({ drops: .2, patter: .6 });
  });
});
