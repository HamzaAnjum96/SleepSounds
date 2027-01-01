import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Sound, SoundState } from '../types';
import { generateSoundWav, defaultVolumeFor, editorDefaults } from '../data';
import { logger } from '../utils/logger';
import { makeSource } from '../audio/sources';
import { LayerFader } from '../audio/layerFader';
import { layerShaping } from '../audio/layerMeta';
import { setMasterSleepSafe } from '../audio/graph';

const SLEEP_SAFE_KEY = 'drift-sleep-safe';

const createInitialState = (sounds: Sound[]) =>
  sounds.reduce<Record<string, SoundState>>((acc, sound) => {
    acc[sound.id] = { enabled: false, volume: defaultVolumeFor(sound.id) };
    return acc;
  }, {});

/** How a start attempt ended. 'superseded' means the layer was paused, stopped
 *  or restarted while it was still loading — not a failure, nothing to report. */
type StartResult = 'started' | 'failed' | 'superseded';

/** Whether two tunings play the same loop, each read over the sound's editor
 *  defaults (undefined = the defaults themselves). */
function sameTuning(soundId: string, a?: Record<string, number>, b?: Record<string, number>): boolean {
  if (a === b) return true;
  const def = editorDefaults(soundId);
  const ra = { ...def, ...a };
  const rb = { ...def, ...b };
  const keys = new Set([...Object.keys(ra), ...Object.keys(rb)]);
  for (const k of keys) if (Math.abs((ra[k] ?? 0) - (rb[k] ?? 0)) > 1e-9) return false;
  return true;
}

