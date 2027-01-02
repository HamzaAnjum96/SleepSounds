import { NoiseBand } from './voiceFilters';

// A dust contact pushes the stylus one way and it springs back. A
// damped sine multiplied by elapsed time starts at zero with zero slope.
// Each contact holds its own polarity, frequency and stereo position.
class Stylus {
  private readonly left: Float32Array;
  private readonly right: Float32Array;
  private head = 0;
  private gap = 0;
  private patch = 0;
  private density = 1;
  // A worn patch passes the needle every turn at 33⅓ rpm. Individual
  // contacts still vary in timing, polarity and strength on each pass.
  private turn = 0;
  private readonly turnStep: number;

  constructor(private readonly rate: number, private readonly random: () => number) {
    this.turnStep = 1 / (1.8 * rate);
    this.left = new Float32Array(Math.ceil(.002 * rate));
    this.right = new Float32Array(this.left.length);
  }

  private contact(crackle: number) {
    const { random, rate, left, right } = this;
    // Dusty stretches raise the odds of nearby contacts. The minimum
    // gap leaves room for the attack even at the highest density.
    const wear = this.turn < .12 ? 1 - Math.abs(this.turn / .06 - 1) : 0;
    const count = (9 + 78 * crackle) * this.density * (.86 + 2.35 * wear);
    this.gap = rate * (.001 - Math.log(1 - random()) / count);
    const hz = 1700 + 4300 * random();
    const angle = 2 * Math.PI * hz / rate;
    const damping = hz / (rate * (.20 + .17 * random()));
    const decay = Math.exp(-damping);
    const a = 2 * decay * Math.cos(angle);
    const b = decay * decay;
    const pan = .08 + .84 * random();
    // More medium contacts keep the groove audible without a few loud pops.
    const size = (.017 + .277 * random() ** 2.1) * (.52 + .72 * crackle);
    const gain = (random() < .5 ? -1 : 1) * size * Math.E * damping;
    const l = gain * Math.sqrt(1 - pan), r = gain * Math.sqrt(pan);
    let x = 0, y = decay * Math.sin(angle);
    let j = this.head;
    for (let t = 1; t < left.length; t++) {
      if (++j === left.length) j = 0;
      left[j] += l * t * y;
      right[j] += r * t * y;
      const next = a * y - b * x;
      x = y;
      y = next;
    }
  }

  sample(left: Float32Array, right: Float32Array, i: number, crackle: number) {
    this.turn += this.turnStep;
    if (this.turn >= 1) this.turn--;
    if (--this.patch <= 0) {
      this.patch = this.rate * (.08 + .39 * this.random());
      this.density = .38 + 1.32 * this.random();
    }
    if (--this.gap <= 0) this.contact(crackle);
    left[i] = this.left[this.head];
    right[i] = this.right[this.head];
    this.left[this.head] = this.right[this.head] = 0;
    if (++this.head === this.left.length) this.head = 0;
  }
}

// A rare coincidence between a contact and the crest of the rumble
// should stay quiet even at the loudest setting.
function soften(x: number) {
  const over = Math.abs(x) - .5;
  return over <= 0 ? x : Math.sign(x) * (.5 + over / (1 + 8 * over));
}

export class VinylVoice {
  private readonly stylus: Stylus;
  private readonly platter: NoiseBand;
  private readonly roll: NoiseBand;
  private readonly arm: NoiseBand;
  private readonly armTail: NoiseBand;
  private readonly groove: NoiseBand;
  private readonly noise: NoiseBand;
  private readonly side: NoiseBand;
  private readonly smooth: number;
  private readonly spindleStep: number;
  private phase = 0;
  private surface = 0;
  private motor = 0;
  private started = false;

  constructor(rate: number, private readonly random: () => number) {
    this.spindleStep = 2 * Math.PI * 50 / rate;
    this.stylus = new Stylus(rate, random);
    // A second pass keeps platter vibration out of the stylus hiss.
    this.platter = new NoiseBand(rate, 50, 1.52);
    this.roll = new NoiseBand(rate, 50, 1.52, 'band');
    this.arm = new NoiseBand(rate, 110, 1.25);
    this.armTail = new NoiseBand(rate, 110, 1.25, 'band');
    this.groove = new NoiseBand(rate, 316, 3.5);
    this.noise = new NoiseBand(rate, 6900, .33);
    this.side = new NoiseBand(rate, 6900, .33);
    this.smooth = 1 - Math.exp(-1 / (.015 * rate));
  }

  render(left: Float32Array, right: Float32Array, crackle: number, hiss: number, rumble: number) {
    const random = this.random;
    const surface = .0033 + .011 * hiss;
    const motor = .031 + .048 * rumble;
    if (!this.started) {
      this.motor = motor;
      this.surface = surface;
      this.started = true;
    }

    for (let i = 0; i < left.length; i++) {
      this.stylus.sample(left, right, i, crackle);
      this.motor += this.smooth * (motor - this.motor);
      this.surface += this.smooth * (surface - this.surface);
      const platter = this.roll.sample(this.platter.sample(2 * random() - 1));
      const arm = this.armTail.sample(this.arm.sample(2 * random() - 1));
      const groove = this.groove.sample(2 * random() - 1);
      // The field recording has a persistent 50 Hz line and a much
      // quieter second harmonic under the wandering groove vibration.
      this.phase += this.spindleStep;
      if (this.phase >= 2 * Math.PI) this.phase -= 2 * Math.PI;
      const hum = .60 * Math.sin(this.phase) + .14 * Math.sin(2 * this.phase);
      const mid = this.motor * (.705 * platter + .215 * groove + hum)
        + .72 * this.surface * this.noise.sample(2 * random() - 1);
      const side = .36 * this.motor * arm + .69 * this.surface * this.side.sample(2 * random() - 1);
      left[i] = soften(left[i] + mid + side);
      right[i] = soften(right[i] + mid - side);
    }
  }
}
