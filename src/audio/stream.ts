import { Filter } from './voiceFilters';

// Small eddies collect air into loose groups of bubbles, with separate
// activity on opposite banks. Both ears hear the lower current.
class Eddy {
  private value = 1;
  private slope = 0;
  private remaining = 0;

  constructor(private readonly period: number, private readonly range: number) {}

  step(random: () => number) {
    if (!this.remaining) {
      const target = 1 + (random() * 2 - 1) * this.range;
      this.remaining = Math.max(1, Math.floor((.4 + random()) * this.period));
      this.slope = (target - this.value) / this.remaining;
    }
    this.remaining--;
    this.value += this.slope;
    return this.value;
  }
}

// Air cavities ring briefly and rise in pitch as they shrink. Write each
// event once into a short accumulation buffer. Its samples are consumed
// and erased as the water moves on, including across render boundaries.
class Bubbles {
  private readonly left: Float32Array;
  private readonly right: Float32Array;
  private cursor = 0;
  private untilNext = 0;
  private readonly attack: number;
  private group = 0;
  private side = 0;
  private stone = 0;

  constructor(private readonly rate: number, private readonly random: () => number) {
    const size = Math.ceil(rate * .040);
    this.attack = 1 - Math.exp(-1 / (.00036 * rate));
    this.left = new Float32Array(size);
    this.right = new Float32Array(size);
  }

  private add(frequency: number, level: number, pan: number) {
    const random = this.random;
    const sr = this.rate;
    const life = (.00028 + 2.2 / frequency) * (.58 + .75 * random());
    const samples = Math.min(this.left.length, Math.floor(life * sr * 5));
    const decay = Math.exp(-1 / (life * sr));
    const rise = .048 + random() * .11;
    // Leave room for the upward bend even on narrow-band output.
    const angle = 2 * Math.sin(Math.PI * Math.min(.24, frequency / sr));
    const phase = random() * 2 * Math.PI;
    let a = Math.sin(phase);
    let b = Math.cos(phase);
    let env = 1;
    let onset = 0;
    const l = level * Math.sqrt(1 - pan), r = level * Math.sqrt(1 + pan);
    let j = this.cursor;
    let spray = 0;
    for (let i = 0; i < samples; i++) {
      // Symplectic oscillator. Its frequency sweeps only during decay.
      const step = angle * (1 + rise * (1 - env));
      a += step * b;
      b -= step * a;
      // A brief noisy impact masks the initial ring of smaller bubbles.
      spray += .67 * ((env > .35 ? random() * 2 - 1 : 0) - spray);
      const value = (a + .54 * spray * env * env) * onset * env;
      this.left[j] += l * value;
      this.right[j] += r * value;
      env *= decay;
      onset += this.attack * (1 - onset);
      if (++j === this.left.length) j = 0;
    }
  }

  mix(left: Float32Array, right: Float32Array, i: number, flow: number, sparkle: number,
    depth: number, near: number, far: number, shallow: number) {
    if (this.untilNext-- <= 0) {
      const random = this.random;
      // Air entrained beside a stone breaks up into a loose group.
      // Each group has its own side, pitch range and local flow.
      if (this.group === 0) {
        this.side = 1.66 * (random() - .5);
        this.stone = random();
        this.group = 2 + Math.floor(random() * 5);
      }
      this.group--;
      const pan = this.side + .25 * (random() - .5);
      const activity = pan < 0 ? near : far;
      const fine = random() < Math.min(.94, .44 + .21 * sparkle + .24 * (1 - flow) + .22 * shallow);
      const span = 3200 + sparkle * 2800 + (3620 - 1720 * depth) * shallow;
      const frequency = fine
        ? 1350 + (.34 * this.stone + .66 * random()) * span
        : 330 + (1 - depth) * 535 + (.42 * this.stone + .58 * random() ** 2) * 1020;
      const strength = .65 + .93 * shallow + .095 * sparkle;
      // Faster eddies already produce more bubbles. Share the extra
      // energy across a group so its smallest bubbles don't spit.
      const force = 1 + (activity - 1) * (fine ? .28 + .2 * shallow : .58);
      const level = strength * force * (.62 + .58 * random() ** 2)
        * (fine ? .138 + .125 * sparkle : .14);
      this.add(frequency, level, pan);
      // Shorter gaps within a group. Preserve the overall arrival rate.
      const rate = (380 + flow * 170 + 179 * shallow) * (.5 * (near + far));
      const gap = (.22 - .78 * Math.log(1 - random())) * (this.group ? .84 : 1.56);
      this.untilNext = Math.floor(this.rate * gap / rate);
    }
    const j = this.cursor;
    left[i] += this.left[j];
    right[i] += this.right[j];
    this.left[j] = this.right[j] = 0;
    this.cursor = j + 1 === this.left.length ? 0 : j + 1;
  }
}

