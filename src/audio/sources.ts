// starlight — the audio engine, free of React. Mixer sources (crossfaded WAV
// loops and live AudioWorklet generators with a WAV fallback) and the factory
// that builds the right one per sound. The React hook orchestrates these.

import type { Sound } from '../types';
import { generateSoundWav } from '../data';
import { LOOP_OVERLAP_S } from './dsp';
import { getAudioContext, resumeAudio, createLayerBus, applyLayerShaping, type LayerBus } from './graph';

/** Per-layer spectral shaping target (set by the mixer's masking logic). */
export interface Shaping { gainDb: number; lpHz: number; shelfDb: number; }
const TRANSPARENT: Shaping = { gainDb: 0, lpHz: 20000, shelfDb: 0 };

const RETUNE_OVERLAP_S = 0.4;
const RAMP_SEGMENTS = 32;

/** One side of a two-element loop. Separate the overlap envelope from the
 *  listener's level. Web Audio runs the transition on the audio clock, even
 *  if the browser throttles JS timers. The direct-element fallback applies
 *  the same curve using the current volume on every change. */
class Deck {
  readonly el: HTMLAudioElement;
  private node: MediaElementAudioSourceNode | null = null;
  private gain: GainNode | null = null;
  private weight = 0;

  constructor(url: string, bus: LayerBus | null, check: () => void) {
    this.el = new Audio(url);
    this.el.preload = 'auto';
    this.el.addEventListener('timeupdate', check);
    this.el.addEventListener('ended', check);
    if (bus) {
      try {
        const c = getAudioContext();
        const gain = new GainNode(c, { gain: 0 });
        gain.connect(bus.input);
        this.node = c.createMediaElementSource(this.el);
        this.node.connect(gain);
        this.gain = gain;
      } catch { /* direct media playback */ }
    }
  }

  get routed() { return this.gain !== null; }

  setDirectVolume(level: number) {
    if (!this.gain) this.el.volume = this.weight * level;
  }

  setWeight(weight: number, level: number) {
    this.weight = weight;
    if (this.gain) {
      const param = this.gain.gain;
      param.cancelScheduledValues(0);
      param.setValueAtTime(weight, getAudioContext().currentTime);
    } else this.setDirectVolume(level);
  }

  ramp(start: number, duration: number, curve: (angle: number) => number) {
    if (!this.gain) return;
    const param = this.gain.gain;
    param.setValueAtTime(curve(0), start);
    // Piecewise-linear equal-power curve. Unlike setValueCurveAtTime, these
    // events can be cancelled mid-ramp on engines without cancelAndHoldAtTime.
    for (let i = 1; i <= RAMP_SEGMENTS; i++) {
      const t = i / RAMP_SEGMENTS;
      param.linearRampToValueAtTime(curve(t * Math.PI / 2), start + t * duration);
    }
  }

  destroy(check: () => void) {
    this.el.removeEventListener('timeupdate', check);
    this.el.removeEventListener('ended', check);
    this.el.pause();
    this.node?.disconnect();
    this.gain?.disconnect();
    this.el.src = '';
  }
}

interface MixerSource {
  volume: number;
  readonly paused: boolean;
  swapUrl?: (newUrl: string) => void;
  /** Live k-rate control for worklet-backed sounds. */
  setParams?: (values: Record<string, number>) => void;
  /** Per-layer spectral shaping (masking): darken / shelve / trim this layer. */
  setShaping?: (s: Shaping) => void;
  play(): Promise<void>;
  pause(): void;
  stop(): void;
  destroy(): void;
}

class CrossfadeAudio implements MixerSource {
  private url: string | null = null;
  // getUrl() returns a memoized default shared by new instances. We own
  // only retunes, and can release them once neither player still needs them.
  private retunes = new Set<string>();
  private decks: [Deck, Deck] | null = null;
  private current = 0;
  private level = 0;
  private active = false;
  private starting = false;
  private layerBus: LayerBus | null = null;
  private shaping: Shaping = TRANSPARENT;
  private seamTimer: ReturnType<typeof setTimeout> | null = null;
  private finishTimer: ReturnType<typeof setTimeout> | null = null;
  private directTimer: ReturnType<typeof setInterval> | null = null;
  // A play still awaiting its first render or a handoff awaiting play() must
  // stand down if the user pauses, stops or destroys the layer in the meantime.
  private intent = 0;
  private crossing = false;

