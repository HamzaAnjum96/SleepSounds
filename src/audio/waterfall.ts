// Broad bands measured at Rovijokkfossen. Keep the filter poles fixed and
// change the balance of the layers so moving a slider can't retune a ring.
class Filter {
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

// The plunging sheet and scattered water fluctuate at different speeds.
// Smooth the randomly timed changes so adjacent blocks join without steps.
class Surge {
  private hold = 0;
  private value = 0;
  private target = 0;
  private readonly ease: number;

  constructor(private readonly duration: number) {
    this.ease = 1 - Math.exp(-3 / duration);
  }

  sample(random: () => number) {
    if (--this.hold <= 0) {
      this.target = 2 * random() - 1;
      this.hold = this.duration * (.4 + 1.2 * random());
    }
    this.value += this.ease * (this.target - this.value);
    return this.value;
  }
}

// The upper midrange and the mist have separate noise sources. Rolling
// off both sides of the mist keeps it distinct from a general treble lift.
class Spray {
  private readonly splash: Filter;
  private readonly splashTail: Filter;
  private readonly high: Filter;
  private readonly low: Filter;
  private readonly air: Filter;
  private readonly breakup: Surge;

  constructor(rate: number) {
    this.splash = new Filter(rate, 'band', 2010, 1.8);
    this.splashTail = new Filter(rate, 'band', 2010, 1.8);
    this.high = new Filter(rate, 'high', 5000, .93);
    this.low = new Filter(rate, 'low', 6550, 1.25);
    this.air = new Filter(rate, 'low', 6550, 1.25);
    this.breakup = new Surge(rate * .024);
  }

  sample(random: () => number, body: number, mist: number) {
    const splash = this.splashTail.sample(this.splash.sample(2 * random() - 1));
    const air = this.air.sample(this.low.sample(this.high.sample(2 * random() - 1)));
    const patch = this.breakup.sample(random);
    return body * splash * (1 + .09 * patch) + mist * air * (1 + .16 * patch);
  }
}

export class WaterfallVoice {
  private readonly gain: number;
  private readonly rumble: Filter;
  private readonly pool: Filter;
  private readonly sheet: Filter;
  private readonly sheetTail: Filter;
  private readonly center: Spray;
  private readonly side: Spray;
  private readonly current: Surge;
  private readonly boil: Surge;
  private readonly churn: Surge;

  constructor(rate: number, private readonly random: () => number) {
    this.gain = Math.sqrt(rate / 48000);
    this.rumble = new Filter(rate, 'high', 52, .68);
    this.pool = new Filter(rate, 'low', 340, 1.2);
    this.sheet = new Filter(rate, 'band', 940, 2.1);
    this.sheetTail = new Filter(rate, 'band', 940, 2.1);
    this.center = new Spray(rate);
    this.side = new Spray(rate);
    this.current = new Surge(rate * 1.7);
    this.boil = new Surge(rate * .36);
    this.churn = new Surge(rate * .11);
  }

  render(left: Float32Array, right: Float32Array, flow: number, spray: number, depth: number) {
    const random = this.random;
    const bass = .15 + .36 * depth;
    const sheet = .27 + .47 * flow;
    const splash = .20 + .21 * flow + .05 * spray;
    // A thin fall can only throw so much mist. Soften the top of the
    // spray control so the falling water stays audible even at full spray.
    const mist = (.044 + .195 * spray / (1 + .75 * spray)) * (.62 + .7 * flow);

    for (let i = 0; i < left.length; i++) {
      const level = this.gain * (1 + .04 * this.current.sample(random));
      const pool = this.pool.sample(this.rumble.sample(2 * random() - 1));
      const rush = this.sheetTail.sample(this.sheet.sample(2 * random() - 1));
      const impact = pool * bass * (1 + .13 * this.boil.sample(random));
      const churn = this.churn.sample(random);
      const water = impact + sheet * rush * (1 + .11 * churn);
      // Keep the pool centred on a mono speaker. The finer the spray,
      // the further it spreads across the banks.
      const body = splash * (1 + .08 * churn);
      const mid = water + this.center.sample(random, .94 * body, .84 * mist);
      const side = this.side.sample(random, .34 * body, .54 * mist);
      left[i] = level * (mid + side);
      right[i] = level * (mid - side);
    }
  }
}
