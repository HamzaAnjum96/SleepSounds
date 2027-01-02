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

const STEP = 128;

export class NoiseVoice {
  private remaining = 0;
  private readonly ease: number;
  private started = false;
  private a = 0;
  private b = 0;
  private c = 0;
  private low = 0;
  private high = 0;
  private width = 0;
  private gain = 0;
  private rumble = 0;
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
    this.ease = 1 - Math.exp(-STEP / (.065 * sr));
    this.sr = sr;
    this.random = random;
    this.midBank = new PinkBank(sr);
    this.sideBank = new PinkBank(sr);
    this.sideCut = pole(sr, 780);
    this.bassCut = pole(sr, 36);
    this.rateGain = Math.sqrt(sr / 32000);
  }

  // Ease the colour itself when a preset changes. Keeping the same
  // noise and filter histories avoids a click or a second layer.
  private advance(a: number, b: number, c: number) {
    const mix = this.started ? this.ease : 1;
    this.started = true;
    this.a += mix * (a - this.a);
    this.b += mix * (b - this.b);
    this.c += mix * (c - this.c);
    const { sr, colour } = this;
    if (colour === 'brown') {
      // Contain sub-bass and spread a little more of the weight above
      // 100 Hz. A mono speaker can carry this part of the roll.
      this.low = pole(sr, 80 - 43 * this.a);
      this.rumble = pole(sr, 86 + 110 * this.b);
      this.high = pole(sr, 1910 - 1220 * this.c);
      this.gain = 4.22 * Math.sqrt(.009 / this.low) * (1 + .12 * this.b);
    } else if (colour === 'pink') {
      // Keep the middle octaves even, with less edge on the airy presets.
      this.low = pole(sr, 63 - 35 * this.a);
      this.high = pole(sr, 2590 + this.c * 5200);
      this.width = .64;
      this.gain = .052 * this.rateGain / (1 + .10 * this.c);
    } else {
      // Keep the wide, flat middle of white noise but roll off the
      // top octave. Compensate for the two poles as brightness changes.
      this.low = pole(sr, 163 - 141 * this.b);
      this.high = pole(sr, 2060 + this.a * 5850);
      this.width = .46 + .24 * this.c;
      const q = 1 - this.high;
      const whitePower = this.high * (1 + q * q) / (1 + q) ** 3;
      this.gain = .229 / Math.sqrt(whitePower * (1 + this.width * this.width));
    }
  }

  render(left: Float32Array, right: Float32Array, a: number, b: number, c: number) {
    const { random, colour } = this;
    const pink = colour === 'pink';
    for (let i = 0; i < left.length; i++) {
      if (!this.remaining) {
        this.advance(a, b, c);
        this.remaining = STEP;
      }
      this.remaining--;
      const x = random() * 2 - 1;
      if (colour === 'brown') {
        this.sub += this.bassCut * (x - this.sub);
        this.midBass += this.bassCut * (x - this.sub - this.midBass);
        this.mid += this.low * (x - this.sub - this.midBass - this.mid);
        this.body += this.rumble * (this.mid - this.body);
        this.side += this.high * (this.mid + this.b * .43 * (this.body - this.mid) - this.side);
        left[i] = right[i] = limit(this.gain * this.side);
        continue;
      }
      // Independent side excitation cancels cleanly on mono speakers.
      const y = random() * 2 - 1;
      const mid = pink ? this.midBank.next(x, this.a, this.b) : x;
      const side = pink ? this.sideBank.next(y, this.a, this.b) : y;
      this.midBass += this.low * (mid - this.midBass);
      this.sideBass += this.sideCut * (side - this.sideBass);
      this.mid += this.high * (mid - this.midBass - this.mid);
      this.side += this.high * (side - this.sideBass - this.side);
      this.midTop += this.high * (this.mid - this.midTop);
      this.sideTop += this.high * (this.side - this.sideTop);
      left[i] = limit(this.gain * (this.midTop + this.width * this.sideTop));
      right[i] = limit(this.gain * (this.midTop - this.width * this.sideTop));
    }
  }
}
