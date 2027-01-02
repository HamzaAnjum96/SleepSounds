import { Filter } from './voiceFilters';

class Sway {
  private value = 0;
  private target = 0;
  private remaining = 0;
  private readonly ease: number;

  constructor(private readonly frames: number) {
    this.ease = 1 - Math.exp(-3 / frames);
  }

  sample(random: () => number) {
    if (--this.remaining <= 0) {
      this.remaining = this.frames * (.3 + 1.4 * random());
      this.target = 2 * random() - 1;
    }
    this.value += this.ease * (this.target - this.value);
    return this.value;
  }
}

// A leaf catches, then brushes its neighbours several times as it settles.
// Rise and decay are separate so even the shortest contacts start smoothly.
class Branch {
  private readonly air: Filter;
  private readonly lowCut: Filter;
  private readonly rustle: Filter;
  private readonly stem: Filter;
  private readonly scrape: Filter;
  private readonly edges: Filter;
  private readonly rolloff: Filter;
  private readonly patch: Sway;
  private readonly attack: number;
  private remaining = 0;
  private contacts = 0;
  private impulse = 0;
  private decay = 0;
  private touch = 0;
  body = 0;
  dry = 0;

  constructor(private readonly rate: number) {
    this.lowCut = new Filter(rate, 'high', 81, .85);
    this.air = new Filter(rate, 'low', 455, .62);
    this.stem = new Filter(rate, 'high', 505, .67);
    this.rustle = new Filter(rate, 'low', 3000, .94);
    this.scrape = new Filter(rate, 'band', 4650, 1.85);
    this.edges = new Filter(rate, 'band', 9180, .9);
    this.rolloff = new Filter(rate, 'low', 11400, .86);
    this.patch = new Sway(.135 * rate);
    this.attack = 1 - Math.exp(-1 / (.00044 * rate));
  }

  sample(random: () => number, breeze: number, flutter: number, gust: number) {
    const patch = this.patch.sample(random);
    if (--this.remaining <= 0) {
      if (this.contacts <= 0) this.contacts = 2 + Math.floor(7 * random());
      this.remaining = this.rate * (--this.contacts > 0
        ? .004 + .018 * random()
        : (.03 + .19 * random()) / gust);
      this.decay = Math.exp(-1 / (this.rate * (.0013 + .0056 * random())));
      const force = random();
      this.impulse = Math.min(5, this.impulse + .13 + 4.7 * force ** 7);
    }
    this.impulse *= this.decay;
    this.touch += this.attack * (this.impulse - this.touch);

    const air = this.air.sample(this.lowCut.sample(2 * random() - 1));
    const body = this.rustle.sample(this.stem.sample(2 * random() - 1));
    const edge = this.rolloff.sample(this.edges.sample(2 * random() - 1));
    this.body = breeze * air + flutter * body * (1 + .18 * patch + .25 * this.touch);
    const scrape = this.scrape.sample(2 * random() - 1);
    this.dry = edge * (.89 + .39 * patch + .72 * this.touch) + scrape * (.43 + 1.16 * this.touch);
  }
}

// Preserve the bed unchanged, rounding off rare coincident peaks.
function limit(sample: number) {
  const over = Math.abs(sample) - .56;
  return over <= 0 ? sample : Math.sign(sample) * (.56 + over / (1 + 4 * over));
}

export class LeavesVoice {
  private readonly gain: number;
  private readonly smooth: number;
  private airLevel = 0;
  private leafLevel = 0;
  private edgeLevel = 0;
  private readonly sweep: Sway;
  private readonly ripple: Sway;
  private readonly a: Branch;
  private readonly b: Branch;

  constructor(rate: number, private readonly random: () => number) {
    this.smooth = 1 - Math.exp(-1 / (.018 * rate));
    this.gain = .96 * Math.sqrt(rate / 48000);
    this.sweep = new Sway(rate * 1.22);
    this.ripple = new Sway(rate * .24);
    this.a = new Branch(rate);
    this.b = new Branch(rate);
  }

  render(left: Float32Array, right: Float32Array, breeze: number, flutter: number, crispness: number) {
    const { random, a, b } = this;
    const wind = .17 + .52 * breeze;
    const leaves = .09 + .245 * flutter;
    const edges = .04 + .22 * crispness / (1 + .78 * crispness);
    // Start at the chosen mix, then ease live changes over 18 ms.
    if (!this.airLevel) {
      this.airLevel = wind;
      this.leafLevel = leaves;
      this.edgeLevel = edges;
    }
    for (let i = 0; i < left.length; i++) {
      this.airLevel += this.smooth * (wind - this.airLevel);
      this.leafLevel += this.smooth * (leaves - this.leafLevel);
      this.edgeLevel += this.smooth * (edges - this.edgeLevel);
      const gust = 1 + .36 * this.sweep.sample(random) + .21 * this.ripple.sample(random);
      const air = this.airLevel * (.18 + .82 * gust);
      a.sample(random, air, this.leafLevel * gust, gust);
      b.sample(random, air, this.leafLevel * gust, gust);
      // The crinkles are more local than the breeze and less tied to the gusts.
      const dry = this.edgeLevel * (.87 + .13 * gust);
      left[i] = limit(this.gain * (.9 * a.body + .436 * b.body + dry * (.98 * a.dry + .2 * b.dry)));
      right[i] = limit(this.gain * (.9 * b.body + .436 * a.body + dry * (.98 * b.dry + .2 * a.dry)));
    }
  }
}
