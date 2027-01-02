import { Filter } from './voiceFilters';

// Randomly spaced changes with a soft attack. The sheet breaks up in
// smaller pieces at low flow and fills in as the water gets heavier.
class Surge {
  private hold = 0;
  private value = 0;
  private target = 0;
  private readonly ease: number;

  constructor(private readonly duration: number) {
    this.ease = 1 - Math.exp(-3 / duration);
  }

  sample(random: () => number, pace = 1) {
    this.hold--;
    if (this.hold <= 0) {
      this.target = 2 * random() - 1;
      this.hold = this.duration * (.4 + 1.2 * random());
    }
    this.value += this.ease * pace * (this.target - this.value);
    return this.value;
  }
}

// Each bank receives its own splashes and fine spray. Stagger the
// resonances to keep the broad shoulder above the main impact band.
// The steeper upper roll-off removes the thin hiss above the mist.
class Bank {
  private readonly splash: Filter;
  private readonly splashTail: Filter;
  private readonly high: Filter;
  private readonly low: Filter;
  private readonly air: Filter;
  private readonly rolloff: Filter;
  private readonly breakup: Surge;
  private readonly drift: Surge;
  private readonly lag: number;
  private plume = 0;
  drops = 0;
  mist = 0;

  constructor(rate: number) {
    this.splash = new Filter(rate, 'band', 1880, 4.5);
    this.splashTail = new Filter(rate, 'band', 2800, 1.59);
    this.high = new Filter(rate, 'high', 4090, 2.3);
    this.low = new Filter(rate, 'low', 5740, 1.42);
    this.air = new Filter(rate, 'low', 6800, 2.6);
    this.rolloff = new Filter(rate, 'low', 6890, 2.7);
    this.breakup = new Surge(rate * .027);
    this.drift = new Surge(rate * .38);
    this.lag = 1 - Math.exp(-1 / (rate * .08));
  }

  sample(random: () => number, sheet: number, flow: number) {
    const patch = this.breakup.sample(random, 1.36 - .65 * flow);
    const wash = sheet + patch * (.16 - .1 * flow);
    // Spray hangs in the air after the sheet hits the pool. Let it
    // build and disperse independently on the two sides of the fall.
    this.plume += this.lag * (wash - this.plume);
    const splash = this.splashTail.sample(this.splash.sample(2 * random() - 1));
    const air = this.air.sample(this.low.sample(this.high.sample(2 * random() - 1)));
    this.drops = splash * (1 + wash);
    // The mist follows the impact, with less independent movement
    // once the falling sheet is dense enough to fill in the gaps.
    const drift = this.drift.sample(random) * (.114 - .042 * flow);
    this.mist = this.rolloff.sample(air) * (1 + .48 * this.plume + drift);
  }
}

export class WaterfallVoice {
  private readonly gain: number;
  private readonly rumble: Filter;
  private readonly pool: Filter;
  private readonly poolTail: Filter;
  private readonly sheet: Filter;
  private readonly sheetTail: Filter;
  private readonly a: Bank;
  private readonly b: Bank;
  private readonly boil: Surge;
  private readonly churn: Surge;
  private readonly smooth: number;
  private flow = -1;
  private spray = 0;
  private depth = 0;

  constructor(rate: number, private readonly random: () => number) {
    this.gain = Math.sqrt(rate / 48000);
    this.rumble = new Filter(rate, 'high', 52, .68);
    this.pool = new Filter(rate, 'low', 270, .9);
    this.poolTail = new Filter(rate, 'low', 438, 2.45);
    this.sheet = new Filter(rate, 'band', 830, 3.02);
    this.sheetTail = new Filter(rate, 'band', 1115, 2.25);
    this.a = new Bank(rate);
    this.b = new Bank(rate);
    this.boil = new Surge(rate * .36);
    this.churn = new Surge(rate * .11);
    this.smooth = 1 - Math.exp(-1 / (rate * .024));
  }

  render(left: Float32Array, right: Float32Array, flow: number, spray: number, depth: number) {
    const { random, a, b, smooth } = this;
    // Start at the requested preset. Ease later edits across render
    // boundaries, including a jump between two very different presets.
    if (this.flow < 0) {
      this.flow = flow;
      this.spray = spray;
      this.depth = depth;
    }

    for (let i = 0; i < left.length; i++) {
      this.flow += smooth * (flow - this.flow);
      this.spray += smooth * (spray - this.spray);
      this.depth += smooth * (depth - this.depth);
      const f = this.flow, s = this.spray;
      const pool = this.poolTail.sample(this.pool.sample(this.rumble.sample(2 * random() - 1)));
      const rush = this.sheetTail.sample(this.sheet.sample(2 * random() - 1));
      const impact = pool * (.135 + .35 * this.depth) * (1 + .14 * this.boil.sample(random));
      const churn = this.churn.sample(random, 1.4 - .72 * f) * (.15 - .085 * f);
      const water = impact + (.38 + .67 * f) * rush * (1 + churn);
      a.sample(random, .72 * churn, f);
      b.sample(random, .72 * churn, f);

      // Crossfeed the two banks into the centred pool. Larger clouds
      // of spray reach farther out to either side, even in a thin fall.
      const body = .38 + .37 * f + .04 * s;
      const mist = (.0068 + .043 * s / (1 + 1.25 * s)) * (.68 + .58 * f);
      const width = .245 + .135 * s;
      const mid = water + .65 * body * (a.drops + b.drops) + .635 * mist * (a.mist + b.mist);
      const side = .28 * body * (a.drops - b.drops) + width * mist * (a.mist - b.mist);
      left[i] = this.gain * (mid + side);
      right[i] = this.gain * (mid - side);
    }
  }
}
