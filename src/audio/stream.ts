// Small eddies collect air into loose groups of bubbles, with separate
// activity on opposite banks. The shared current underneath stays centred.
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

  constructor(private readonly rate: number, private readonly random: () => number) {
    const size = Math.ceil(rate * .040);
    this.attack = 1 - Math.exp(-1 / (.00018 * rate));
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
    const l = level * (1 - pan), r = level * (1 + pan);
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
    depth: number, near: number, far: number, strength: number) {
    if (this.untilNext-- <= 0) {
      const random = this.random;
      // Faster currents entrain larger cavities. A shallow trickle
      // exposes fine splashes that disappear under a rushing creek.
      const fine = random() < .40 + .23 * sparkle + .5 * (1 - flow);
      const frequency = fine
        ? 1490 + random() * (3850 + sparkle * 3200)
        : 390 + (1 - depth) * 580 + random() ** 2 * 1020;
      const pan = 1.27 * (random() - .5);
      const activity = pan < 0 ? near : far;
      const level = strength * activity * (.55 + .77 * random() ** 2) *
        (fine ? .135 + .13 * sparkle : .136);
      this.add(frequency, level, pan);
      // The minimum gap bounds the compute cost of an unusually busy burst.
      const rate = (360 + flow * 100) * (.5 * (near + far));
      this.untilNext = Math.floor(this.rate * (.16 - .84 * Math.log(1 - random())) / rate);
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

export class StreamVoice {
  private readonly bubbles: Bubbles;
  private readonly current: Eddy;
  private readonly near: Eddy;
  private readonly far: Eddy;
  private readonly rateGain: number;
  private body = 0;
  private low = 0;
  private mid = 0;
  private ripple = 0;
  private rippleLow = 0;
  private spray = 0;
  private sprayLow = 0;

  constructor(private readonly sampleRate: number, private readonly random: () => number) {
    this.bubbles = new Bubbles(sampleRate, random);
    this.current = new Eddy(sampleRate * 1.6, .16);
    this.near = new Eddy(sampleRate * .105, .65);
    this.far = new Eddy(sampleRate * .135, .65);
    this.rateGain = Math.sqrt(sampleRate / 48000);
  }

  render(left: Float32Array, right: Float32Array, flow: number, sparkle: number, depth: number) {
    const random = this.random;
    const k = -2 * Math.PI / this.sampleRate;
    const bass = 1 - Math.exp(k * (260 - 190 * depth));
    const body = 1 - Math.exp(k * (660 + 580 * flow - 210 * depth));
    const mid = 1 - Math.exp(k * (1350 + flow * 900));
    const low = 1 - Math.exp(k * 870);
    const high = 1 - Math.exp(k * (2300 + sparkle * 3200 + flow * 1150));
    const bed = this.rateGain * (.02 + flow * .75 + depth * .53) * (.53 + .55 * Math.min(1, flow * 2));
    const detail = this.rateGain * (.048 + .07 * sparkle + flow * .035);
    const gain = 1.31 - .37 * flow;
    const bubbles = .33 + 1.42 * (1 - flow) ** 2 + .21 * sparkle;

    for (let i = 0; i < left.length; i++) {
      const speed = this.current.step(random);
      const near = this.near.step(random), far = this.far.step(random);
      const x = random() * 2 - 1;
      this.low += bass * (x - this.low);
      this.body += body * (x - this.low - this.body);
      this.mid += mid * (this.body - this.mid);

      // Independent high-frequency spray widens the upper range
      // while the low current stays balanced on a mono speaker.
      const y = random() * 2 - 1;
      this.rippleLow += low * (x - this.rippleLow);
      this.ripple += high * (x - this.rippleLow - this.ripple);
      this.sprayLow += low * (y - this.sprayLow);
      this.spray += high * (y - this.sprayLow - this.spray);
      const water = this.mid * bed * speed;
      const hiss = detail * speed;
      left[i] = water + hiss * (.38 + .62 * near) * (this.ripple + this.spray * 1.24);
      right[i] = water + hiss * (.38 + .62 * far) * (this.ripple - this.spray * 1.24);
      this.bubbles.mix(left, right, i, flow, sparkle, depth, near, far, bubbles * speed);
      left[i] = limit(left[i] * gain);
      right[i] = limit(right[i] * gain);
    }
  }
}