export const useAudioMixer = (sounds: Sound[]) => {
  const [soundState, setSoundState] = useState<Record<string, SoundState>>(() => createInitialState(sounds));
  const idleLayers = useMemo(() => Object.fromEntries(sounds.map(sound => [sound.id, false])), [sounds]);
  const [loadingState, setLoadingState] = useState<Record<string, boolean>>(idleLayers);
  const [masterVolume, setMasterVolume] = useState(0.8);
  // Playback-level wind-down multiplier (sleep-timer fade). 1 = no fade.
  // Applied on top of master volume; owned by the UI's timer logic.
  const [masterFade, setMasterFade] = useState(1);
  // Per-layer mute / solo (silence without removing). A non-empty solo set means
  // only soloed layers are audible.
  const [mutedIds, setMutedIds] = useState<string[]>([]);
  const [soloIds, setSoloIds] = useState<string[]>([]);
  // Sleep-safe mode: calmer DSP policy (darker master shelf + spectral slotting
  // of stacked broadband). On by default; persisted.
  const [sleepSafe, setSleepSafeState] = useState(() => {
    try { return localStorage.getItem(SLEEP_SAFE_KEY) !== '0'; }
    catch { return true; }
  });
  const layers = useRef<Record<string, LayerFader>>({});
  const tuningTimerRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const lastTuningRef = useRef<Record<string, Record<string, number>>>({});
  // WAV-only layers bake their tuning into the rendered loop, and keep that loop
  // until something renders another. Track what each one holds (undefined = the
  // default render) and the render in flight, so a mix that wants a different
  // character re-renders first — instead of replaying whatever was tuned last.
  const renderedTuningRef = useRef<Record<string, Record<string, number> | undefined>>({});
  const renderJobRef = useRef<Record<string, Promise<void>>>({});
  // The slider values a sound should play with right now (its global editor
  // config, or a preset's override). Worklet params persist on the node across
  // plays, so startSource re-asserts these every time the sound starts.
  const tuningRef = useRef<Record<string, Record<string, number>>>({});
  // A layer's first start can wait seconds on its render. Every start, stop and
  // pause bumps the layer's sequence number, so a start that resolves after the
  // user has already moved on knows to stand down rather than fade in a sound
  // whose card says it is off.
  const startSeqRef = useRef<Record<string, number>>({});
  const supersede = useCallback((soundId: string) => {
    startSeqRef.current[soundId] = (startSeqRef.current[soundId] ?? 0) + 1;
    return startSeqRef.current[soundId];
  }, []);

  /** Make a WAV-only layer's loop match `tuning` (undefined = defaults),
   *  re-rendering only when it doesn't already. Worklet layers take their
   *  params live and are left alone. Best-effort: a failed render keeps the
   *  current loop playing rather than taking anything down. */
  const ensureRendered = useCallback((soundId: string, tuning: Record<string, number> | undefined): Promise<void> => {
    const source = layers.current[soundId]?.source;
    if (!source || source.setParams || !source.swapUrl) return Promise.resolve();
    const had = renderedTuningRef.current[soundId];
    if (sameTuning(soundId, had, tuning)) return renderJobRef.current[soundId] ?? Promise.resolve();
    // Claim it now, so a repeat request doesn't render twice and a newer one
    // can tell this render is stale when it lands.
    renderedTuningRef.current[soundId] = tuning;
    const job = (async () => {
      try {
        const url = await generateSoundWav(soundId, tuning ?? editorDefaults(soundId));
        if (!url) return;
        if (renderedTuningRef.current[soundId] === tuning) source.swapUrl?.(url);
        else URL.revokeObjectURL(url);
      } catch (err) {
        logger.error('sound render failed:', err);
        if (renderedTuningRef.current[soundId] === tuning) renderedTuningRef.current[soundId] = had;
      }
    })();
    renderJobRef.current[soundId] = job;
    void job.finally(() => {
      if (renderJobRef.current[soundId] === job) delete renderJobRef.current[soundId];
    });
    return job;
  }, []);

  useEffect(() => {
    const map: Record<string, LayerFader> = {};
    sounds.forEach((sound) => { map[sound.id] = new LayerFader(makeSource(sound)); });
    layers.current = map;
    return () => {
      Object.values(map).forEach(layer => {
        layer.silence();
        layer.source.destroy();
      });
      // Clean up tuning timers
      Object.values(tuningTimerRef.current).forEach(timer => clearTimeout(timer));
      tuningTimerRef.current = {};
    };
  }, [sounds]);

  // Muted, solo-excluded and zero-level neighbours should neither sound
  // nor darken the layers that *are* audible. Key shaping by membership so
  // ordinary slider movement doesn't keep rescheduling the filters.
  const audibleKey = useMemo(
    () => Object.entries(soundState)
      .filter(([id, state]) => state.enabled && state.volume > 0 && !mutedIds.includes(id)
        && (!soloIds.length || soloIds.includes(id)))
      .map(([id]) => id).join(','),
    [soundState, mutedIds, soloIds],
  );

  useEffect(() => {
    const audible = new Set(audibleKey.split(','));
    const master = Math.min(1, Math.max(0, masterVolume * masterFade));
    for (const [id, layer] of Object.entries(layers.current)) {
      const state = soundState[id];
      layer.setMaster(master, !!state?.enabled);
      // Keep the departing layer's own level while its envelope fades.
      if (state?.enabled) layer.setLevel(audible.has(id) ? Math.min(1, Math.max(0, state.volume)) : 0);
      else if (!audibleKey) layer.cancelHold();
    }
  }, [audibleKey, soundState, masterVolume, masterFade]);

  useEffect(() => {
    if (!audibleKey) return;
    const ids = audibleKey.split(',');
    ids.forEach(id => layers.current[id]?.source.setShaping?.(layerShaping(ids, id, sleepSafe)));
  }, [audibleKey, sleepSafe]);

  // Reflect sleep-safe mode onto the master shelf, and persist the choice.
  useEffect(() => {
    setMasterSleepSafe(sleepSafe);
    try { localStorage.setItem(SLEEP_SAFE_KEY, sleepSafe ? '1' : '0'); } catch { /* private mode */ }
  }, [sleepSafe]);

  const toggleMute = useCallback((soundId: string) => {
    setMutedIds((prev) => (prev.includes(soundId) ? prev.filter((id) => id !== soundId) : [...prev, soundId]));
  }, []);

  const toggleSolo = useCallback((soundId: string) => {
    setSoloIds((prev) => (prev.includes(soundId) ? prev.filter((id) => id !== soundId) : [...prev, soundId]));
  }, []);

  const setSleepSafe = useCallback((on: boolean) => setSleepSafeState(on), []);

  /** Start one source from silence and fade it in, flipping its loading flag
   *  around the (async) play. Reports how it ended, so callers can roll back
   *  optimistic UI on a real failure. Shared by the toggle, resume-all, and
   *  restore-mix paths. */
  const startSource = useCallback(
    async (soundId: string, sceneChange = false): Promise<StartResult> => {
      const layer = layers.current[soundId];
      if (!layer) return 'failed';
      const source = layer.source;
      const seq = supersede(soundId);
      // Re-assert the sound's intended worklet params (they linger on the node
      // from a previous mix/preset otherwise).
      const tuning = tuningRef.current[soundId];
      if (tuning && source.setParams) source.setParams(tuning);
      if (sceneChange && layer.audible) {
        // No rewind for a shared layer. Worklet params ease in place and
        // ensureRendered hands off changed WAVs through the second deck.
        layer.fadeIn(true);
        return 'started';
      }
      layer.silence();
      setLoadingState((prev) => ({ ...prev, [soundId]: true }));
      const current = () => startSeqRef.current[soundId] === seq;
      try {
        // A WAV layer re-rendering for this mix plays the new loop, not the old.
        // Only await when a render is in flight: otherwise play() (and the
        // context resume inside it) must run in the tap's own call stack,
        // where strict browsers still count it as part of the gesture.
        const pending = renderJobRef.current[soundId];
        if (pending) {
          await pending;
          if (!current()) return 'superseded';
        }
        await source.play();
        if (!current()) return 'superseded';
        layer.fadeIn(sceneChange);
        return 'started';
      } catch {
        // A pause or stop during a pending play() rejects it (AbortError);
        // that is the user's own action, not a failure to report.
        return current() ? 'failed' : 'superseded';
      } finally {
        // A newer start owns the flag now; the stop paths clear it themselves.
        if (current()) setLoadingState((prev) => ({ ...prev, [soundId]: false }));
      }
    },
    [supersede],
  );

  /**
   * Toggle a layer in or out of the mix.
   *
   * Returns false only when a layer the user deliberately switched ON failed to
   * start. That case is worth reporting: the tap is itself a user gesture, so
   * autoplay policy is not the cause — something actually broke (a worklet that
   * would not load, a generation that threw, a dead context). Turning the card
   * back off without a word leaves the user tapping a control that appears to
   * do nothing. The resume paths (playAllActive, restoreMixerState) stay quiet
   * on purpose: a blocked autoplay there is expected and fixes itself on the
   * next tap.
   */
  const toggleSound = useCallback(
    async (soundId: string): Promise<boolean> => {
      const nextEnabled = !soundState[soundId]?.enabled;
      setSoundState((prev) => ({
        ...prev,
        [soundId]: { ...prev[soundId], enabled: nextEnabled },
      }));

      const layer = layers.current[soundId];
      if (!layer) return false;

      if (nextEnabled) {
        const result = await startSource(soundId);
        if (result === 'failed') {
          setSoundState((prev) => ({
            ...prev,
            [soundId]: { ...prev[soundId], enabled: false },
          }));
          return false;
        }
      } else {
        supersede(soundId);
        setLoadingState((prev) => ({ ...prev, [soundId]: false }));
        // A removed layer shouldn't carry a stale mute/solo into its next life.
        setMutedIds((prev) => prev.filter((id) => id !== soundId));
        setSoloIds((prev) => prev.filter((id) => id !== soundId));
        layer.fadeOut();
      }
      return true;
    },
    [startSource, supersede, soundState],
  );

  const setSoundVolume = useCallback(
    (soundId: string, volume: number) => {
      setSoundState((prev) => ({
        ...prev,
        [soundId]: { ...prev[soundId], volume },
      }));
    },
    [],
  );

  const setSoundTuning = useCallback((soundId: string, values: Record<string, number>) => {
    // Remember the intended params so a later (re)start re-asserts them.
    tuningRef.current[soundId] = values;
    // Worklet layers accept live changes. The other sources regenerate
    // their WAVs once the user lets go of the slider.
    const source = layers.current[soundId]?.source;
    if (source?.setParams) {
      source.setParams(values);
      return;
    }

    lastTuningRef.current[soundId] = values;

    // Debounce regeneration at 300ms
    if (tuningTimerRef.current[soundId]) {
      clearTimeout(tuningTimerRef.current[soundId]);
    }

    tuningTimerRef.current[soundId] = setTimeout(() => {
      delete tuningTimerRef.current[soundId];
      const params = lastTuningRef.current[soundId];
      if (params) void ensureRendered(soundId, params);
    }, 300);
  }, [ensureRendered]);

  const pauseAll = useCallback(() => {
    Object.entries(layers.current).forEach(([id, layer]) => {
      supersede(id);
      layer.silence();
      layer.source.pause();
    });
    setLoadingState(idleLayers);
  }, [supersede, idleLayers]);

  // Every layer starts at once, as restoreMixerState does: one layer still
  // rendering its first loop no longer holds back the ones that are ready.
  const playAllActive = useCallback(async () => {
    await Promise.all(
      Object.entries(soundState)
        .filter(([, state]) => state.enabled)
        .map(([soundId]) => startSource(soundId)),
    );
  }, [startSource, soundState]);

  const resetLayers = useCallback((incoming?: Record<string, SoundState>) => {
    const releases: (() => void)[] = [];
    const overlap = !!incoming && Object.values(layers.current).some(layer => layer.audible);
    Object.entries(layers.current).forEach(([id, layer]) => {
      supersede(id);
      if (overlap && layer.audible) {
        if (!incoming?.[id]?.enabled) {
          const release = layer.holdForScene();
          if (release) releases.push(release);
        }
      } else {
        layer.silence();
        layer.source.stop();
      }
    });
    setMutedIds([]);
    setSoloIds([]);
    setLoadingState(idleLayers);
    return { overlap, release: () => releases.splice(0).forEach(finish => finish()) };
  }, [supersede, idleLayers]);

  const stopAll = useCallback(() => {
    resetLayers();
    setSoundState((prev) => {
      const next: Record<string, SoundState> = {};
      let changed = false;
      for (const [id, s] of Object.entries(prev)) {
        if (s.enabled) {
          next[id] = { ...s, enabled: false };
          changed = true;
        } else next[id] = s;
      }
      return changed ? next : prev;
    });
  }, [resetLayers]);

  const restoreMixerState = useCallback(
    async (nextState: Record<string, SoundState>, nextMasterVolume?: number, shouldPlay = false) => {
      const { overlap, release } = resetLayers(shouldPlay ? nextState : undefined);
      // A slider retune still waiting on its debounce belongs to the old mix.
      Object.values(tuningTimerRef.current).forEach((timer) => clearTimeout(timer));
      tuningTimerRef.current = {};
      setSoundState(nextState);
      if (nextMasterVolume != null) setMasterVolume(nextMasterVolume);
      // Record each enabled sound's intended tuning up front, so it applies on
      // play now and on any later resume. WAV loops bake their params into the
      // buffer, so start any re-render they need now (even when restoring
      // paused); startSource waits for it, and worklets apply theirs live.
      Object.entries(nextState).forEach(([soundId, state]) => {
        if (!state.enabled) return;
        if (state.tuning) tuningRef.current[soundId] = state.tuning;
        void ensureRendered(soundId, state.tuning);
      });
      if (shouldPlay) {
        await Promise.all(
          Object.entries(nextState)
            .filter(([, s]) => s.enabled)
            .map(async ([soundId, state]) => {
              const result = await startSource(soundId, overlap);
              if (result === 'started' && state.volume > 0) release();
            }),
        );
        // Also release the old sound if all incoming layers failed or are muted.
        release();
      }
    },
    [startSource, ensureRendered, resetLayers],
  );

  const activeSounds = useMemo(() => sounds.filter((sound) => soundState[sound.id]?.enabled), [soundState, sounds]);

  return {
    soundState,
    loadingState,
    masterVolume,
    setMasterVolume,
    setMasterFade,
    toggleSound,
    setSoundVolume,
    setSoundTuning,
    pauseAll,
    playAllActive,
    stopAll,
    activeSounds,
    restoreMixerState,
    mutedIds,
    soloIds,
    toggleMute,
    toggleSolo,
    sleepSafe,
    setSleepSafe,
  };
};