  constructor(private getUrl: () => Promise<string>) {}

  private createDecks(url: string) {
    try {
      this.layerBus = createLayerBus();
      this.layerBus.input.gain.value = this.level;
      applyLayerShaping(getAudioContext(), this.layerBus, this.shaping);
    } catch { this.layerBus = null; }
    this.decks = [
      new Deck(url, this.layerBus, this.check),
      new Deck(url, this.layerBus, this.check),
    ];
  }

  setShaping(s: Shaping) {
    this.shaping = s;
    if (this.layerBus) applyLayerShaping(getAudioContext(), this.layerBus, s);
  }

  get volume() { return this.level; }
  set volume(v: number) {
    this.level = Math.max(0, Math.min(1, v));
    // A single smooth gain controls both decks, including on mobile browsers
    // that ignore writes to HTMLMediaElement.volume.
    this.layerBus?.input.gain.setTargetAtTime(this.level, getAudioContext().currentTime, 0.012);
    this.decks?.forEach(deck => deck.setDirectVolume(this.level));
  }

  get paused() { return !this.active; }

  async play() {
    if (this.active) return resumeAudio();
    const intent = ++this.intent;
    await resumeAudio();
    if (intent !== this.intent) return;
    if (!this.url) {
      const initial = await this.getUrl();
      if (intent !== this.intent) return;
      // A retune may have arrived while the default WAV was rendering.
      this.url ??= initial;
    }
    if (!this.decks) this.createDecks(this.url);
    const primary = this.decks![this.current];
    primary.setWeight(1, this.level);
    this.starting = true;
    try {
      await primary.el.play();
    } finally {
      if (intent === this.intent) this.starting = false;
    }
    if (intent !== this.intent) return;
    this.active = true;
    if (primary.el.src !== this.url) void this.crossfade();
    else this.check();
  }

  // Wake once near the seam rather than polling 8 times a second per layer.
  // Media events cover metadata loading, seeking and delayed background timers.
  private check = () => {
    if (!this.active || !this.decks || this.crossing) return;
    const el = this.decks[this.current].el;
    if ((el.paused && !el.ended) || !Number.isFinite(el.duration) || el.duration <= 0) return;
    const delay = el.duration - el.currentTime - LOOP_OVERLAP_S;
    if (delay <= 0) {
      void this.crossfade();
    } else if (this.seamTimer === null) {
      this.seamTimer = setTimeout(() => {
        this.seamTimer = null;
        this.check();
      }, Math.max(20, delay * 1000));
    }
  };

  private cancelOverlap() {
    if (this.seamTimer !== null) clearTimeout(this.seamTimer);
    if (this.finishTimer !== null) clearTimeout(this.finishTimer);
    if (this.directTimer !== null) clearInterval(this.directTimer);
    this.seamTimer = this.finishTimer = this.directTimer = null;
    this.crossing = false;
  }

