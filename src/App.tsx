import { Fragment, lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { version } from '../package.json';
import CookieNotice from './components/CookieNotice';
import ErrorBoundary from './components/ErrorBoundary';
import InstallPrompt from './components/InstallPrompt';
import MiniPlayer from './components/MiniPlayer';
import BrandMark from './components/BrandMark';
import { Feature, SceneGallery, scrollBehavior } from './components/Landscape';
import { TimerControls } from './components/MixControls';
import { AudioLines, Bookmark, Maximize, Mountain, Timer } from 'lucide-react';
import SoundCard from './components/SoundCard';
import Toast from './components/Toast';
import { SavedCollection } from './components/ShelfCards';
import { CATEGORIES, SOUND_LIBRARY, WORKLET_SOUND_IDS, releasableSounds, defaultVolumeFor, editorDefaults, type Category } from './data';
import { features } from './config/features';
import { platform } from './platform';
import { loadSavedMixes, saveSavedMixes, loadLastSession, saveLastSession, newMixId } from './storage/savedMixes';
import { loadSoundOrder, saveSoundOrder, orderSounds, movedOrder } from './storage/soundOrder';
import { useListMotion } from './hooks/useListMotion';
import { useGridReorder } from './hooks/useGridReorder';
import { useAudioMixer } from './hooks/useAudioMixer';
import { useSleepTimer } from './hooks/useSleepTimer';
import { useToast } from './hooks/useToast';
import { useMediaSession } from './hooks/useMediaSession';
import { useAppUpdate } from './hooks/useAppUpdate';
import { useOnline } from './hooks/useAmbient';
import type { Preset, SoundState } from './types';
import { EDITABLE_SOUND_IDS, SOUND_EDITOR_MODELS } from './components/soundEditorDefs';
import { haptic } from './lib/haptics';
import { whenIdle } from './lib/idle';
import { primeBackgroundAudio, setKeepAlive, setKeepAliveInterruptionHandler } from './lib/backgroundAudio';
import { getAudioContext, setAudioInterruptionHandler, setAudioIntent } from './audio/graph';
import { ALTERNATE_ART, SCENES, artworkFor, presetSoundIds, type SceneArt } from './lib/scenes';
import { formatCountdown } from './lib/time';

// Post-interaction surfaces are split out of the initial bundle: the sound
// editor, the now-playing sheet, and drift mode are only reached after a tap,
// so their code is fetched on demand (and idle-prefetched after first paint).
const LazySoundEditor = lazy(() => import('./components/SoundEditor'));
const LazyNowPlayingSheet = lazy(() => import('./components/NowPlayingSheet'));
const LazyDriftMode = lazy(() => import('./components/DriftMode'));

const tabs = [
  { label: 'Scenes', Icon: Mountain },
  { label: 'Saved', Icon: Bookmark },
  { label: 'Sounds', Icon: AudioLines },
] as const;
type Section = typeof tabs[number]['label'];
const sectionHeadings = { Scenes: 'feature-title', Saved: 'saved-title', Sounds: 'sounds-title' } as const;

const favoritesKey = 'starlight-saved-scenes';
const sceneArtKey = 'starlight-alternate-art';
function loadSceneIds(key: string): string[] {
  try {
    const ids: unknown = JSON.parse(localStorage.getItem(key) || '[]');
    // Preserve the order of heart taps, including across a reload.
    if (Array.isArray(ids)) return [...new Set(ids)].filter(id => SCENES.some(scene => scene.id === id));
  } catch { /* Storage may be unavailable. */ }
  return [];
}

export default function App() {
  const {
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
  } = useAudioMixer(SOUND_LIBRARY);

  const [isPaused, setIsPaused] = useState(false);
  const [category, setCategory] = useState<Category>('All');
  // Dev mode: spam-tap the moon (5 taps inside 3s) to toggle. Session-only by
  // design — a refresh always lands back in the normal app.
  const [devMode, setDevMode] = useState(false);
  // Dev mode drains the colour out of the whole app. The class goes on the
  // document element, not into the React tree, because the things that need
  // desaturating include every fixed layer painted outside the shell — the
  // artwork, player, sheets and toast.
  // Removing it on cleanup keeps a hot reload from stranding the page grey.
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dev-mono', devMode);
    return () => root.classList.remove('dev-mono');
  }, [devMode]);
  const moonTapsRef = useRef<number[]>([]);
  const handleMoonTap = useCallback(() => {
    const now = Date.now();
    const taps = [...moonTapsRef.current.filter((t) => now - t < 3000), now];
    if (taps.length >= 5) {
      moonTapsRef.current = [];
      setDevMode((d) => !d);
    } else {
      moonTapsRef.current = taps;
    }
  }, []);
  const [openEditorSoundId, setOpenEditorSoundId] = useState<string | null>(null);
  const [driftOpen, setDriftOpen] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  // Lazy surfaces mount on first open, then stay mounted so their open/close
  // lifecycle (focus restore, exit animation) is unchanged — only the initial
  // load is deferred.
  const [sheetMounted, setSheetMounted] = useState(false);
  const [driftMounted, setDriftMounted] = useState(false);
  const [favorites, setFavorites] = useState(() => loadSceneIds(favoritesKey));
  const favoriteScenes = useMemo(() => favorites.map(id => SCENES.find(s => s.id === id)!).reverse(), [favorites]);
  const [alternateIds, setAlternateIds] = useState(() => loadSceneIds(sceneArtKey));
  const sceneArt = useMemo<SceneArt>(() => Object.fromEntries(
    ALTERNATE_ART.filter(art => alternateIds.includes(art.sceneId)).map(art => [art.sceneId, art])
  ), [alternateIds]);
  const [visitSaved, setVisitSaved] = useState(false);
  const [section, setSection] = useState<Section>('Scenes');
  const [scrolled, setScrolled] = useState(false);
  const [inScene, setInScene] = useState(true);
  const timerDialog = useRef<HTMLDialogElement>(null);
  const [timerOpen, setTimerOpen] = useState(false);
  /** Id of the last loaded scene or saved mix; cleared once the user edits
   *  the mix by hand, so the "playing" badge never lies. */
  const [activeMixId, setActiveMixId] = useState<string | null>(null);
  // Headset skips can leave a hand-tuned scene or even an unsaved mix.
  // Keep a temporary copy for Previous, without writing to the user's library.
  const mediaHistory = useRef(new Map<string | null, {
    state: Record<string, SoundState>; artworkId: string;
  }>());
  // A hand edit detaches the preset but keeps the listening environment.
  const [artworkId, setArtworkId] = useState<string>();
  const selectedScene = SCENES.find(s => s.preset.id === activeMixId);
  const [preview, setPreview] = useState(SCENES[0]);
  // Scene preferences never override the explicit painting saved with a mix.
  const scene = activeSounds.length ? selectedScene : preview;
  const featured = scene ? sceneArt[scene.id] ?? scene : artworkFor(artworkId, activeSounds[0]?.id);
  const otherPainting = selectedScene && (sceneArt[selectedScene.id] ? selectedScene
    : ALTERNATE_ART.find(art => art.sceneId === selectedScene.id));
  // Prompt discipline: the storage notice and the install row are held back
  // until the first sound has actually played, and never appear together — the
  // path to sound stays clear on first load. `hasPlayed` latches on the first
  // playback; the storage notice shows first, the install row only once it's
  // acknowledged (or was on a prior visit).
  const [hasPlayed, setHasPlayed] = useState(false);
  const [storageAck, setStorageAck] = useState(() => {
    try { return localStorage.getItem('drift-cookie-ack') !== null; }
    catch { return true; } // storage unavailable: don't nag
  });
  const ackStorage = useCallback(() => {
    setStorageAck(true);
    try { localStorage.setItem('drift-cookie-ack', '1'); } catch { /* private mode */ }
  }, []);
  const soundsGridRef = useRef<HTMLDivElement | null>(null);
  const appScrollRef = useRef<HTMLDivElement | null>(null);
  const miniPlayerRef = useRef<HTMLDivElement | null>(null);
  const [soundsGridColumns, setSoundsGridColumns] = useState(2);
  // Each editable sound's current slider values (its "global editor config").
  const [editorValuesBySound, setEditorValuesBySound] = useState<Record<string, Record<string, number>>>(() => (
    Object.fromEntries(Object.keys(SOUND_EDITOR_MODELS).map((id) => [id, editorDefaults(id)]))
  ));

  useEffect(() => { if (sheetOpen) setSheetMounted(true); }, [sheetOpen]);
  useEffect(() => { if (driftOpen) setDriftMounted(true); }, [driftOpen]);

  // Warm the split surfaces once the page is idle, so the first open is instant
  // even before the service worker has them cached.
  useEffect(() => whenIdle(() => {
    void import('./components/NowPlayingSheet');
    void import('./components/DriftMode');
    void import('./components/SoundEditor');
  }, 2500), []);

  // Saved mixes — loaded through the storage migration, so bad/old data can't
  // break startup.
  const [presets, setPresets] = useState<Preset[]>(loadSavedMixes);
  // Open the sheet straight into its save field (mini-player save tap).
  const [sheetStartSaving, setSheetStartSaving] = useState(false);

  /** Update the mixes and write them through. Returns false if the write was
   *  refused, so a caller that confirms the action can tell the truth. */
  const persistPresets = (next: Preset[]) => {
    setPresets(next);
    return saveSavedMixes(next);
  };

  // Screen-reader status line: playback and timer state are otherwise only
  // conveyed visually. A polite live region speaks the changes.
  const [status, setStatus] = useState('');
  const announce = useCallback((msg: string) => {
    // Re-set even if identical so repeated actions still announce.
    setStatus('');
    requestAnimationFrame(() => setStatus(msg));
  }, []);

  // The single forgiving snackbar (see useToast): destructive actions leave an
  // "undo" there for a few seconds.
  const { toast, showToast, dismissToast, holdToast, releaseToast } = useToast();
  const presetsRef = useRef(presets);
  presetsRef.current = presets;

  const handleDeletePreset = (id: string) => {
    const index = presets.findIndex((p) => p.id === id);
    if (index < 0) return;
    const removed = presets[index];
    mediaHistory.current.delete(id);
    persistPresets(presets.filter((p) => p.id !== id));
    if (activeMixId === id) setActiveMixId(null);
    announce(`deleted mix ${removed.name}, undo available`);
    showToast(`deleted "${removed.name}"`, 'undo', () => {
      const cur = presetsRef.current;
      if (cur.some((p) => p.id === removed.id)) return;
      const next = [...cur];
      next.splice(Math.min(index, next.length), 0, removed);
      persistPresets(next);
      announce(`restored mix ${removed.name}`);
    });
  };

  const handleEditMix = (id: string, name: string, artworkId: string) => {
    const next = presets.map(p => p.id === id ? { ...p, name, artworkId } : p);
    if (id === activeMixId) setArtworkId(artworkId);
    if (persistPresets(next)) {
      announce(`Updated mix ${name}`);
    } else {
      const message = 'These mix changes will only last this session.';
      announce(message);
      showToast(message);
    }
  };

  const handleSaveMix = (name: string, artworkId: string) => {
    const preset: Preset = {
      // [v0.0.18 fix] newMixId (not a bare crypto.randomUUID, which is undefined
      // in insecure contexts / older browsers) so saving a mix can never throw.
      id: newMixId(),
      artworkId,
      name,
      createdAt: new Date().toISOString(),
      // [v0.0.16/0.0.20 fix] Bake each layer's effective tuning into the saved
      // state (via bakeForSave) instead of storing raw soundState. Hand tuning
      // lives in editorValuesBySound, which resets on reload — so without this a
      // saved mix reopened later replayed its tuned layers (e.g. a rain shaped to
      // "at a window", or an ocean variant) at their defaults. Baking pins it.
      state: bakeForSave(soundState),
      masterVolume,
    };
    const stored = persistPresets([...presets, preset]);
    mediaHistory.current.delete(null);
    setActiveMixId(preset.id);
    setArtworkId(preset.artworkId);
    // [v0.0.29 a11y] Confirm the save to screen readers — deleting a mix already
    // announces ("deleted mix …"), but saving was silent, so a non-sighted user
    // got no acknowledgement that the key action succeeded.
    if (stored) {
      announce(`saved mix ${name}`);

      return;
    }
    // The write was refused (private browsing, exhausted quota, storage off).
    // The mix stays in this session — it plays, and dropping it would help
    // nobody — but confirming a save that did not happen is the one thing not
    // to do here: the user would find it gone tomorrow with no idea why.
    announce(`${name} could not be saved`);
    showToast(`couldn’t save “${name}”, so it won’t be here next time`);
  };

  // Open the sheet straight into its save field (from the mini-player save tap).
  const handleSaveIntent = useCallback(() => {
    haptic(8);
    setSheetStartSaving(true);
    setSheetOpen(true);
  }, []);

  const isPlaying = activeSounds.length > 0 && !isPaused;

  // Sleep timer — a playing-time countdown that winds the mix down and stops it.
  const onTimerExpire = useCallback(() => { stopAll(); setIsPaused(false); }, [stopAll]);
  const { secondsLeft, timerTotal, skyDim, select: selectTimer, extend: extendTimer, clear: clearTimer } =
    useSleepTimer({ isPlaying, setMasterFade, onExpire: onTimerExpire, announce });
  const handleTimerSelect = (secs: number) => { haptic(8); selectTimer(secs); };
  const handleTimerExtend = (secs: number) => { haptic(8); extendTimer(secs); };
  const handleTimerClear = () => { haptic(8); clearTimer(); };

  const handleMasterToggle = useCallback(() => {
    haptic(10);
    if (isPlaying) {
      pauseAll();
      setIsPaused(true);
    } else if (activeSounds.length > 0) {
      // Prime only on the play path (inside the gesture) — never
      // when pausing, or the keep-alive can be left murmuring after the mix stops.
      primeBackgroundAudio();
      // Commit the intent now. A slow WAV must never undo a later pause.
      void playAllActive();
      setIsPaused(false);
    }
  }, [isPlaying, activeSounds.length, pauseAll, playAllActive]);

  // Always load presets over clean defaults. Session edits live in the editor
  // and belong to the active mix only.
  const enrichPresetState = useCallback((state: Record<string, SoundState>): Record<string, SoundState> => {
    const out: Record<string, SoundState> = {};
    for (const [id, s] of Object.entries(state)) {
      out[id] = s.enabled && (WORKLET_SOUND_IDS.has(id) || s.tuning)
        ? { ...s, tuning: { ...editorDefaults(id), ...s.tuning } }
        : s;
    }
    return out;
  }, []);

  // [v0.0.20 fix] Persist-time enrichment: bake the effective editor tuning of
  // every enabled layer into the saved state, so a saved or resumed mix replays
  // exactly what's tuned now — including hand-tuned WAV sounds (fan, train,
  // chimes…), whose tuning otherwise lives only in editorValuesBySound and was
  // lost on reload. Worklet layers bake unconditionally (params apply live, no
  // cost); a WAV layer bakes only when actually tuned away from its defaults, so
  // an untouched WAV keeps using its memoized default render instead of
  // needlessly regenerating on load. Kept separate from enrichPresetState, which
  // runs on the *play* path and must not fold stale session editor values into a
  // preset being loaded.
  const bakeForSave = useCallback((state: Record<string, SoundState>): Record<string, SoundState> => {
    const out: Record<string, SoundState> = {};
    for (const [id, s] of Object.entries(state)) {
      if (!s.enabled) { out[id] = s; continue; }
      const vals = editorValuesBySound[id];
      let tuned = false;
      if (vals) {
        if (WORKLET_SOUND_IDS.has(id) || s.tuning) {
          tuned = true;
        } else {
          const def = editorDefaults(id);
          tuned = Object.keys(def).some((k) => Math.abs((vals[k] ?? def[k]) - def[k]) > 1e-9);
        }
      }
      out[id] = tuned ? { ...s, tuning: { ...s.tuning, ...vals } } : s;
    }
    return out;
  }, [editorValuesBySound]);

  /** Point each enabled layer's editor at what the mix actually plays, so the
   *  sound editor shows the real variant (e.g. rain's "At a Window") instead of
   *  a stale default ("Steady") — and so manually re-toggling a layer keeps
   *  that character rather than reverting to defaults. */
  const syncEditorValues = useCallback((state: Record<string, SoundState>) => {
    setEditorValuesBySound((prev) => {
      const next = { ...prev };
      for (const [id, s] of Object.entries(state)) {
        if (s.enabled) next[id] = { ...editorDefaults(id), ...(s.tuning ?? {}) };
      }
      return next;
    });
  }, []);

  // Stop the whole mix, but leave an undo: snapshot the live layers first, so
  // one tap can restore a playing or paused mix after a mistake. The snapshot
  // is baked like a save, so a hand-tuned layer comes back with its tuning.
  const handleStopMix = useCallback(() => {
    const snapshot = { state: bakeForSave(soundState), master: masterVolume };
    const restoredId = activeMixId;
    stopAll();
    setIsPaused(false);
    showToast('mix stopped', 'undo', () => {
      if (!isPaused) primeBackgroundAudio();
      restoreMixerState(snapshot.state, snapshot.master, !isPaused);
      syncEditorValues(snapshot.state);
      setActiveMixId(restoredId);
      setArtworkId(featured.id);
      setIsPaused(isPaused);
    });
  }, [soundState, masterVolume, activeMixId, featured, stopAll, restoreMixerState, showToast, bakeForSave, syncEditorValues, isPaused]);

  const handlePlayPreset = useCallback((preset: Preset, play = true) => {
    if (play) haptic(10);
    if (play && activeMixId === preset.id && activeSounds.length > 0) {
      // Tapping the playing scene pauses/resumes it — handleMasterToggle primes
      // on its own play path, so don't prime here (it might be a pause).
      handleMasterToggle();
      return;
    }
    if (play) primeBackgroundAudio();
    mediaHistory.current.clear();
    restoreMixerState(enrichPresetState(preset.state), preset.masterVolume, play);
    syncEditorValues(preset.state);
    setActiveMixId(preset.id);
    setArtworkId(preset.artworkId ?? sceneArt[preset.id]?.id ?? artworkFor(preset.id, presetSoundIds(preset)[0]).id);
    setIsPaused(!play);
  }, [activeMixId, activeSounds.length, handleMasterToggle, restoreMixerState, enrichPresetState, syncEditorValues, sceneArt]);

  // [v0.0.21 perf] Stable handlers for the memo'd scene/mix cards. handlePlayPreset
  // and handleDeletePreset both change identity as the mix changes; routing through
  // refs keeps a constant identity so a timer tick never invalidates the cards.
  const handlePlayPresetRef = useRef(handlePlayPreset);
  handlePlayPresetRef.current = handlePlayPreset;
  // The native reader opens above the existing mixer. A guide link loads a
  // scene paused, matching the browser without tearing down the audio graph.
  useEffect(() => {
    if (!platform.isNative) return;
    const open = (event: Event) => {
      const selected = SCENES.find(scene => scene.id === (event as CustomEvent<string>).detail);
      if (!selected) return;
      // Render the player before moving focus to it. On a slow phone the next
      // frame can arrive first.
      flushSync(() => {
        handlePlayPresetRef.current(selected.preset, false);
        setVisitSaved(false);
      });
      appScrollRef.current?.scrollTo({ top: 0 });
      miniPlayerRef.current?.querySelector<HTMLButtonElement>('.mp-play')?.focus();
    };
    window.addEventListener('starlight-guide', open);
    return () => window.removeEventListener('starlight-guide', open);
  }, []);
  const stablePlayPreset = useCallback((preset: Preset) => {
    // Playing a scene replaces its play button, and the selected scene may
    // leave the shelf. Keep keyboard focus on the new transport in both cases.
    const trigger = document.activeElement;
    const fromKeyboard = trigger?.matches(':is(.feature-play, .scene-card, .mix-card-body):focus-visible');
    handlePlayPresetRef.current(preset);
    setVisitSaved(false);
    if (fromKeyboard) requestAnimationFrame(() => {
      if (document.activeElement === trigger || document.activeElement === document.body) {
        miniPlayerRef.current?.querySelector<HTMLButtonElement>('.mp-play')?.focus({ preventScroll: true });
      }
    });
    const app = appScrollRef.current;
    if (app && app.scrollTop > 0) {
      app.scrollTo({ top: 0, behavior: scrollBehavior() });
    }
  }, []);
  const handleDeletePresetRef = useRef(handleDeletePreset);
  handleDeletePresetRef.current = handleDeletePreset;
  const stableDeletePreset = useCallback((id: string) => handleDeletePresetRef.current(id), []);

  // Reset only when a mix actually empties. A Strict Mode mount can
  // replay effects before the restored, paused session has rendered.
  const hadMix = useRef(false);
  useEffect(() => {
    const emptied = hadMix.current && !activeSounds.length;
    hadMix.current = activeSounds.length > 0;
    if (emptied) {
      mediaHistory.current.clear();
      setIsPaused(false);
      setDriftOpen(false);
      setSheetOpen(false);
      setActiveMixId(null);
      setArtworkId(undefined);
      // [v0.0.22 fix] Clear any running sleep timer when the mix empties, so a
      // stale countdown can't silently carry over onto the next mix you start.
      // Silent — stopping the mix is already announced — and a no-op on timer
      // expiry (the timer has already cleared itself by then). A scene/preset
      // swap never lands here: restoreMixerState replaces the layers in one
      // batch, so activeSounds goes straight from old to new, never through 0.
      clearTimer(true);
    }
  }, [activeSounds.length, clearTimer]);

  // Keep the silent background-audio element in sync with playback, so iOS
  // keeps the session alive and the lock-screen player reflects true state. The
  // same intent drives the interruption guard (so an OS auto-resume after another
  // app finishes is pushed back down while we're paused).
  useEffect(() => {
    setKeepAlive(isPlaying);
    setAudioIntent(isPlaying);
  }, [isPlaying]);

  // When another app takes audio focus (a call, a video, music) — or the user
  // hits pause in the media notification — pause our mix and leave it paused. It
  // resumes only on a deliberate tap, never on its own. Both signals route here:
  // iOS via the AudioContext 'interrupted' state, Android via the OS pausing our
  // keep-alive element.
  useEffect(() => {
    const pause = () => { pauseAll(); setIsPaused(true); };
    setAudioInterruptionHandler(pause);
    setKeepAliveInterruptionHandler(pause);
  }, [pauseAll]);

  // Latch the first real playback — it releases the held-back prompts.
  useEffect(() => {
    if (isPlaying) setHasPlayed(true);
  }, [isPlaying]);

  // Scene deep links (?scene=builtin-rainfall) power the app-icon shortcuts.
  // If autoplay is blocked (no gesture on launch), the mix loads paused with
  // the mini player ready: one tap to play.
  const launchedRef = useRef(false);
  useEffect(() => {
    if (launchedRef.current) return;
    launchedRef.current = true;
    const query = new URLSearchParams(window.location.search);
    const sceneId = query.get('scene');
    if (sceneId) {
      // Clean the param so refreshes don't re-trigger.
      window.history.replaceState(null, '', window.location.pathname);
      const scene = SCENES.find((s) => s.preset.id === sceneId);
      if (scene) {
        // With autoplay blocked, resume() can stay pending indefinitely.
        // Keep Play available so the first tap can unlock the actual context.
        const canPlay = query.get('start') !== 'paused' &&
          (platform.isNative || (typeof AudioContext !== 'undefined' && getAudioContext().state === 'running'));
        handlePlayPreset(scene.preset, canPlay);
        return;
      }
      // [v0.0.26 fix] Unknown/stale scene id — a retired or renamed scene, or a
      // typo in the link — used to return here and strand the user on a blank
      // app. Fall through instead, so they still land on last night's mix.
    }
    // No deep link: bring back last night's mix, paused and ready (autoplay is
    // blocked without a gesture anyway, and a sudden sound would be jarring).
    const last = loadLastSession();
    if (last) {
      restoreMixerState(enrichPresetState(last.state), last.masterVolume, false);
      syncEditorValues(last.state);
      const original = presetsRef.current.find(p => p.id === last.mixId);
      setArtworkId(last.artworkId ?? original?.artworkId ?? last.mixId ?? undefined);
      if (last.mixId && (SCENES.some(scene => scene.preset.id === last.mixId) || presetsRef.current.some(p => p.id === last.mixId))) {
        setActiveMixId(last.mixId);
      }
      setIsPaused(true);
    }
  }, [handlePlayPreset, restoreMixerState, enrichPresetState, syncEditorValues]);

  // Persist the live mix so it survives a reload or a closed tab. Debounced so
  // a volume drag doesn't hammer storage; clears itself when the mix is empty.
  // [v0.0.16/0.0.20 fix] Persist the *baked* state so a resumed night keeps each
  // layer's hand tuning (which lives in editorValuesBySound, not soundState);
  // editorValuesBySound is a dep (via bakeForSave) so a retune re-triggers the save.
  useEffect(() => {
    if (!launchedRef.current) return;
    let pending = true;
    const flush = () => {
      if (!pending) return;
      pending = false;
      saveLastSession(bakeForSave(soundState), masterVolume, activeMixId, featured.id);
    };
    const onVisibility = () => { if (document.hidden) flush(); };
    const t = window.setTimeout(flush, 500);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', flush);
    return () => {
      window.clearTimeout(t);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', flush);
    };
  }, [soundState, masterVolume, bakeForSave, activeMixId, featured]);

  // [v0.0.36 perf] Stable names array for the memo'd DriftMode — the inline
  // `activeSounds.map(...)` minted a fresh array every render, which would
  // defeat its memo on every unrelated update.
  const mixNames = useMemo(() => activeSounds.map((s) => s.name), [activeSounds]);

  const handleSoundToggle = useCallback(async (soundId: string) => {
    haptic(8);
    // A hand-edited mix is its own thing; the scene badge comes off.
    setActiveMixId(null);
    const wasEnabled = soundState[soundId]?.enabled;
    if (!wasEnabled) {
      // Only prime when we're about to *play* — priming on a toggle-off would
      // start the keep-alive just as the mix empties, and the race between that
      // play() and the effect's pause() can leave it murmuring with no player.
      primeBackgroundAudio();
      // Starting a sound on its own: restore its global editor config, clearing
      // any lingering preset override (e.g. the reduced rain bed from Fan & Rain).
      if (WORKLET_SOUND_IDS.has(soundId)) setSoundTuning(soundId, editorValuesBySound[soundId]);
      if (isPaused) {
        // toggleSound starts just the new layer. Resume the original mix in
        // this same gesture so every layer shown as playing is audible.
        void playAllActive();
        setIsPaused(false);
      }
    }
    const started = await toggleSound(soundId);
    // A layer the user deliberately switched on that fails to start used to
    // just flip itself back off, leaving a control that looks broken and a
    // status line that said "stopped" — as if they had done it on purpose.
    // Say what happened, and offer the tap back.
    if (!started) {
      const name = SOUND_LIBRARY.find((s) => s.id === soundId)?.name ?? 'that sound';
      showToast(`couldn’t start ${name}`, 'retry', () => {
        void handleSoundToggleRef.current(soundId);
      });
      announce(`${name} could not start`);
    }
  }, [soundState, isPaused, playAllActive, toggleSound, setSoundTuning, editorValuesBySound, showToast, announce]);

  // [v0.0.11 perf] Stable, id-parameterized card handlers. handleSoundToggle
  // and setSoundVolume both change identity whenever soundState (or master
  // volume) changes, so passing them straight to the memoized SoundCard would
  // re-render every card on any single-card edit. Routing through refs keeps a
  // constant function identity, so only the card whose own props changed
  // repaints — dragging one slider no longer re-renders all ~19 cards.
  const handleSoundToggleRef = useRef(handleSoundToggle);
  handleSoundToggleRef.current = handleSoundToggle;
  const stableToggleSound = useCallback((id: string) => { void handleSoundToggleRef.current(id); }, []);

  const setSoundVolumeRef = useRef(setSoundVolume);
  setSoundVolumeRef.current = setSoundVolume;
  const stableSetSoundVolume = useCallback((id: string, v: number) => setSoundVolumeRef.current(id, v), []);

  const stableToggleEditor = useCallback((id: string) => {
    if (!EDITABLE_SOUND_IDS.includes(id)) return;
    setOpenEditorSoundId((prev) => (prev === id ? null : id));
  }, []);

  // [v0.0.35 perf] Constant-identity handlers for the memoized player surfaces
  // (the mini player, and the mixer layer rows). Master toggle,
  // stop, save, and the timer actions otherwise change identity whenever
  // soundState or the timer state changes — passed to memoized children, that
  // would defeat the memoization on every volume drag and every countdown tick.
  // Ref indirection keeps a stable identity while still calling the latest
  // closure; the setState-only ones are plain empty-dep callbacks.
  const masterToggleRef = useRef(handleMasterToggle);
  masterToggleRef.current = handleMasterToggle;
  const stableMasterToggle = useCallback(() => { masterToggleRef.current(); }, []);
  const stopMixRef = useRef(handleStopMix);
  stopMixRef.current = handleStopMix;
  const stableStopMix = useCallback(() => stopMixRef.current(), []);
  // Removing a layer from the player. Taking out the last one empties the mix,
  // which is stopping it — so it goes the same way as "stop mix" and leaves the
  // same undo, rather than ending the night with no way back.
  const activeCountRef = useRef(0);
  activeCountRef.current = activeSounds.length;
  const stableRemoveLayer = useCallback((id: string) => {
    if (activeCountRef.current <= 1) stopMixRef.current();
    else void handleSoundToggleRef.current(id);
  }, []);
  const saveMixRef = useRef(handleSaveMix);
  saveMixRef.current = handleSaveMix;
  const stableSaveMix = useCallback((name: string, artworkId: string) => saveMixRef.current(name, artworkId), []);
  const timerSelectRef = useRef(handleTimerSelect);
  timerSelectRef.current = handleTimerSelect;
  const stableTimerSelect = useCallback((secs: number) => timerSelectRef.current(secs), []);
  const timerExtendRef = useRef(handleTimerExtend);
  timerExtendRef.current = handleTimerExtend;
  const stableTimerExtend = useCallback((secs: number) => timerExtendRef.current(secs), []);
  const timerClearRef = useRef(handleTimerClear);
  timerClearRef.current = handleTimerClear;
  const stableTimerClear = useCallback(() => timerClearRef.current(), []);
  const stableOpenSheet = useCallback(() => setSheetOpen(true), []);
  const stableCloseSheet = useCallback(() => { setSheetOpen(false); setSheetStartSaving(false); }, []);
  const stableDriftFromSheet = useCallback(() => { setSheetOpen(false); setSheetStartSaving(false); setDriftOpen(true); }, []);
  const stableDriftClose = useCallback(() => setDriftOpen(false), []);
  // Drift mode's stop is the easiest one to hit by mistake in the dark, so it
  // leaves the same undo as "stop mix" (the toast waits on the main screen).
  const stableDriftStop = useCallback(() => { haptic(10); stopMixRef.current(); }, []);

  // Handle Escape here so a quick dismissal works before the lazy drift
  // bundle mounts its focus and wake handlers. Space toggles idle playback.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (driftOpen && e.key === 'Escape') {
        e.preventDefault();
        setDriftOpen(false);
        return;
      }
      if (e.code !== 'Space' || e.repeat || timerDialog.current?.open) return;
      const target = e.target as HTMLElement | null;
      if (target && target !== document.body) return;
      e.preventDefault();
      if (activeSounds.length) handleMasterToggle();
      else stablePlayPreset(preview.preset);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [driftOpen, handleMasterToggle, activeSounds.length, stablePlayPreset, preview]);

  useListMotion(soundsGridRef, category);

  // Keep legacy sound ids out of the new library, including in dev mode.
  // Memoized so the array identity is stable: a fresh array each render would
  // re-run every effect that depends on the visible list.
  // [0.1.0] The user's own arrangement (hold-to-drag / keyboard grip) applies
  // over the whole library first, then the visibility filters — so hidden
  // sounds keep a stable place in the order and reordering works the same in
  // any category view.
  const [soundOrder, setSoundOrder] = useState<string[] | null>(loadSoundOrder);
  const soundOrderRef = useRef(soundOrder);
  soundOrderRef.current = soundOrder;
  const library = useMemo(() => {
    const releasable = new Set(releasableSounds(features.experimentalSounds || devMode).map((s) => s.id));
    return orderSounds(SOUND_LIBRARY, soundOrder).filter((s) => releasable.has(s.id));
  }, [devMode, soundOrder]);
  const visibleSounds = useMemo(
    () => (category === 'All' ? library : library.filter((s) => s.category === category)),
    [library, category],
  );
  const visibleSoundsRef = useRef(visibleSounds);
  visibleSoundsRef.current = visibleSounds;

  /** Commit a reorder: splice dragId next to anchorId in the full order. */
  const commitReorder = useCallback((dragId: string, anchorId: string, side: 'before' | 'after') => {
    const ids = orderSounds(SOUND_LIBRARY, soundOrderRef.current).map((s) => s.id);
    const next = movedOrder(ids, dragId, anchorId, side);
    setSoundOrder(next);
    saveSoundOrder(next);
  }, []);

  /** Keyboard reorder from a card's grip: step or jump within the visible grid. */
  const moveSound = useCallback((id: string, dir: -1 | 1 | 'start' | 'end') => {
    const visible = visibleSoundsRef.current;
    const idx = visible.findIndex((s) => s.id === id);
    if (idx < 0) return;
    const name = visible[idx].name;
    let anchor: string; let side: 'before' | 'after'; let to: number;
    if (dir === -1 || dir === 'start') {
      if (idx === 0) { announce(`${name} is already first`); return; }
      to = dir === -1 ? idx - 1 : 0;
      anchor = visible[to].id; side = 'before';
    } else {
      if (idx === visible.length - 1) { announce(`${name} is already last`); return; }
      to = dir === 1 ? idx + 1 : visible.length - 1;
      anchor = visible[to].id; side = 'after';
    }
    commitReorder(id, anchor, side);
    haptic(6);
    announce(`${name} moved to position ${to + 1} of ${visible.length}`);
  }, [commitReorder, announce]);

  // Pointer path: hold a card to lift it, drag to a new slot. Lifting closes
  // an open editor (its inline panel would otherwise reflow mid-drag).
  const handleDragLift = useCallback(() => {
    haptic(12);
    // [0.1.3] flushSync: the hook measures the grid immediately after this
    // callback, and closing the inline editor relayouts the whole grid — an
    // async close left every cached rect stale by the editor's height, so the
    // shift/landing glides wiped cards to positions from the wrong layout.
    flushSync(() => setOpenEditorSoundId(null));
  }, []);
  const soundNameOf = useCallback(
    (id: string) => SOUND_LIBRARY.find((s) => s.id === id)?.name ?? id,
    [],
  );
  useGridReorder({
    gridRef: soundsGridRef,
    scrollRef: appScrollRef,
    onCommit: commitReorder,
    onLift: handleDragLift,
    announce,
    getLabel: soundNameOf,
  });

  const openEditorIndex = openEditorSoundId
    ? visibleSounds.findIndex((sound) => sound.id === openEditorSoundId)
    : -1;
  const editorInsertAfter = useMemo(() => {
    if (openEditorIndex < 0) return -1;
    const columns = Math.max(1, soundsGridColumns);
    const targetIndex = Math.ceil((openEditorIndex + 1) / columns) * columns - 1;
    return Math.min(visibleSounds.length - 1, targetIndex);
  }, [openEditorIndex, soundsGridColumns, visibleSounds.length]);

  const activeInCategory = (cat: Category) =>
    cat === 'All'
      ? activeSounds.length
      : activeSounds.filter((s) => s.category === cat).length;

  useEffect(() => {
    if (!openEditorSoundId) return;
    if (!visibleSounds.some((sound) => sound.id === openEditorSoundId)) {
      setOpenEditorSoundId(null);
    }
  }, [openEditorSoundId, visibleSounds]);

  useEffect(() => {
    const grid = soundsGridRef.current;
    if (!grid) return;
    const updateLayout = () => {
      const template = window.getComputedStyle(grid).gridTemplateColumns;
      const columns = template.split(' ').filter(Boolean).length;
      setSoundsGridColumns(Math.max(1, columns));
    };
    updateLayout();
    const observer = new ResizeObserver(updateLayout);
    observer.observe(grid);
    window.addEventListener('resize', updateLayout);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', updateLayout);
    };
  }, []);

  // An intentional scroll can pass over a third section en route. Keep
  // the selected tab steady until we arrive or the listener takes over.
  const navigating = useRef(false);
  useEffect(() => {
    const root = appScrollRef.current!;
    const release = () => { navigating.current = false; };
    const events = ['scrollend', 'pointerdown', 'wheel', 'keydown'];
    for (const event of events) root.addEventListener(event, release, { passive: true });
    return () => { for (const event of events) root.removeEventListener(event, release); };
  }, []);

  function navigate(target: Section, focusHeading = true) {
    flushSync(() => setVisitSaved(target === 'Saved'));
    setSection(target);
    const el = appScrollRef.current!;
    // Arrive before the next Tab. Pointer navigation can still glide.
    const behavior = focusHeading ? 'instant' : scrollBehavior();
    navigating.current = 'onscrollend' in el && behavior === 'smooth';
    if (target === 'Scenes') el.scrollTo({ top: 0, behavior });
    else el.querySelector('#' + target)?.scrollIntoView({ behavior, block: 'start' });
    if (focusHeading) document.getElementById(sectionHeadings[target])?.focus({ preventScroll: true });
  }

  // Keep one transport mounted. As it reaches the sticky header the same
  // buttons dock at the bottom, preserving focus and the current audio.
  useEffect(() => {
    const root = appScrollRef.current!;
    const anchor = root.querySelector('.feature-controls')!;
    const header = root.querySelector('header')!;
    let observer: IntersectionObserver;
    const watch = () => {
      observer?.disconnect();
      // The button ring extends beyond the slot. Leave room for it and
      // a small gap before the header, including the phone's safe area.
      const inset = Math.ceil(header.getBoundingClientRect().height) + 16;
      observer = new IntersectionObserver(([entry]) => setInScene(entry.intersectionRatio >= .99), {
        root, rootMargin: `-${inset}px 0px 0px`, threshold: .99,
      });
      observer.observe(anchor);
    };
    const resize = new ResizeObserver(watch);
    resize.observe(header, { box: 'border-box' });
    return () => { resize.disconnect(); observer?.disconnect(); };
  }, []);

  function handleAppScroll(e: React.UIEvent<HTMLDivElement>) {
    const el = e.currentTarget;
    setScrolled(el.scrollTop > 24);
    if (navigating.current) return;
    // Hide the empty state again on return to the player.
    if (visitSaved && el.scrollTop <= 1) setVisitSaved(false);
    const edge = el.querySelector('header')!.getBoundingClientRect().bottom + 40;
    const atEnd = el.scrollTop + el.clientHeight >= el.scrollHeight - 2;
    if (el.querySelector('#Sounds')!.getBoundingClientRect().top < edge || atEnd) setSection('Sounds');
    else if ((el.querySelector('#scene-heading')?.getBoundingClientRect().top ?? Infinity) < edge) setSection('Scenes');
    else if ((el.querySelector('#Saved')?.getBoundingClientRect().top ?? Infinity) < edge) setSection('Saved');
    else setSection('Scenes');
  }

  // Title of the current mix: the loaded scene's name, or a hand-mix summary.
  const mixTitle = useMemo(() => {
    if (activeMixId) {
      const scene = SCENES.find((s) => s.preset.id === activeMixId);
      if (scene) return scene.preset.name;
      const saved = presets.find((p) => p.id === activeMixId);
      if (saved) return saved.name;
    }
    if (activeSounds.length === 0) return '';
    const names = activeSounds.map((s) => s.name);
    return names.length <= 3 ? names.join(' · ') : `${names.slice(0, 2).join(' · ')} +${names.length - 2}`;
  }, [activeMixId, activeSounds, presets]);

  const mixSubtitle = secondsLeft !== null
    ? `${formatCountdown(secondsLeft)} left`
    : `${activeSounds.length} layer${activeSounds.length === 1 ? '' : 's'}`;

  const hasPlayer = activeSounds.length > 0;

  // Connectivity badge: reassurance ("offline — still works"), not a warning.
  const online = useOnline();

  // Refresh into a newer deployed build, but only while nothing is playing.
  useAppUpdate(activeSounds.length === 0);

  const firstStatusRef = useRef(true);
  const startError = toast?.actionLabel === 'retry';
  useEffect(() => {
    if (firstStatusRef.current) { firstStatusRef.current = false; return; }
    // Rolling a failed layer back to disabled can commit after the failure
    // announcement. Keep its message available for as long as Retry is shown.
    if (startError) return;
    if (activeSounds.length === 0) setStatus('stopped');
    else setStatus(isPlaying ? 'playing' : 'paused');
  }, [isPlaying, activeSounds.length, startError]);

  // Reflect playback in the tab title, so the app is findable among many tabs
  // (the awake-but-focused, masking-noise user especially).
  useEffect(() => {
    const base = 'Starlight — Sleep sounds';
    document.title = isPlaying && mixTitle ? `▸ ${mixTitle} · Starlight` : base;
  }, [isPlaying, mixTitle]);

  const tabColor = driftOpen ? '#03060b' : scrolled ? '#091322' : featured.theme;
  useEffect(() => {
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', tabColor);
  }, [tabColor]);

  // Keep the footer clear of the floating mini player. Its height varies with
  // safe-area insets, font scaling, and how the subtitle wraps, so measure the
  // live element rather than guess a fixed gap — the footer padding tracks it.
  useEffect(() => {
    const root = document.documentElement;
    const el = miniPlayerRef.current;
    if (!el) { root.style.removeProperty('--mini-player-h'); return; }
    const update = () => root.style.setProperty('--mini-player-h', `${el.offsetHeight}px`);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => { ro.disconnect(); root.style.removeProperty('--mini-player-h'); };
  }, [hasPlayer, driftOpen]);

  // A swipe should never replace a hand-tuned layer, even after a reload.
  // Master volume and the sleep timer belong to the listener, not the preset.
  const canStep = useMemo(() => {
    if (!selectedScene) return false;
    const preset = selectedScene.preset;
    return presetSoundIds(preset).every(id => {
      const layer = soundState[id];
      const original = preset.state[id];
      if (!layer?.enabled || original.volume !== layer.volume) return false;
      const initial: Record<string, number> = { ...editorDefaults(id), ...original.tuning };
      return Object.entries(editorValuesBySound[id] ?? {}).every(([key, value]) => initial[key] === value);
    });
  }, [selectedScene, soundState, editorValuesBySound]);

  function stepScene(step: number) {
    if (!canStep || !selectedScene) return;
    const { preset } = SCENES[(SCENES.indexOf(selectedScene) + step + SCENES.length) % SCENES.length];
    haptic(8);
    mediaHistory.current.clear();
    if (isPlaying) primeBackgroundAudio();
    void restoreMixerState(enrichPresetState(preset.state), masterVolume, isPlaying);
    syncEditorValues(preset.state);
    setActiveMixId(preset.id);
    setArtworkId(sceneArt[preset.id]?.id ?? preset.id);
    announce(preset.name);
  }

  // Follow scene order, then named mixes. An unsaved mix occupies one
  // extra slot until a fresh selection or Stop. Never start a paused player
  // or reset the listener's master level and timer on a remote skip.
  function skipMedia(direction: -1 | 1) {
    if (!hasPlayer) return;
    const history = mediaHistory.current;
    history.set(activeMixId, { state: bakeForSave(soundState), artworkId: featured.id });
    const queue: (Preset | null)[] = [
      ...SCENES.map(s => s.preset), ...presets.filter(p => presetSoundIds(p).length),
    ];
    if (history.has(null)) queue.push(null);
    const index = queue.findIndex(p => (p?.id ?? null) === activeMixId);
    const next = queue[(index + direction + queue.length) % queue.length];
    const id = next?.id ?? null;
    const previous = history.get(id);
    const state = previous?.state ?? next?.state;
    if (!state) return;
    if (isPlaying) primeBackgroundAudio();
    void restoreMixerState(enrichPresetState(state), masterVolume, isPlaying);
    syncEditorValues(state);
    setActiveMixId(id);
    setArtworkId(next?.artworkId ?? previous?.artworkId ?? next?.id);
    announce(next?.name ?? 'Your mix');
  }

  const summary = scene?.mood ?? (mixNames.slice(0, 3).join(' · ') + (mixNames.length > 3 ? ` +${mixNames.length - 3}` : ''));
  // A loose mix already lists its sounds in the title. Reserve the second
  // line for scene descriptions and the layers of a named mix.
  const mediaSubtitle = activeMixId && summary && summary !== mixTitle ? summary : 'Starlight';
  useMediaSession(mixTitle, mediaSubtitle, featured, isPlaying, hasPlayer, {
    play: () => {
      if (!hasPlayer || isPlaying) return;
      primeBackgroundAudio();
      void playAllActive();
      setIsPaused(false);
    },
    pause: () => { pauseAll(); setIsPaused(true); },
    stop: () => { stopAll(); setIsPaused(false); },
    previous: () => skipMedia(-1),
    next: () => skipMedia(1),
  });

  const custom = !scene;
  const saved = !!scene && favorites.includes(scene.id);
  const customTitle = custom ? presets.find(p => p.id === activeMixId)?.name ?? 'Your mix' : undefined;

  function changeArtwork() {
    if (!selectedScene || !otherPainting) return;
    const { id, name } = selectedScene;
    const alternate = otherPainting !== selectedScene;
    const next = alternate ? [...alternateIds, id] : alternateIds.filter(item => item !== id);
    setAlternateIds(next);
    setArtworkId(otherPainting.id);
    announce(`${alternate ? 'Alternate' : 'Standard'} painting for ${name}`);
    try {
      localStorage.setItem(sceneArtKey, JSON.stringify(next));
    } catch {
      showToast('This artwork choice will only last this session.');
    }
  }

  const toggleFavorite = (id: string) => {
    const remove = favorites.includes(id);
    const next = remove ? favorites.filter(item => item !== id) : [...favorites, id];
    const button = document.activeElement;
    if (button?.matches('.card-heart:focus-visible')) {
      // Moving a card between rows unmounts its button. Keep keyboard users
      // in the same row, falling back to the other heading if it empties.
      const item = button.closest('.scene-item');
      const neighbor = item?.nextElementSibling ?? item?.previousElementSibling;
      requestAnimationFrame(() => {
        const fallback = document.getElementById('scene-heading') ?? document.getElementById('saved-title');
        (neighbor?.querySelector<HTMLButtonElement>('.scene-card') ?? fallback)?.focus({ preventScroll: true });
      });
    }
    setFavorites(next);
    const msg = remove ? 'Removed from Saved' : 'Added to Saved';
    try {
      localStorage.setItem(favoritesKey, JSON.stringify(next));
      announce(msg);
    } catch {
      showToast('Changes to favourites will only last this session.');
    }
  };
  function prepareMix() {
    if (hasPlayer) return;
    const {state, masterVolume} = preview.preset;
    void restoreMixerState(enrichPresetState(state), masterVolume, false);
    syncEditorValues(state);
    setActiveMixId(preview.id);
    setArtworkId(featured.id);
    setIsPaused(true);
  }

  return (
    <>
      <div ref={appScrollRef} data-sky={featured.sceneId ?? featured.id} className={`app${driftOpen ? ' app-quiet' : ''}${hasPlayer ? ' has-player' : ''}${inScene ? ' in-scene' : ''}`} onScroll={handleAppScroll}>
        <header className={scrolled ? 'scrolled' : ''}>
          <a className="skip-link" href="#feature-title" onClick={event => { event.preventDefault(); navigate('Scenes'); }}>
            Skip to player
          </a>
          <a className="skip-link" href="#sounds-title" onClick={event => { event.preventDefault(); navigate('Sounds'); }}>
            Skip to sound library
          </a>
          <div className="topbar">
            <div className="wordmark">
              <button className="moon" aria-label="Starlight home" onClick={event => { handleMoonTap(); navigate('Scenes', event.detail === 0); }}>
                <BrandMark /><span>Starlight</span>
              </button>
            </div>
            <nav aria-label="Main" style={{ '--tab': tabs.findIndex(tab => tab.label === section) } as React.CSSProperties}>
              {tabs.map(({ label, Icon }) => (
                <button key={label} aria-current={section === label ? 'location' : undefined}
                  onClick={event => navigate(label, event.detail === 0)}><Icon aria-hidden="true" size={19} />{label}</button>
              ))}
            </nav>
            <div className="utilities">
              <button className="top-timer" type="button" aria-haspopup="dialog" aria-label="Sleep timer"
                onClick={() => { flushSync(() => setTimerOpen(true)); timerDialog.current?.showModal(); }}>
                <Timer size={20} />{secondsLeft === null ? <span>Sleep timer</span> : formatCountdown(secondsLeft)}
              </button>
              <button type="button" className="expand-art" aria-label="Open drift mode" title="Drift mode"
                onClick={() => { prepareMix(); setDriftOpen(true); }}><Maximize size={21} /></button>
            </div>
          </div>
        </header>
        <main>
          <h1 className="sr-only">Starlight sleep sounds and ambient sound mixer</h1>
          <Feature stepScene={canStep ? stepScene : undefined} animate={isPlaying && !driftOpen && !sheetOpen && !timerOpen}
            player={hasPlayer && !driftOpen && (
              <MiniPlayer
                ref={miniPlayerRef}
                saved={saved}
                onFavorite={scene ? () => toggleFavorite(scene.id) : undefined}
                volume={masterVolume} onVolume={setMasterVolume}
                title={mixTitle}
                subtitle={mixSubtitle}
                isPlaying={isPlaying}
                timerFrac={secondsLeft !== null && timerTotal !== null ? secondsLeft / timerTotal : null}
                onTogglePlay={stableMasterToggle}
                onOpen={stableOpenSheet}
                onSave={handleSaveIntent}
              />
            )}
            scene={featured} onPreview={setPreview} customTitle={customTitle} summary={summary}
            playing={isPlaying} loaded={hasPlayer} dim={skyDim} saved={!custom && saved}
            onPlay={() => hasPlayer ? stableMasterToggle() : stablePlayPreset(preview.preset)}
            onMix={() => { prepareMix(); stableOpenSheet(); }}
            onFavorite={() => scene ? toggleFavorite(scene.id) : handleSaveIntent()} />
          <SavedCollection visiting={visitSaved} presets={presets}
            favorites={favoriteScenes} onFavorite={toggleFavorite} sceneArt={sceneArt}
            currentId={hasPlayer ? activeMixId : null} isPlaying={isPlaying} navigate={navigate}
            onPlay={stablePlayPreset} onEdit={handleEditMix} onDelete={stableDeletePreset} />
          <SceneGallery sceneArt={sceneArt} favorites={favoriteScenes} onFavorite={toggleFavorite}
            featuredId={scene?.id} currentId={activeMixId} playing={isPlaying} onPlay={stablePlayPreset} />

        <section className="section library" id="Sounds" aria-labelledby="sounds-title">
          <div className="section-head">
            <h2 className="section-title" id="sounds-title" tabIndex={-1}>Sound library</h2>
            <span className="section-meta">{visibleSounds.length} {visibleSounds.length === 1 ? 'sound' : 'sounds'}<span className="arrange-hint"> · Hold to rearrange</span></span>
          </div>
          <div className="cat-filters" role="group" aria-label="Filter sounds">
            {CATEGORIES.filter(cat => cat === 'All' || library.some(s => s.category === cat)).map((cat) => {
              const n = activeInCategory(cat);
              const hasCount = n > 0;
              return (
                <button
                  key={cat}
                  type="button"
                  className={`cat-filter${category === cat ? ' active' : ''}`}
                  data-cat={cat}
                  aria-pressed={category === cat}
                  // The badge is a bare numeral, which a screen reader would
                  // read as "Water 1" — 1 what? Spell the count out here and
                  // hide the visual badge from the a11y tree. The visible label
                  // still leads the accessible name (WCAG 2.5.3 Label in Name).
                  aria-label={hasCount ? `${cat}, ${n} in mix` : cat}
                  onClick={() => setCategory(cat)}
                >
                  {cat}
                  {hasCount && <span className="cat-count" aria-hidden="true">{n}</span>}
                </button>
              );
            })}
          </div>

          <div ref={soundsGridRef} className="sounds-grid">
            {visibleSounds.map((sound, i) => (
              <Fragment key={sound.id}>
                <SoundCard
                  sound={sound}
                  enabled={soundState[sound.id]?.enabled ?? false}
                  playing={(soundState[sound.id]?.enabled ?? false) && !isPaused && !(loadingState[sound.id] ?? false)}
                  loading={loadingState[sound.id] ?? false}
                  volume={soundState[sound.id]?.volume ?? defaultVolumeFor(sound.id)}
                  cardIndex={i}
                  cardCount={visibleSounds.length}
                  editorOpen={openEditorSoundId === sound.id}
                  onToggleEditor={stableToggleEditor}
                  onToggle={stableToggleSound}
                  onVolumeChange={stableSetSoundVolume}
                  onMove={moveSound}
                />
                {i === editorInsertAfter && openEditorSoundId && (
                  <div
                    className="sound-editor-inline" data-layer-id={openEditorSoundId}
                    data-cat={SOUND_LIBRARY.find((s) => s.id === openEditorSoundId)?.category}
                  >
                    {/* Stays open on a failure so its line is actually read; the
                        card's tune button closes it like any other editor. */}
                    <ErrorBoundary
                      key={openEditorSoundId}
                      fallback={<div className="sb-loading">couldn’t open these controls; the mix keeps playing</div>}
                    >
                      <Suspense fallback={<div className="sb-loading">opening the controls…</div>}>
                        <LazySoundEditor
                          soundId={openEditorSoundId}
                          active={(soundState[openEditorSoundId]?.enabled ?? false) && !isPaused}
                          onPlay={() => {
                            // Resume the paused mix if the sound is already in it;
                            // otherwise add the sound so the shaping is audible.
                            if (soundState[openEditorSoundId]?.enabled) handleMasterToggle();
                            else void handleSoundToggle(openEditorSoundId);
                          }}
                          initialValues={editorValuesBySound[openEditorSoundId]}
                          onValuesChange={(values) => {
                            setEditorValuesBySound((prev) => ({ ...prev, [openEditorSoundId]: values }));
                            setSoundTuning(openEditorSoundId, values);
                          }}
                          onClose={() => setOpenEditorSoundId(null)}
                        />
                      </Suspense>
                    </ErrorBoundary>
                  </div>
                )}
              </Fragment>
            ))}
          </div>
        </section>
        <CookieNotice show={hasPlayed && !storageAck && !sheetOpen && !driftOpen} onDismiss={ackStorage} />
        </main>

        <footer className="app-footer">
          {!platform.isNative && <InstallPrompt ready={hasPlayed && storageAck} />}
          <div className="footer-rest"><BrandMark /> Starlight</div>
          <div className="footer-meta">
            {/* The reassurance used to live only in a `title`, which never
                reaches a touch user and is announced inconsistently by screen
                readers — so the word "offline" arrived bare, reading as a
                warning in an app that works perfectly well without a network.
                Say it in the document instead, visually hidden. */}
            <span className={`net-badge${online ? '' : ' offline'}`}>
              <span className="net-dot" aria-hidden="true" />
              {online ? 'online' : 'offline'}
              {!online && <span className="sr-only">, everything still works</span>}
            </span>
            <span className="footer-sep" aria-hidden="true">·</span>
            <a className="footer-download" href={platform.isNative ? 'https://starlight.rest/download/' : '/download/'}
              target="_blank" rel="noopener noreferrer">Download</a>
            <span className="footer-sep" aria-hidden="true">·</span>
            <a href="/guide/" target="_blank" rel="noopener noreferrer">Guide</a>
            <span className="footer-sep" aria-hidden="true">·</span>
            <a
              className="footer-privacy"
              href={`${import.meta.env.BASE_URL}privacy.html`}
              target="_blank"
              rel="noopener noreferrer"
            >Privacy</a>
            <span className="footer-sep" aria-hidden="true">·</span>
            <a
              className="footer-terms"
              href={`${import.meta.env.BASE_URL}terms.html`}
              target="_blank"
              rel="noopener noreferrer"
            >Terms</a>
            <span className="footer-sep" aria-hidden="true">·</span>
            {/* The APK opens the website, so its list of affiliates stays current. */}
            <a className="footer-support" href={platform.isNative ? 'https://starlight.rest/support-us/' : '/support-us/'}
              target="_blank" rel="noopener noreferrer">Support us</a>
            <span className="footer-sep" aria-hidden="true">·</span>
            <span className="footer-version">v{version}</span>
          </div>
        </footer>
      </div>

      <dialog ref={timerDialog} aria-label="Sleep timer" className="timer-dialog"
        onClose={event => {
          // Native close restores focus immediately. Keep the contents
          // in place while browsers with top-layer transitions fade out.
          const dialog = event.currentTarget;
          const exiting = dialog.getAnimations?.() ?? [];
          if (!exiting.length) setTimerOpen(false);
          else void Promise.allSettled(exiting.map(a => a.finished)).then(() => {
            if (!dialog.open) setTimerOpen(false);
          });
        }}
        onPointerDown={e => { if (e.target === timerDialog.current) timerDialog.current.close(); }}>
        {timerOpen && <div>
          <TimerControls standalone hasPlayer={hasPlayer} isPlaying={isPlaying}
            secondsLeft={secondsLeft} timerTotal={timerTotal}
            onTimerSelect={s => { stableTimerSelect(s); timerDialog.current?.close(); }}
            onTimerExtend={stableTimerExtend} onTimerClear={() => { stableTimerClear(); timerDialog.current?.close(); }} />
          <button type="button" className="timer-done" onClick={() => timerDialog.current?.close()}>Done</button>
        </div>}
      </dialog>

      {sheetMounted && (
        <Suspense fallback={null}>
          <LazyNowPlayingSheet
            open={sheetOpen}
            onClose={stableCloseSheet}
            startSaving={sheetStartSaving}
            artwork={featured}
            otherPainting={otherPainting}
            onChangeArtwork={changeArtwork}
            title={mixTitle || 'your mix'}
            activeSounds={activeSounds}
            soundState={soundState}
            isPlaying={isPlaying}
            onTogglePlay={stableMasterToggle}
            onSoundVolume={stableSetSoundVolume}
            onRemoveSound={stableRemoveLayer}
            masterVolume={masterVolume}
            onMasterVolume={setMasterVolume}
            secondsLeft={secondsLeft}
            timerTotal={timerTotal}
            onTimerSelect={stableTimerSelect}
            onTimerExtend={stableTimerExtend}
            onTimerClear={stableTimerClear}
            onClearMix={stableStopMix}
            onDrift={stableDriftFromSheet}
            onSave={stableSaveMix}
            onAddSound={() => {
              stableCloseSheet();
              setCategory('All');
              navigate('Sounds', false);
              requestAnimationFrame(() => document.getElementById('sounds-title')?.focus({ preventScroll: true }));
            }}
            mutedIds={mutedIds}
            soloIds={soloIds}
            onToggleMute={toggleMute}
            onToggleSolo={toggleSolo}
            sleepSafe={sleepSafe}
            onSleepSafe={setSleepSafe}
          />
        </Suspense>
      )}

      {driftMounted && (
        <Suspense fallback={null}>
          <LazyDriftMode sceneId={featured.id}
            title={mixTitle} timerTotal={timerTotal}
            art={featured.cover} portrait={featured.bedside ?? featured.portrait}
            open={driftOpen}
            onClose={stableDriftClose}
            isPlaying={isPlaying}
            onTogglePlay={stableMasterToggle}
            onStop={stableDriftStop}
            mixNames={mixNames}
            secondsLeft={secondsLeft}
          />
        </Suspense>
      )}

      {toast && (
        <Toast
          key={toast.id}
          message={toast.message}
          actionLabel={toast.actionLabel}
          onAction={toast.onAction}
          onDismiss={dismissToast}
          onHold={holdToast}
          onRelease={releaseToast}
        />
      )}

      <div className="sr-only" role="status" aria-live="polite">{status}</div>
    </>
  );
}
