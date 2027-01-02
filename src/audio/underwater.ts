import { Filter, NoiseBand } from './voiceFilters';

// One bank of broken water. The swell builds slowly, then the trapped air
// breaks into smaller pockets. Keep tails in a ring so impacts can overlap.
class Breaker {
  private readonly water: NoiseBand;
  private readonly foam: NoiseBand;
  private readonly air: Float32Array;
  private cursor = 0;
  private gap: number;
  private pocket = 0;
  private froth = 0;
  private seed: number;
  private count = 0;
  private pitch = 0;
  private force = 0;
  private swell = 0;
  private hold = 0;
  private turbulence = 0;
  private readonly movement: number;
  private readonly dispersal: number;
  private readonly breakup: number;

  constructor(private readonly rate: number, random: () => number) {
    this.water = new NoiseBand(rate, 340, .71);
    this.foam = new NoiseBand(rate, 1340, .95);
    this.air = new Float32Array(Math.ceil(.06 * rate));
    this.movement = 1 - Math.exp(-1 / (.32 * rate));
    this.dispersal = Math.exp(-1 / (.11 * rate));
    this.breakup = 1 - Math.exp(-1 / (.014 * rate));
    this.gap = rate * (.17 + .5 * random());
    this.seed = (random() * 4294967296 | 0) || 1;
  }

  // Bubble density can change without moving the next swell.
  private readonly noise = () => {
    let seed = this.seed;
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    this.seed = seed;
    return (seed >>> 0) / 4294967296;
  };

  private burst(depth: number) {
    const random = this.noise;
    const { rate, air } = this;
    if (!this.count) {
      this.count = 4 + Math.floor(9 * random());
      this.pitch = (420 + 680 * random()) * (1.35 - .55 * depth);
      this.force = .48 + .48 * random();
    }
    const hz = this.pitch * (.82 + .64 * random());
    const strength = this.force * (.43 + .57 * random());
    this.pitch = Math.min(1730, this.pitch * (1.04 + .15 * random()));
    this.force *= .953;
    this.gap = --this.count > 0 ? rate * (.007 + .068 * random() ** 2)
      : rate * (.24 + 1.2 * random());
    this.pocket += .72 * strength * (1 - this.pocket / 1.65);

    // A rounded onset, a brief upward bend and a short noisy tail.
    // The larger, lower bubbles ring longer.
    const life = (.0008 + 2.65 / hz) * (.62 + .72 * random());
    const length = Math.min(air.length, Math.ceil(rate * 6 * life));
    const decay = Math.exp(-1 / (rate * life));
    const attack = 1 - Math.exp(-1 / (rate * .00093));
    const pitch = 2 * Math.sin(Math.PI * hz / rate);
    const rise = .045 + .135 * random();
    let a = 0, b = 1, env = 1, wet = 0, onset = 0, j = this.cursor;
    for (let i = 0; i < length; i++) {
      const w = pitch * (1 + rise * (1 - env));
      a += w * b;
      b -= w * a;
      wet += .34 * (2 * random() - 1 - wet);
      air[j] += (a + .86 * wet) * strength * onset * env;
      env *= decay;
      onset += attack * (1 - onset);
      if (++j === air.length) j = 0;
    }
  }

  sample(random: () => number, depth: number, bubbles: number, current: number) {
    if (--this.hold <= 0) {
      this.swell = random() * 2 - 1;
      this.hold = this.rate * (.24 + 1.4 * random());
    }
    this.turbulence += this.movement * (this.swell - this.turbulence);
    this.gap -= this.count ? 1 : .32 + 1.25 * bubbles;
    if (this.gap <= 0) this.burst(depth);
    const ring = this.air[this.cursor];
    this.air[this.cursor] = 0;
    if (++this.cursor === this.air.length) this.cursor = 0;
    this.pocket *= this.dispersal;
    // The small air pockets take time to spread. Keep a little foam
    // behind the initial ring instead of stepping the spray up at once.
    this.froth += this.breakup * (this.pocket - this.froth);
    const flow = this.water.sample(random() * 2 - 1);
    const mist = this.foam.sample(random() * 2 - 1);
    const wash = flow * (.019 + .024 * current) * (1 + current * .80 * this.turbulence);
    // Keep a few close pockets audible at small settings without
    // letting a dense cluster mask the water at the top of the slider.
    const amount = bubbles * (1.6 - .8 * bubbles);
    const spray = mist * (.0038 + .092 * this.froth * amount) + .23 * ring * amount;
    return wash * (1.16 - .70 * depth) + spray * (1.37 - depth);
  }
}

export class UnderwaterVoice {
  private readonly left: Breaker;
  private readonly right: Breaker;
  private readonly pressure: NoiseBand;
  private readonly low: Filter;
  private readonly rumbleCut: Filter;
  private readonly body: NoiseBand;
  private readonly bodyCut: Filter;
  private readonly topL: Filter;
  private readonly topR: Filter;
  private readonly cutL: Filter;
  private readonly cutR: Filter;
  private readonly ease: number;
  private readonly slow: number;
  private depth = -1;
  private bubbles = 0;
  private current = 0;
  private drift = 0;
  private target = 0;
  private hold = 0;

  constructor(private readonly rate: number, private readonly random: () => number) {
    this.left = new Breaker(rate, random);
    this.right = new Breaker(rate, random);
    this.pressure = new NoiseBand(rate, 39, .86);
    this.low = new Filter(rate, 'low', 97, .72);
    this.rumbleCut = new Filter(rate, 'high', 40, .8);
    this.body = new NoiseBand(rate, 132, .74);
    this.bodyCut = new Filter(rate, 'low', 335, .68);
    this.topL = new Filter(rate, 'low', 2600, .82);
    this.topR = new Filter(rate, 'low', 2600, .82);
    this.cutL = new Filter(rate, 'low', 2420, .74);
    this.cutR = new Filter(rate, 'low', 2420, .74);
    this.ease = 1 - Math.exp(-1 / (.022 * rate));
    this.slow = 1 - Math.exp(-1 / (.94 * rate));
  }

  render(left: Float32Array, right: Float32Array, depth: number, bubbles: number, current: number) {
    if (this.depth < 0) {
      this.depth = depth;
      this.bubbles = bubbles;
      this.current = current;
    }
    const { random, ease } = this;
    for (let i = 0; i < left.length; i++) {
      this.depth += ease * (depth - this.depth);
      this.bubbles += ease * (bubbles - this.bubbles);
      this.current += ease * (current - this.current);
      if (--this.hold <= 0) {
        this.hold = this.rate * (.7 + 2.4 * random());
        this.target = random() * 2 - 1;
      }
      this.drift += this.slow * (this.target - this.drift);
      // Pressure travels across both ears. Remove the deepest rumble
      // from just this band, leaving the current and bubbles untouched.
      const pressure = this.pressure.sample(random() * 2 - 1);
      const surge = this.rumbleCut.sample(this.low.sample(pressure));
      const water = this.bodyCut.sample(this.body.sample(random() * 2 - 1));
      const low = surge * (.063 + .018 * this.depth) * (1 + .33 * this.current * this.drift)
        + water * (.067 - .042 * this.depth);
      const a = this.left.sample(random, this.depth, this.bubbles, this.current);
      const b = this.right.sample(random, this.depth, this.bubbles, this.current);
      left[i] = Math.tanh(1.08 * (low + this.cutL.sample(this.topL.sample(.99 * a + .14 * b))));
      right[i] = Math.tanh(1.08 * (low + this.cutR.sample(this.topR.sample(.99 * b + .14 * a))));
    }
  }
}