  private async crossfade() {
    if (!this.decks || !this.url || this.crossing) return;
    this.crossing = true;
    const intent = this.intent;
    const outgoing = this.decks[this.current];
    const incoming = this.decks[1 - this.current];
    const swap = outgoing.el.src !== this.url;
    if (incoming.el.src !== this.url) incoming.el.src = this.url;
    this.releaseUnused();
    incoming.el.currentTime = 0;
    incoming.setWeight(0, this.level);
    try {
      // Do not fade out the audible side until the other is actually ready.
      await incoming.el.play();
    } catch {
      if (intent !== this.intent) return;
      this.cancelOverlap();
      // A browser may refuse a second element. Keep the working one and
      // rewind it at the seam rather than fading the whole layer to silence.
      if (outgoing.el.duration - outgoing.el.currentTime <= LOOP_OVERLAP_S) {
        outgoing.el.currentTime = 0;
        if (outgoing.el.paused) {
          try { await outgoing.el.play(); }
          catch { if (intent === this.intent) this.active = false; }
        }
      }
      this.check();
      return;
    }
    if (intent !== this.intent) return;

    const remaining = outgoing.el.duration - outgoing.el.currentTime;
    const overlap = swap ? RETUNE_OVERLAP_S : LOOP_OVERLAP_S;
    // Include the incoming decoder's start latency and late timer delivery.
    const duration = Number.isFinite(remaining) ? Math.max(0, Math.min(overlap, remaining)) : overlap;
    const finish = () => {
      this.cancelOverlap();
      incoming.setWeight(1, this.level);
      outgoing.setWeight(0, this.level);
      outgoing.el.pause();
      outgoing.el.currentTime = 0;
      this.current = 1 - this.current;
      // A second slider change during a handoff waits its turn. Only the
      // newest one matters, and no audible element is cut off mid-ramp.
      if (incoming.el.src !== this.url) void this.crossfade();
      else {
        if (outgoing.el.src !== this.url) outgoing.el.src = this.url;
        this.releaseUnused();
        this.check();
      }
    };
    if (duration < 0.01) { finish(); return; }
    if (outgoing.routed || incoming.routed) {
      const start = getAudioContext().currentTime;
      outgoing.ramp(start, duration, Math.cos);
      incoming.ramp(start, duration, Math.sin);
    }
    if (!outgoing.routed || !incoming.routed) {
      const start = performance.now();
      this.directTimer = setInterval(() => {
        const angle = Math.min(1, (performance.now() - start) / (duration * 1000)) * Math.PI / 2;
        if (!outgoing.routed) outgoing.setWeight(Math.cos(angle), this.level);
        if (!incoming.routed) incoming.setWeight(Math.sin(angle), this.level);
      }, 20);
    }
    this.finishTimer = setTimeout(finish, duration * 1000);
  }

  private releaseUnused() {
    for (const url of this.retunes) {
      if (url === this.url || this.decks?.some(deck => deck.el.src === url)) continue;
      URL.revokeObjectURL(url);
      this.retunes.delete(url);
    }
  }

  private syncPausedDecks() {
    if (!this.decks || !this.url) return;
    for (const deck of this.decks) {
      if (deck.el.src !== this.url) deck.el.src = this.url;
    }
  }

  swapUrl(newUrl: string) {
    if (this.url === newUrl) return;
    this.retunes.add(newUrl);
    this.url = newUrl;
    if (this.active) void this.crossfade();
    // Replacing src during play() would abort that very start.
    else if (!this.starting) this.syncPausedDecks();
    this.releaseUnused();
  }

  pause() {
    this.intent++;
    this.active = this.starting = false;
    this.cancelOverlap();
    this.decks?.forEach(deck => {
      deck.el.pause();
      deck.setWeight(0, this.level);
    });
    this.syncPausedDecks();
    this.releaseUnused();
  }

  stop() {
    this.pause();
    this.decks?.forEach(deck => { deck.el.currentTime = 0; });
    this.current = 0;
  }

  destroy() {
    this.pause();
    this.decks?.forEach(deck => deck.destroy(this.check));
    this.decks = null;
    if (this.layerBus) {
      this.layerBus.input.disconnect();
      this.layerBus.lp.disconnect();
      this.layerBus.shelf.disconnect();
      this.layerBus.output.disconnect();
      this.layerBus = null;
    }
    this.url = null;
    this.releaseUnused();
  }
}

/**
 * Configuration for a real-time AudioWorklet generator. These sounds are
 * synthesised live (event-based: drops, claps, leaf bursts) rather than looped
 * from a pre-rendered WAV, which is what makes them read as the real thing.
 */
interface WorkletConfig {
  module: string;                       // Vite URL or public/worklets filename
  processor: string;                    // registerProcessor name
  params: Record<string, number>;       // initial AudioParam values (excl. running)
  /** Maps the 3-slider editor keys to worklet param names (identity if omitted). */
  paramMap?: Record<string, string>;
}

/** The shared engine AudioContext (worklets + WAV both run on it now), plus a
 *  per-module load promise so each worklet file is fetched and registered once. */
const getWorkletCtx = getAudioContext;
const workletModulePromises = new Map<string, Promise<void>>();

