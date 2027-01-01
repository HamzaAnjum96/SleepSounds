import type { MixerSource } from './sources';

const OVERLAP_MS = 950;
const MAX_HOLD_MS = 1800;

/** The latest slider/mute/timer level and the start/stop envelope are
 *  independent. A pending render must stay silent, and a fade must never
 *  restore an old volume the listener just turned down. */
export class LayerFader {
  private timer: ReturnType<typeof setInterval> | null = null;
  private waiting: ReturnType<typeof setTimeout> | null = null;
  private leaving = false;
  private level = 0;
  private master = 1;
  private envelope = 0;

  constructor(readonly source: MixerSource) {}

  setLevel(value: number) {
    if (this.level === value) return;
    this.level = value;
    this.apply();
  }

  setMaster(value: number, enabled: boolean) {
    // A departing layer still follows reductions in the timer or master
    // volume, but a louder incoming preset must never boost its tail.
    const next = enabled ? value : Math.min(this.master, value);
    if (this.master === next) return;
    this.master = next;
    this.apply();
  }

  get audible() {
    return !this.source.paused && this.source.volume > 0;
  }

  private apply() {
    this.source.volume = this.level * this.master * this.envelope;
  }

  private cancel() {
    if (this.timer !== null) clearInterval(this.timer);
    if (this.waiting !== null) clearTimeout(this.waiting);
    this.timer = null;
    this.waiting = null;
    this.leaving = false;
  }

  silence() {
    this.cancel();
    this.envelope = 0;
    this.apply();
  }

  // Start slowly, stop responsively. Use elapsed time so background timer
  // throttling cannot turn a short fade into tens of seconds.
  private fade(duration: number, curve: (t: number) => number, done?: () => void) {
    this.cancel();
    const start = performance.now();
    this.timer = setInterval(() => {
      const t = Math.min(1, (performance.now() - start) / duration);
      this.envelope = curve(t);
      this.apply();
      if (t === 1) {
        this.cancel();
        done?.();
      }
    }, 25);
  }

  fadeIn(sceneChange = false) {
    if (!sceneChange) {
      this.fade(1600, t => t * t);
      return;
    }
    const from = this.envelope;
    // Shared sources keep playing, including a layer the listener picked
    // again partway through its fade out.
    if (from === 1) this.cancel();
    else this.fade(OVERLAP_MS, t => from + (1 - from) * Math.sin(t * Math.PI / 2));
  }

  /** Hold a scene at its present level until the first replacement starts.
   *  A stalled decoder cannot leave the old mix playing indefinitely. */
  holdForScene() {
    if (this.leaving) return;
    this.cancel();
    const release = () => {
      if (this.waiting === hold) this.fadeOut(true);
    };
    const hold = setTimeout(release, MAX_HOLD_MS);
    this.waiting = hold;
    return release;
  }

  cancelHold() {
    if (this.waiting !== null) this.fadeOut();
  }

  fadeOut(sceneChange = false) {
    const from = this.envelope;
    if (!this.audible) {
      // In particular, cancel a not-yet-started play immediately.
      this.silence();
      this.source.stop();
      return;
    }
    const curve = sceneChange ? (t: number) => Math.cos(t * Math.PI / 2) : (t: number) => 1 - t;
    this.fade(sceneChange ? OVERLAP_MS : 700, t => t === 1 ? 0 : from * curve(t), () => this.source.stop());
    this.leaving = true;
  }
}
