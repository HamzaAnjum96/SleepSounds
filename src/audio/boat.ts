import { Filter, NoiseBand } from './voiceFilters';

// A little air caught under the hull rings briefly as the water recedes.
class Mode {
  private a = 0;
  private b = 0;
  private drive = 0;
  private y1 = 0;
  private y2 = 0;

  tune(rate: number, frequency: number, decay: number) {
    const angle = 2 * Math.PI * frequency / rate;
    const r = Math.exp(-1 / (decay * rate));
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
}

// Each side of the boat has its own little surges. The hull carries a
// low wash even in the gaps. The higher splash rises with each lap.
class Lap {
  private readonly hollow = new Mode();
  private readonly deep: NoiseBand;
  private readonly body: NoiseBand;
  private readonly ripple: NoiseBand;
  private readonly foam: NoiseBand;
  private readonly cut: Filter;
  private readonly rise: number;
  private readonly fall: number;
  private readonly scatter: number;
  private readonly settle: number;
  private froth = 0;
  private spray = 0;
  private remaining = 0;
  private next = 0;
  private fast = 0;
  private slow = 0;

  constructor(private readonly rate: number, private readonly random: () => number) {
    this.deep = new NoiseBand(rate, 135, 1.2);
    this.body = new NoiseBand(rate, 338, 1.78);
    this.ripple = new NoiseBand(rate, 1290, 1.45);
    this.foam = new NoiseBand(rate, 2860, 1.15);
    this.cut = new Filter(rate, 'low', 4900, .74);
    this.rise = Math.exp(-1 / (.09 * rate));
    this.fall = Math.exp(-1 / (.48 * rate));
    this.scatter = Math.exp(-1 / (.007 * rate));
    this.settle = Math.exp(-1 / (.042 * rate));
    this.remaining = rate * .55 * random();
  }

  sample(swell: number) {
    if (--this.remaining <= 0) {
      this.remaining += this.rate * (.33 + 1.08 * this.random());
      const strength = .53 + .84 * this.random();
      this.fast += strength;
      this.slow += strength;
    }
    this.fast *= this.rise;
    this.slow *= this.fall;
    const lift = (this.slow - this.fast) * swell;
    // As a lap breaks, some air pockets leave a small burst of spray.
    // Let that detail subside much sooner than the weight of the wave.
    this.froth *= this.scatter;
    this.spray *= this.settle;
    let bubble = 0;
    if (--this.next <= 0) {
      const hz = 366 + 1270 * this.random() ** 2;
      this.hollow.tune(this.rate, hz, 2.18 / hz);
      this.next += this.rate * (.009 + .036 * this.random());
      const size = this.random();
      bubble = (.07 + .89 * lift) * (.28 + 1.19 * size);
      if (size > .7) {
        const burst = lift * (size - .7) * 4;
        this.froth += burst;
        this.spray += burst;
      }
    }
    const spray = this.spray - this.froth;
    const water = this.deep.sample(2 * this.random() - 1) * (.183 + .06 * lift)
      + this.body.sample(2 * this.random() - 1) * (.164 + .115 * lift)
      + this.ripple.sample(2 * this.random() - 1) * (.107 + .131 * lift + .116 * spray)
      + this.foam.sample(2 * this.random() - 1) * (.113 + .245 * lift + .249 * spray)
      + this.hollow.sample(bubble);
    return this.cut.sample(water);
  }
}

// A board flexing and a line tightening never compete. The slider levels
// divide one irregular clock between them, with long quiet gaps at anchor.
// The random stream is separate so editing either detail leaves the water
// unchanged, even after all of the active pulls have died away.
class Rigging {
  private readonly board: NoiseBand;
  private readonly line: NoiseBand;
  private readonly grain: NoiseBand;
  private readonly cut: Filter;
  private readonly attack: number;
  private readonly release: number;
  private state: number;
  private wait: number;
  private rope = false;
  private length = 0;
  private left = 0;
  private slip = 0;
  private rub = 0;
  private pressure = 0;
  pan = 0;