function limit(x: number) {
  const excess = Math.abs(x) - .55;
  return excess <= 0 ? x : Math.sign(x) * (.55 + excess / (1 + 4 * excess));
}

// Two banks have their own currents and breaking ripples. The lower
// wash stays relatively even while small splashes pass in groups.
class Bank {
  private readonly wash: Filter;
  private readonly body: Filter;
  private readonly pool: Filter;
  private readonly high: Filter;
  private readonly spray: Filter;
  private readonly low: Filter;
  private readonly eddy: Eddy;
  water = 0;
  ripple = 0;

  constructor(rate: number, period: number) {
    this.wash = new Filter(rate, 'high', 251, .74);
    this.body = new Filter(rate, 'low', 1020, .72);
    this.pool = new Filter(rate, 'low', 462, .66);
    this.high = new Filter(rate, 'high', 1260, .72);
    this.spray = new Filter(rate, 'low', 3720, .73);
    this.low = new Filter(rate, 'low', 7150, .68);
    this.eddy = new Eddy(rate * period, .55);
  }

  sample(random: () => number, depth: number) {
    const activity = this.eddy.step(random);
    const water = this.body.sample(this.wash.sample(2 * random() - 1));
    const ripple = this.low.sample(this.spray.sample(this.high.sample(2 * random() - 1)));
    this.water = (.92 + .08 * activity) * (water + .5 * depth * this.pool.sample(water));
    this.ripple = ripple * (.71 + .29 * activity);
    return activity;
  }
}

export class StreamVoice {
  private readonly bubbles: Bubbles;
  private readonly a: Bank;
  private readonly b: Bank;
  private readonly rateGain: number;
  private readonly smooth: number;
  private readonly left: Filter;
  private readonly right: Filter;
  private flow = -1;
  private sparkle = 0;
  private depth = 0;

  constructor(rate: number, private readonly random: () => number) {
    this.bubbles = new Bubbles(rate, random);
    this.a = new Bank(rate, .088);
    this.b = new Bank(rate, .113);
    this.left = new Filter(rate, 'low', 7550, .68);
    this.right = new Filter(rate, 'low', 7550, .68);
    this.rateGain = Math.sqrt(rate / 48000);
    this.smooth = 1 - Math.exp(-1 / (.024 * rate));
  }

  render(left: Float32Array, right: Float32Array, flow: number, sparkle: number, depth: number) {
    const { random, a, b, smooth } = this;
    if (this.flow < 0) {
      this.flow = flow;
      this.depth = depth;
      this.sparkle = sparkle;
    }
    for (let i = 0; i < left.length; i++) {
      this.flow += smooth * (flow - this.flow);
      this.depth += smooth * (depth - this.depth);
      this.sparkle += smooth * (sparkle - this.sparkle);
      const f = this.flow, s = this.sparkle, d = this.depth;
      // A shallow trickle exposes individual bubbles and their spray.
      // Higher flow fills the gaps and covers those little splashes.
      const shallow = Math.max(0, Math.min(1, (.555 - f - .215 * d) / .24));
      const bed = this.rateGain * (.119 + .9 * f + .34 * d) * (1 - (.88 - .13 * d) * shallow);
      const detail = this.rateGain * (.092 + .17 * s + .125 * f + .154 * shallow);
      const near = a.sample(random, d), far = b.sample(random, d);
      // Crossfeed the banks more in the lower wash than in the spray.
      left[i] = bed * (.88 * a.water + .48 * b.water) + detail * (.95 * a.ripple + .313 * b.ripple);
      right[i] = bed * (.88 * b.water + .48 * a.water) + detail * (.95 * b.ripple + .313 * a.ripple);
      this.bubbles.mix(left, right, i, f, s, d, near, far, shallow);
      const gain = 1 - .36 * Math.max(0, 1 - 3 * f) * shallow;
      left[i] = limit(this.left.sample(left[i]) * gain);
      right[i] = limit(this.right.sample(right[i]) * gain);
    }
  }
}
