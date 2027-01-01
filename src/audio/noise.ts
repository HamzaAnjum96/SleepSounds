// The audio thread and the offline renderer share the same filter kernels.
// All poles use Hz at the current sample rate and keep their state across
// render quanta. No sample buffers, random blocks or LFOs are replayed.
export type Colour = 'white' | 'pink' | 'brown';
export const controls = {
  white: ['brightness', 'depth', 'texture'],
  pink: ['warmth', 'focus', 'air'],
  brown: ['depth', 'rumble', 'smoothness'],
} as const;
export const defaults = {
  white: [0.32, 0.58, 0.22],
  pink: [0.7, 0.35, 0.2],
  brown: [0.72, 0.2, 0.78],
} as const;

function pole(rate: number, hz: number) {
  return 1 - Math.exp(-2 * Math.PI * hz / rate);
}

// A sum of lowpasses spaced two octaves apart. Doubling the weight
// every two octaves approximates the 1/f power spectrum of pink noise.
class PinkBank {
  private a = 0; private b = 0; private c = 0;
  private d = 0; private e = 0; private f = 0;
  private readonly rates: number[];
  constructor(sr: number) {
    this.rates = [13, 52, 208, 832, 3328, 13312].map(hz => pole(sr, hz));
  }
  next(x: number, warmth: number, focus: number): number {
    const k = this.rates;
    this.a += k[0] * (x - this.a);
    this.b += k[1] * (x - this.b);
    this.c += k[2] * (x - this.c);
    this.d += k[3] * (x - this.d);
    this.e += k[4] * (x - this.e);
    this.f += k[5] * (x - this.f);
    return (this.a * 32 + this.b * 16) * (.66 + .58 * warmth) +
      this.c * 8 + (this.d * 4 + this.e * 2) * (.78 + .48 * focus) + this.f + .28 * x;
  }
}

// Leave headroom on long streams without applying gain to every little
// variation. Below the knee the coloured noise passes through unchanged.
function limit(x: number) {
  const excess = Math.abs(x) - .58;
  return excess <= 0 ? x : Math.sign(x) * (.58 + excess / (1 + 3 * excess));
}

export class NoiseVoice {
  private readonly midBank: PinkBank;
  private readonly sideBank: PinkBank;
  private readonly sideCut: number;
  private readonly bassCut: number;
  private readonly rateGain: number;
  private mid = 0;
  private midTop = 0;
  private sideTop = 0;
  private side = 0;
  private midBass = 0;
  private sideBass = 0;
  private sub = 0;
  private body = 0;
  private readonly colour: Colour;
  private readonly sr: number;
  private readonly random: () => number;

  constructor(colour: Colour, sr: number, random: () => number) {
    this.colour = colour;
    this.sr = sr;
    this.random = random;
    this.midBank = new PinkBank(sr);
    this.sideBank = new PinkBank(sr);
    this.sideCut = pole(sr, 780);
    this.bassCut = pole(sr, 29);
    this.rateGain = Math.sqrt(sr / 32000);
  }

  render(left: Float32Array, right: Float32Array, a: number, b: number, c: number) {
    const random = this.random;
    const sr = this.sr;
    if (this.colour === 'brown') {
      // A leaky integrator follows a second-order subsonic cut. A
      // centred bass bed survives phone speakers without stereo bass.
      const leak = pole(sr, 74 - 44 * a);
      const rumble = pole(sr, 68 + 115 * b);
      const top = pole(sr, 2050 - 1400 * c);
      const gain = 4.2 * Math.sqrt(.009 / leak) * (1 + .16 * b);
      for (let i = 0; i < left.length; i++) {
        const x = random() * 2 - 1;
        this.sub += this.bassCut * (x - this.sub);
        this.midBass += this.bassCut * (x - this.sub - this.midBass);
        this.mid += leak * (x - this.sub - this.midBass - this.mid);
        this.body += rumble * (this.mid - this.body);
        this.side += top * (this.mid + b * .48 * (this.body - this.mid) - this.side);
        left[i] = right[i] = limit(gain * this.side);
      }
      return;
    }

    const pink = this.colour === 'pink';
    const low = pole(sr, pink ? 59 - 36 * a : 163 - 141 * b);
    const high = pole(sr, pink ? 3000 + c * 6900 : 2500 + a * 8400);
    const width = pink ? .68 : .48 + .30 * c;
    // Compensate the two-pole white bed for the bandwidth of the
    // requested filter, so brightness does not double as a volume slider.
    const q = 1 - high;
    const whitePower = high * (1 + q * q) / (1 + q) ** 3;
    const gain = pink ? .052 * this.rateGain : .245 / Math.sqrt(whitePower * (1 + width * width));
    for (let i = 0; i < left.length; i++) {
      // Independent side excitation: adding L and R cancels only the
      // ambience, never a delayed copy of the centre signal.
      const x = random() * 2 - 1;
      const y = random() * 2 - 1;
      const mid = pink ? this.midBank.next(x, a, b) : x;
      const side = pink ? this.sideBank.next(y, a, b) : y;
      this.midBass += low * (mid - this.midBass);
      this.sideBass += this.sideCut * (side - this.sideBass);
      this.mid += high * (mid - this.midBass - this.mid);
      this.side += high * (side - this.sideBass - this.side);
      this.midTop += high * (this.mid - this.midTop);
      this.sideTop += high * (this.side - this.sideTop);
      left[i] = limit(gain * (this.midTop + width * this.sideTop));
      right[i] = limit(gain * (this.midTop - width * this.sideTop));
    }
  }
}
