import { Filter, Mode, NoiseBand } from './voiceFilters';

// Each side of the hull takes a little pressure, then sheds the water.
// The boards answer first. Air escapes and spray falls a moment later.
// All three belong to the water, even with the creaks and ropes turned off.
class Lap {
  private readonly deep: NoiseBand;
  private readonly body: NoiseBand;
  private readonly plank: NoiseBand;
  private readonly rim: NoiseBand;
  private readonly ripple: NoiseBand;
  private readonly foam: NoiseBand;
  private readonly hollow = new Mode();
  private readonly board = new Mode();
  private readonly edge = new Mode();
  private readonly cut: Filter;
  private readonly rise: number;
  private readonly fall: number;
  private readonly drain: number;
  private readonly breakUp: number;
  private readonly contact: number;
  private readonly scatter: number;
  private readonly settle: number;
  private remaining: number;
  private onset = 0;
  private delay = 0;
  private sheet = 0;
  private follow = 0;
  private strength = 0;
  private fast = 0;
  private slow = 0;
  private runOff = 0;
  private froth = 0;
  private spray = 0;
  private next = 0;

  constructor(private readonly rate: number, private readonly random: () => number, side: -1 | 1) {
    this.deep = new NoiseBand(rate, 144, 1.35);
    this.body = new NoiseBand(rate, 365, 1.6);
    // Two short, broad resonances excited by the same moving patch of water.
    this.plank = new NoiseBand(rate, 310 + side * 17, 5.8);
    this.rim = new NoiseBand(rate, 735 - side * 36, 4.4);
    this.board.tune(rate, 265 + side * 12, .029);
    this.edge.tune(rate, 620 - side * 31, .017);
    this.ripple = new NoiseBand(rate, 1400, 1.45);
    this.foam = new NoiseBand(rate, 2920, 1.15);
    this.cut = new Filter(rate, 'low', 4900, .74);
    this.rise = Math.exp(-1 / (.031 * rate));
    this.fall = Math.exp(-1 / (.19 * rate));
    this.drain = Math.exp(-1 / (.38 * rate));
    this.contact = Math.exp(-1 / (.0045 * rate));
    this.breakUp = Math.exp(-1 / (.065 * rate));
    this.scatter = Math.exp(-1 / (.007 * rate));
    this.settle = Math.exp(-1 / (.042 * rate));
    this.remaining = rate * ((side < 0 ? .12 : .63) + .35 * random());
  }

  sample(swell: number) {
    let strike = 0;
    if (--this.remaining <= 0) {
      // A second lip of water often catches the same board before the
      // first has drained. Leave irregular spaces between pairs.
      this.remaining += this.rate * (.97 + 1.54 * this.random());
      this.strength = .68 + .56 * this.random();
      this.follow = this.random() < .62 ? Math.ceil(this.rate * (.18 + .29 * this.random())) : 0;
      this.delay = Math.ceil(this.rate * (.12 + .20 * this.random()));
      strike = this.strength * (.36 + .64 * this.random());
      this.fast += this.strength;
      this.slow += this.strength;
    } else if (this.follow > 0 && --this.follow === 0) {
      const echo = this.strength * (.28 + .48 * this.random());
      strike = echo * this.random();
      this.fast += echo;
      this.slow += echo;
    }
    this.fast *= this.rise;
    this.slow *= this.fall;
    const pressure = (this.slow - this.fast) * swell;
    // The water unpeels from the side some way behind the pressure front.
    // A glancing wave can still throw a lively little sheet of water.
    if (this.delay > 0 && --this.delay === 0) {
      const amount = .24 + .41 * this.random();
      this.sheet += amount;
      this.runOff += amount;
    }
    this.sheet *= this.breakUp;
    this.runOff *= this.drain;
    const wash = (this.runOff - this.sheet) * swell;
    // A wetted plank takes the load over several milliseconds. Round
    // the front of the impact so the resonances never start with a click.
    if (strike) this.onset = 1;
    this.onset *= this.contact;
    const knock = (1 - this.onset) * (this.board.sample(strike) + .68 * this.edge.sample(strike));
    this.froth *= this.scatter;
    this.spray *= this.settle;
    let bubble = 0;
    if (--this.next <= 0) {
      // Larger trapped pockets give way to smaller ones as the hull lifts.
      const hz = 360 + 1140 * this.random() ** 2 + 710 * Math.max(0, wash - pressure);
      this.hollow.tune(this.rate, hz, 4.2 / hz);
      this.next += this.rate * (11 / hz + .036 * this.random());
      const size = this.random();
      // Limit the drive of a large bubble before it rings. A hard cap
      // on the final mix would also flatten the quieter wash behind it.
      const force = (.04 + 3.45 * wash) * (.23 + 1.32 * size);
      bubble = force / Math.sqrt(1 + .36 * force * force);
      if (size > .67) {
        const burst = wash * (size - .67) * 5;
        this.froth += burst;
        this.spray += burst;
      }
    }
    const spray = this.spray - this.froth;
    const push = 2 * this.random() - 1;
    const timber = .48 * this.plank.sample(push) + .47 * this.rim.sample(push);
    const water = this.deep.sample(2 * this.random() - 1) * (.171 + .126 * pressure)
      + this.body.sample(2 * this.random() - 1) * (.159 - .075 * wash)
      + timber * pressure + .77 * knock * swell
      + this.ripple.sample(2 * this.random() - 1) * (.081 + .38 * wash + .25 * spray)
      + this.foam.sample(2 * this.random() - 1) * (.098 + .56 * wash + .46 * spray)
      + this.hollow.sample(bubble);
    // Match the previous wash at the library’s 15% starting level.
    return 1.26 * this.cut.sample(water);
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
    this.port = new Lap(rate, random, -1);
    this.starboard = new Lap(rate, random, 1);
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
