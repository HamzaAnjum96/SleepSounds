import { Filter, NoiseBand } from './voiceFilters';

// A slip excites a short, damped vibration. The impulse response starts
// on a sine zero crossing, so even a hard pull has a rounded onset.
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

// Timber joints and the line wrapped over a cleat both stick, slip and
// catch again. A pull speeds up as the hull rolls, then settles back.
class Creak {
  private readonly low = new Mode();
  private readonly high = new Mode();
  private readonly grain: NoiseBand;
  private readonly scrape: NoiseBand;
  private readonly cut: Filter;
  private readonly attack: number;
  private readonly decay: number;
  private fast = 0;
  private slow = 0;
  private remaining: number;
  private duration = 0;
  private age = 0;
  private interval = 0;
  private load = 0;
  pan = 0;

  constructor(private readonly rate: number, private readonly random: () => number,
    private readonly rope: boolean) {
    this.grain = new NoiseBand(rate, rope ? 1110 : 751, 2.7);
    this.scrape = new NoiseBand(rate, rope ? 2140 : 1830, 2.38);
    this.cut = new Filter(rate, 'low', 3160, .7);
    this.attack = Math.exp(-1 / (.001 * rate));
    this.decay = Math.exp(-1 / ((rope ? .013 : .009) * rate));
    this.remaining = rate * (rope ? .96 : .12);
  }

  private slip() {
    const { random, rate, rope } = this;
    if (this.age >= this.duration) {
      const pitch = .8 + .38 * random();
      this.low.tune(rate, (rope ? 817 : 396) * pitch, rope ? .004 : .006);
      this.high.tune(rate, (rope ? 1460 : 716) * pitch, rope ? .003 : .0048);
      this.duration = (rope ? .42 : .78) + random() * (rope ? .85 : 1.1);
      this.interval = (rope ? .023 : .028) + .019 * random();
      this.load = .68 + .64 * random();
      this.pan = (random() < .5 ? -1 : 1) * (.22 + .13 * random());
      this.age = 0;
    }
    const strain = Math.sin(Math.PI * this.age / this.duration);
    const gap = this.interval * (1.85 - strain) * (.71 + .61 * random());
    this.age += gap;
    this.remaining += rate * gap;
    if (this.age >= this.duration) {
      this.remaining += rate * (.52 + (rope ? 2.7 : 1.8) * random());
    }
    const force = this.load * (.15 + .95 * strain) * (.43 + 1.13 * random());
    this.fast += force;
    this.slow += force;
    return force;
  }

  sample() {
    const force = --this.remaining <= 0 ? this.slip() : 0;
    this.fast *= this.attack;
    this.slow *= this.decay;
    const tone = .76 * this.low.sample(force) + .87 * this.high.sample(force);
    const rub = 1.04 * this.grain.sample(2 * this.random() - 1)
      + 1.13 * this.scrape.sample(2 * this.random() - 1);
    return tone + this.cut.sample((this.slow - this.fast) * rub);
  }
}

// Short, unequal laps against each side of the boat.
class Lap {
  private readonly hollow = new Mode();
  private next = 0;
  private readonly wash: NoiseBand;
  private readonly splash: NoiseBand;
  private readonly cut: Filter;
  private readonly rise: number;
  private readonly fall: number;
  private remaining = 0;
  private fast = 0;
  private slow = 0;

  constructor(private readonly rate: number, private readonly random: () => number) {
    this.wash = new NoiseBand(rate, 420, 1.76);
    this.splash = new NoiseBand(rate, 1480, 1.28);
    this.cut = new Filter(rate, 'low', 3500, .72);
    this.rise = Math.exp(-1 / (.045 * rate));
    this.fall = Math.exp(-1 / (.23 * rate));
  }

  sample() {
    if (--this.remaining <= 0) {
      this.remaining += this.rate * (.16 + .81 * this.random());
      const strength = .38 + .84 * this.random();
      this.fast += strength;
      this.slow += strength;
    }
    this.fast *= this.rise;
    this.slow *= this.fall;
    const lift = this.slow - this.fast;
    // Pockets of air caught under the hull ring for a few milliseconds.
    let bubble = 0;
    if (--this.next <= 0) {
      const hz = 286 + 1530 * this.random() ** 2;
      this.hollow.tune(this.rate, hz, 2.84 / hz);
      this.next += this.rate * (.008 + .026 * this.random());
      bubble = (.27 + 1.93 * lift) * (.53 + this.random());
    }
    const water = this.hollow.sample(bubble)
      + this.wash.sample(2 * this.random() - 1) * (.16 + .22 * lift)
      + this.splash.sample(2 * this.random() - 1) * (.11 + .38 * lift);
    return this.cut.sample(water);
  }
}

function limit(x: number) {
  const excess = Math.abs(x) - .23;
  return excess <= 0 ? x : Math.sign(x) * (.23 + excess / (1 + 3 * excess));
}

export class BoatVoice {
  private readonly port: Lap;
  private readonly starboard: Lap;
  private readonly timber: Creak;
  private readonly line: Creak;
  private readonly ease: number;
  private wash = 0;
  private wood = 0;
  private rope = 0;

  constructor(rate: number, random: () => number) {
    this.port = new Lap(rate, random);
    this.starboard = new Lap(rate, random);
    this.timber = new Creak(rate, random, false);
    this.line = new Creak(rate, random, true);
    this.ease = 1 - Math.exp(-1 / (.047 * rate));
  }

  render(left: Float32Array, right: Float32Array, water: number, wood: number, rope: number) {
    const washGain = .42 + .53 * water;
    const woodGain = 1.22 + 2.91 * wood;
    const ropeGain = .72 + 2.37 * rope;
    for (let i = 0; i < left.length; i++) {
      this.wash += this.ease * (washGain - this.wash);
      this.wood += this.ease * (woodGain - this.wood);
      this.rope += this.ease * (ropeGain - this.rope);
      const a = this.port.sample(), b = this.starboard.sample();
      const hull = this.wood * this.timber.sample();
      const line = this.rope * this.line.sample();
      const mid = this.wash * (a + b) + hull + line;
      const side = .39 * this.wash * (a - b) + this.timber.pan * hull + this.line.pan * line;
      left[i] = limit(.064 * (mid + side));
      right[i] = limit(.064 * (mid - side));
    }
  }
}