function loadWorkletModule(ctx: AudioContext, module: string): Promise<void> {
  let p = workletModulePromises.get(module);
  if (!p) {
    const url = module.startsWith('/') ? module : `${import.meta.env.BASE_URL}worklets/${module}`;
    p = ctx.audioWorklet.addModule(url);
    workletModulePromises.set(module, p);
  }
  return p;
}

/** Generic real-time worklet generator with a `running` on/off param and live
 *  k-rate parameter control. */
class WorkletSource implements MixerSource {
  private gainNode: GainNode | null = null;
  private node: AudioWorkletNode | null = null;
  private layerBus: LayerBus | null = null;
  private _volume = 0;
  private _shaping: Shaping = TRANSPARENT;
  private started = false;
  private playing = false;
  private pending: Record<string, number> | null = null;
  /** Bumped by every play / pause / destroy (see CrossfadeAudio._intent). */
  private intent = 0;

  constructor(private cfg: WorkletConfig) {}

  private async ensureNode(intent: number) {
    const ctx = getWorkletCtx();
    await loadWorkletModule(ctx, this.cfg.module);
    if (intent !== this.intent || this.node) return;

    this.node = new AudioWorkletNode(ctx, this.cfg.processor, {
      numberOfInputs: 0,
      numberOfOutputs: 1,
      outputChannelCount: [2],
      parameterData: { ...this.cfg.params, running: 0 },
    });
    this.gainNode = new GainNode(ctx, { gain: 0 });
    this.node.connect(this.gainNode);
    // Through this layer's bus (lowpass / shelf / trim) into the shared master
    // bus — so the live worklet sounds are EQ'd and gain-staged with the rest.
    this.layerBus = createLayerBus();
    applyLayerShaping(ctx, this.layerBus, this._shaping);
    this.gainNode.connect(this.layerBus.input);
    if (this.pending) { this.applyParams(this.pending); this.pending = null; }
  }

  setShaping(s: Shaping) {
    this._shaping = s;
    if (this.layerBus) applyLayerShaping(getWorkletCtx(), this.layerBus, s);
  }

  private applyParams(values: Record<string, number>) {
    if (!this.node) { this.pending = { ...this.pending, ...values }; return; }
    const ctx = getWorkletCtx();
    const map = this.cfg.paramMap;
    for (const [k, v] of Object.entries(values)) {
      const name = map?.[k] ?? k;
      this.node.parameters.get(name)?.setTargetAtTime(v, ctx.currentTime, 0.05);
    }
  }

  setParams(values: Record<string, number>) { this.applyParams(values); }

  get volume() { return this._volume; }
  set volume(v: number) {
    this._volume = v;
    if (!this.gainNode) return;
    this.gainNode.gain.setTargetAtTime(v, getWorkletCtx().currentTime, 0.05);
  }

  get paused() { return !this.playing; }

  async play() {
    const intent = ++this.intent;
    const ctx = getWorkletCtx();
    // Unlock during the tap, before waiting on the worklet module. A browser
    // requiring user activation can refuse a resume after the network turn.
    await Promise.all([ctx.resume(), this.ensureNode(intent)]);
    // Paused or stopped while the module was loading: stay silent.
    if (intent !== this.intent) return;
    this.started = true;
    this.playing = true;
    this.node?.parameters.get('running')?.setValueAtTime(1, ctx.currentTime);
    this.gainNode?.gain.setTargetAtTime(this._volume, ctx.currentTime, 0.05);
  }

  pause() {
    this.intent++;
    if (!this.started) return;
    this.playing = false;
    // The worklet fades itself to silence on running=0; no hard gain cut.
    this.node?.parameters.get('running')?.setValueAtTime(0, getWorkletCtx().currentTime);
  }

  stop() { this.pause(); }

  destroy() {
    this.intent++;
    this.playing = false;
    this.node?.parameters.get('running')?.setValueAtTime(0, getWorkletCtx().currentTime);
    this.node?.disconnect();
    this.gainNode?.disconnect();
    if (this.layerBus) {
      try {
        this.layerBus.input.disconnect();
        this.layerBus.lp.disconnect();
        this.layerBus.shelf.disconnect();
        this.layerBus.output.disconnect();
      } catch { /* already gone */ }
      this.layerBus = null;
    }
    this.node = null;
    this.gainNode = null;
    this.started = false;
  }
}