  constructor(private readonly rate: number, seed: number) {
    this.state = Math.floor(seed * 4294967296);
    this.wait = .44 + .38 * this.random();
    this.board = new NoiseBand(rate, 326, 6.7);
    this.line = new NoiseBand(rate, 655, 3.8);
    this.grain = new NoiseBand(rate, 990, 1.7);
    this.cut = new Filter(rate, 'low', 1720, .69);
    this.attack = 1 - Math.exp(-1 / (.004 * rate));
    this.release = Math.exp(-1 / (.028 * rate));
  }

  private random() {
    this.state = (Math.imul(this.state, 1664525) + 1013904223) >>> 0;
    return this.state / 4294967296;
  }

  sample(wood: number, rope: number) {
    if (!this.left) {
      const pace = .14 * wood + .10 * rope;
      this.wait -= Math.min(.16, pace) / this.rate;
      if (this.wait > 0) return 0;
      this.rope = this.random() * pace < .10 * rope;
      this.wait = .65 + .8 * this.random();
      this.length = this.left = Math.ceil(this.rate *
        (this.rope ? .36 + .41 * this.random() : .66 + .70 * this.random()));
      this.pan = .48 * this.random() - .24;
      this.pressure = this.rub = this.slip = 0;
    }

    // A pull gathers and releases gradually. Short, overlapping catches
    // excite the material with friction rather than a train of hard taps.
    const t = this.left-- / this.length;
    const tension = 4 * t * (1 - t);
    if (--this.slip <= 0) {
      this.slip += this.rate * (.032 + .049 * this.random()) * (1.3 - .58 * tension);
      this.rub = .35 + .58 * this.random();
    }
    this.rub *= this.release;
    // A catch changes the pressure on the line over a few milliseconds.
    // Stepping the gain on an already vibrating surface can click.
    this.pressure += this.attack * (this.rub - this.pressure);
    const material = this.rope ? this.line : this.board;
    const tone = material.sample(2 * this.random() - 1);
    const friction = this.grain.sample(2 * this.random() - 1);
    const texture = this.cut.sample(tone + friction * (this.rope ? .83 : .42));
    const level = this.rope ? .53 * rope : .73 * wood;
    return level * tension * tension * (.35 + this.pressure) * texture;
  }
}

function limit(x: number) {
  const excess = Math.abs(x) - .23;
  return excess <= 0 ? x : Math.sign(x) * (.23 + excess / (1 + 3 * excess));
}

export class BoatVoice {
  private readonly port: Lap;
  private readonly starboard: Lap;
  private readonly rigging: Rigging;
  private readonly ease: number;
  private wash = 0;
  private wood = 0;
  private rope = 0;

  constructor(rate: number, random: () => number) {
    this.port = new Lap(rate, random);
    this.starboard = new Lap(rate, random);
    this.rigging = new Rigging(rate, random());
    this.ease = 1 - Math.exp(-1 / (.047 * rate));
  }

  render(left: Float32Array, right: Float32Array, water: number, wood: number, rope: number) {
    // Hull wash changes the strength of the laps as well as their level.
    // The underlying water keeps moving at the lowest setting.
    const washGain = .64 + .73 * water;
    for (let i = 0; i < left.length; i++) {
      this.wash += this.ease * (washGain - this.wash);
      this.wood += this.ease * (wood - this.wood);
      this.rope += this.ease * (rope - this.rope);
      if (!wood && this.wood < 1e-7) this.wood = 0;
      if (!rope && this.rope < 1e-7) this.rope = 0;
      const swell = .24 + .716 * this.wash;
      const a = this.port.sample(swell), b = this.starboard.sample(swell);
      const flex = this.rigging.sample(this.wood, this.rope);
      const mid = this.wash * (a + b) + flex;
      const side = .39 * this.wash * (a - b) + this.rigging.pan * flex;
      left[i] = limit(.064 * (mid + side));
      right[i] = limit(.064 * (mid - side));
    }
  }
}
