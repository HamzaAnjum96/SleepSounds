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
  private readonly curl: Filter;
  private readonly settle: number;
  private fold = 0;
  private recoil = 0;
  private flex = 0;
  private readonly spring: number;
  private readonly damping: number;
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
    this.air = new Filter(rate, 'low', 426, .65);
    this.stem = new Filter(rate, 'high', 480, .65);
    this.rustle = new Filter(rate, 'low', 3000, .94);
    this.scrape = new Filter(rate, 'band', 4220, 2.25);
    this.edges = new Filter(rate, 'band', 8650, .95);
    this.rolloff = new Filter(rate, 'low', 10600, .84);
    this.curl = new Filter(rate, 'band', 1970, 2.8);
    this.spring = 2 * Math.PI * 61 / rate;
    this.damping = Math.exp(-1 / (.014 * rate));
    this.settle = 1 - Math.exp(-1 / (.009 * rate));
    this.patch = new Sway(.135 * rate);
    this.attack = 1 - Math.exp(-1 / (.00135 * rate));
  }

  sample(random: () => number, breeze: number, flutter: number, gust: number) {
    const patch = this.patch.sample(random);
    if (--this.remaining <= 0) {
      if (this.contacts <= 0) this.contacts = 2 + Math.floor(7 * random());
      this.remaining = this.rate * (--this.contacts > 0
        ? .004 + .018 * random()
        : (.03 + .19 * random()) / gust);
      this.decay = Math.exp(-1 / (this.rate * (.0024 + .006 * random())));
      const force = random();
      // Limit the force as neighbouring leaves fold together.
      this.impulse = Math.min(3.3, this.impulse + .16 + 3.05 * force ** 6);
    }
    this.impulse *= this.decay;
    this.touch += this.attack * (this.impulse - this.touch);

    this.fold += this.settle * (this.touch - this.fold);
    // A leaf bends at contact and rebounds several times as it settles.
    // Only the motion shapes the sound, so the spring itself stays silent.
    this.recoil += this.spring * (this.touch - this.flex);
    this.flex = this.damping * this.flex + this.spring * this.recoil;
    this.recoil *= this.damping;
    const fluttering = Math.abs(this.flex);
    const air = this.air.sample(this.lowCut.sample(2 * random() - 1));
    const body = this.rustle.sample(this.stem.sample(2 * random() - 1));
    const edge = this.rolloff.sample(this.edges.sample(2 * random() - 1));
    const brush = this.curl.sample(body);
    const bend = .38 * this.touch + .4 * this.fold + .37 * fluttering;
    this.body = breeze * air + flutter * (body * (.98 + .12 * patch + .05 * fluttering) + brush * bend);
    const scrape = this.scrape.sample(2 * random() - 1);
    this.dry = edge * (.82 + .27 * patch + .59 * this.touch + .32 * this.fold + .25 * fluttering)
      + scrape * (.52 + .61 * this.touch + .43 * this.fold + .44 * fluttering);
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
    this.gain = Math.sqrt(rate / 48000);
    this.sweep = new Sway(rate * 1.22);
    this.ripple = new Sway(rate * .24);
    this.a = new Branch(rate);
    this.b = new Branch(rate);
  }

  render(left: Float32Array, right: Float32Array, breeze: number, flutter: number, crispness: number) {
    const { random, a, b } = this;
    const wind = .165 + .49 * breeze;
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
      // Twigs catch even a short gust. The whole canopy moves less in response.
      const sweep = this.sweep.sample(random), ripple = this.ripple.sample(random);
      const gust = 1 + .36 * sweep + .21 * ripple;
      const sway = 1 + .31 * sweep + .115 * ripple;
      const air = this.airLevel * (.28 + .72 * sway);
      const flutterLevel = this.leafLevel * (.12 + .88 * sway);
      a.sample(random, air, flutterLevel, gust);
      b.sample(random, air, flutterLevel, gust);
      // The crinkles are more local than the breeze and less tied to the gusts.
      const dry = this.edgeLevel * (.8 + .2 * gust);
      left[i] = limit(this.gain * (.9 * a.body + .436 * b.body + dry * (.98 * a.dry + .2 * b.dry)));
      right[i] = limit(this.gain * (.9 * b.body + .436 * a.body + dry * (.98 * b.dry + .2 * a.dry)));
    }
  }
}