/** A worklet primary with the pre-rendered WAV as a safety net: if the worklet
 *  fails to load (old browser, blocked module), playback falls back seamlessly. */
class WorkletWithFallback implements MixerSource {
  private primary: WorkletSource;
  private fallback: CrossfadeAudio;
  private active: MixerSource;
  private _volume = 0;
  private failedOver = false;
  private readonly soundId: string;
  private settings: Record<string, number>;
  private rendered: Record<string, number>;
  private retuneTimer?: ReturnType<typeof setTimeout>;
  private pendingRender?: Promise<void>;
  private disposed = false;
  /** Bumped by every play / pause / stop, so a failover that lands after the
   *  layer was switched off doesn't start the fallback behind the user's back. */
  private intent = 0;

  constructor(soundId: string, cfg: WorkletConfig, getFallbackUrl: () => Promise<string>) {
    this.soundId = soundId;
    this.rendered = this.settings = cfg.params;
    this.primary = new WorkletSource(cfg);
    this.fallback = new CrossfadeAudio(getFallbackUrl);
    this.active = this.primary;
  }

  get volume() { return this._volume; }
  set volume(v: number) { this._volume = v; this.active.volume = v; }
  get paused() { return this.active.paused; }

  async play() {
    const intent = ++this.intent;
    this.active.volume = this._volume;
    if (this.failedOver) return this.playFallback(intent);
    try {
      await this.primary.play();
    } catch {
      if (intent !== this.intent) return;
      this.failedOver = true;
      this.primary.destroy();
      this.active = this.fallback;
      this.active.volume = this._volume;
      await this.playFallback(intent);
    }
  }

  // A failed module used to silently discard all scene and editor settings.
  // Retune through the same worker and two-deck handoff as a WAV-only layer.
  private async playFallback(intent: number) {
    while (!this.disposed && intent === this.intent && this.rendered !== this.settings) {
      await this.retune();
    }
    if (!this.disposed && intent === this.intent) await this.fallback.play();
  }

  private retune() {
    if (this.pendingRender) return this.pendingRender;
    const requested = this.settings;
    this.pendingRender = generateSoundWav(this.soundId, requested).then(url => {
      if (!url) throw new Error('Missing fallback for ' + this.soundId);
      if (this.disposed || this.settings !== requested) {
        URL.revokeObjectURL(url);
        return;
      }
      this.fallback.swapUrl(url);
      this.rendered = requested;
    }).finally(() => { this.pendingRender = undefined; });
    return this.pendingRender;
  }

  setParams(values: Record<string, number>) {
    if (this.disposed || Object.keys(values).every(k => this.settings[k] === values[k])) return;
    this.settings = { ...this.settings, ...values };
    if (!this.failedOver) { this.primary.setParams(values); return; }
    clearTimeout(this.retuneTimer);
    this.retuneTimer = setTimeout(async () => {
      try {
        if (this.pendingRender) await this.pendingRender;
        if (!this.disposed && this.rendered !== this.settings) await this.retune();
      } catch { /* Retain the current loop. A later play retries the render. */ }
    }, 300);
  }

  setShaping(s: Shaping) {
    // Shape whichever path is (or will be) active.
    this.primary.setShaping?.(s);
    this.fallback.setShaping?.(s);
  }

  swapUrl(newUrl: string) {
    if (this.failedOver) this.fallback.swapUrl(newUrl);
  }

  pause() { this.intent++; this.active.pause(); }
  stop() { this.intent++; this.active.stop(); }
  destroy() {
    this.disposed = true;
    clearTimeout(this.retuneTimer);
    this.intent++;
    this.primary.destroy();
    this.fallback.destroy();
  }
}

const makeSource = (sound: Sound): MixerSource => {
  // One factory for both kinds; the generator closures stay lazy, so no WAV is
  // synthesized until a source actually needs to play it.
  const s = sound.source;
  if (s.mode === 'worklet') {
    return new WorkletWithFallback(sound.id, { module: s.module, processor: s.processor, params: s.params }, s.fallback);
  }
  return new CrossfadeAudio(s.make);
};


export { makeSource };
export type { MixerSource };
