// Fixed-frequency biquads for the ambient worklet and the WAV renderer.
// Each instance holds its own history, including across slider edits.
export class Filter {
  private readonly b0: number;
  private readonly b1: number;
  private readonly b2: number;
  private readonly a1: number;
  private readonly a2: number;
  private z1 = 0;
  private z2 = 0;

  constructor(rate: number, kind: 'high' | 'low' | 'band', hz: number, q: number) {
    const angle = 2 * Math.PI * Math.min(hz / rate, .45);
    const cos = Math.cos(angle);
    const alpha = Math.sin(angle) / (2 * q);
    const k = 1 / (1 + alpha);
    this.a1 = -2 * cos * k;
    this.a2 = (1 - alpha) * k;
    if (kind === 'band') {
      this.b0 = alpha * k;
      this.b1 = 0;
      this.b2 = -this.b0;
    } else {
      const sign = kind === 'low' ? 1 : -1;
      this.b0 = this.b2 = (1 - sign * cos) * k * .5;
      this.b1 = 2 * sign * this.b0;
    }
  }

  sample(x: number) {
    const y = this.b0 * x + this.z1;
    this.z1 = this.b1 * x - this.a1 * y + this.z2;
    this.z2 = this.b2 * x - this.a2 * y;
    return y;
  }
}

// Band-pass with unit RMS for uniform noise in [-1, 1]. When two
// identical stages are cascaded, use 'band' on the second for its
// narrower input spectrum.
export class NoiseBand {
  private readonly a: number;
  private readonly b: number;
  private readonly gain: number;
  private z1 = 0;
  private z2 = 0;

  constructor(rate: number, hz: number, q: number, input: 'uniform' | 'band' = 'uniform') {
    const w = 2 * Math.PI * hz / rate;
    const alpha = Math.sin(w) / (2 * q);
    const k = alpha / (1 + alpha);
    this.a = 2 * Math.cos(w) / (1 + alpha);
    this.b = (alpha - 1) / (1 + alpha);
    this.gain = input === 'band' ? Math.SQRT2 * k : Math.sqrt(3 * k);
  }

  sample(x: number) {
    const input = this.gain * x;
    const y = input + this.z1;
    this.z1 = this.z2 + this.a * y;
    this.z2 = this.b * y - input;
    return y;
  }
}

// One natural frequency of something struck or slipping. The response starts
// on a zero crossing, so even a hard knock begins rounded. An impulse of 1
// rings at a peak close to 1 whatever the pitch, decay or sample rate.
export class Mode {
  private a = 0;
  private b = 0;
  private drive = 0;
  private y1 = 0;
  private y2 = 0;

  tune(rate: number, hz: number, seconds: number) {
    const angle = 2 * Math.PI * hz / rate;
    const r = Math.exp(-1 / (seconds * rate));
    this.a = 2 * r * Math.cos(angle);
    this.b = -r * r;
    this.drive = Math.sin(angle);
  }

  sample(force: number) {
    const y = this.a * this.y1 + this.b * this.y2 + this.drive * force;
    this.y2 = this.y1;
    this.y1 = y;
    return y;
  }

  /** Whether any sound is left. Once it is far too faint to hear, stop dead. */
  ringing() {
    if (Math.abs(this.y1) + Math.abs(this.y2) > 1e-7) return true;
    this.y1 = this.y2 = 0;
    return false;
  }
}
