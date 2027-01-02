import { NoiseBand } from './voiceFilters';

// Advance the drum on a fixed clock, even when a fallback render uses
// larger buffers than the worklet.
const STEP = 128;
const TAU = 2 * Math.PI;

// The fan motor sits near 43.7 Hz. Its third and fifth harmonics carry
// further through the cabinet than the fundamental. Rotate a single phasor
// so all the partials follow small changes in motor load together.
class Motor {
  private x = 1;
  private y = 0;
  private cos = 1;
  private sin = 0;

  tune(angle: number) {
    const scale = 1 / Math.sqrt(this.x * this.x + this.y * this.y);
    this.x *= scale;
    this.y *= scale;
    this.cos = Math.cos(angle);
    this.sin = Math.sin(angle);
  }

  get rotation() { return this.x; }

  sample() {
    const { x, y } = this;
    this.x = this.cos * x - this.sin * y;
    this.y = this.sin * x + this.cos * y;
    const s2 = 2 * x * y;
    const c2 = 2 * x * x - 1;
    const s3 = x * s2 + y * c2;
    const c3 = x * c2 - y * s2;
    const c4 = 2 * c2 * c2 - 1;
    const s5 = s3 * c2 + c3 * s2;
    const c6 = 2 * c3 * c3 - 1;
    const s7 = 2 * c2 * s5 - s3;
    const c10 = 1 - 2 * s5 * s5;
    return .13 * y - .19 * s2 + .432 * s3 + .314 * c4 - .52 * s5 + .24 * c6 + .21 * s7 + .15 * c10;
  }
}

class Vent {
  private readonly fan: NoiseBand;
  private readonly air: NoiseBand;

  constructor(rate: number) {
    this.fan = new NoiseBand(rate, 1020, 1.65);
    this.air = new NoiseBand(rate, 2530, 1.43);
  }

  sample(random: () => number) {
    return .13 * this.fan.sample(2 * random() - 1) + .056 * this.air.sample(2 * random() - 1);
  }
}

export class DryerVoice {
  private readonly motor = new Motor();
  private readonly drum: NoiseBand;
  private readonly cloth: NoiseBand;
  private readonly shell: NoiseBand;
  private readonly blower: NoiseBand;
  private readonly rustle: NoiseBand;
  private readonly centre: Vent;
  private readonly side: Vent;
  private readonly smooth: number;
  private remaining = 0;
  private phase = 0;
  private pace = 1;
  private weight = 1;
  private slip = 0;
  private fall = 1;
  private mass = 0;
  private speed = 0;
  private started = false;
  private hum = 0;
  private thud = 0;
  private vent = 0;
  private humTarget = 0;
  private thudTarget = 0;
  private ventTarget = 0;
  private readonly ease: number;

  constructor(private readonly rate: number, private readonly random: () => number) {
    this.drum = new NoiseBand(rate, 143, 10);
    this.cloth = new NoiseBand(rate, 213, 14);
    this.shell = new NoiseBand(rate, 275, 6);
    this.blower = new NoiseBand(rate, 437, 22);
    this.rustle = new NoiseBand(rate, 555, 2.25);
    this.centre = new Vent(rate);
    this.side = new Vent(rate);
    this.smooth = 1 - Math.exp(-STEP / (.085 * rate));
    this.ease = 1 - Math.exp(-1 / (.064 * rate));
  }

  private advance(speed: number, tumble: number, air: number) {
    const { rate, random } = this;
    const dt = STEP / rate;
    this.speed += (this.started ? this.smooth : 1) * (speed - this.speed);
    // Each turn lifts a different bundle. Draw the next weight and
    // timing at the trough, where the load on the belt is smallest.
    const turns = (.52 + .68 * this.speed) * dt * this.pace;
    this.phase += turns;
    if (this.phase >= 1) {
      this.phase--;
      this.pace = .94 + .12 * random();
      this.weight = .58 + .84 * random();
    }
    const lift = .5 - .5 * Math.cos(TAU * this.phase);
    const load = lift * lift * this.weight;
    const drag = load - .375;
    this.slip += Math.sqrt(dt) * (2 * random() - 1) - 5 * dt * this.slip;
    this.motor.tune(TAU * (43.7 + 3 * (this.speed - .5) - .55 * drag + .54 * this.slip) / rate);

    // Separate the softer folds from the main rotation. They slide off
    // a baffle at irregular intervals and settle more slowly than they land.
    this.fall += 3 * turns;
    if (this.fall >= 1) {
      this.fall = -.85 * random();
      this.mass = .4 + .9 * random();
    }
    const t = this.fall - .27;
    const bump = t * (t < 0 ? 7 : 3.7);
    const impact = this.mass * Math.exp(-bump * bump);
    this.humTarget = 1 + (.08 + .52 * tumble) * drag;
    this.thudTarget = .48 + tumble * (.54 + .95 * load + .96 * impact);
    this.ventTarget = (.35 + 1.6 * air) * (1 + .08 * drag + .14 * impact);
    if (!this.started) {
      this.hum = this.humTarget;
      this.thud = this.thudTarget;
      this.vent = this.ventTarget;
      this.started = true;
    }
  }

  render(left: Float32Array, right: Float32Array, speed: number, tumble: number, air: number) {
    const random = this.random;
    for (let i = 0; i < left.length; i++) {
      if (!this.remaining) {
        this.advance(speed, tumble, air);
        this.remaining = STEP;
      }
      this.remaining--;
      this.hum += this.ease * (this.humTarget - this.hum);
      this.thud += this.ease * (this.thudTarget - this.thud);
      this.vent += this.ease * (this.ventTarget - this.vent);
      const folds = .19 * this.drum.sample(2 * random() - 1)
        + .26 * this.cloth.sample(2 * random() - 1) + .27 * this.shell.sample(2 * random() - 1);
      const fan = .316 * this.blower.sample(2 * random() - 1) + .208 * this.rustle.sample(2 * random() - 1);
      const body = this.hum * this.motor.sample() + this.thud * folds + fan;
      // Keep the cabinet centred. Only the air reflected off the walls
      // spreads across the channels.
      const airLevel = this.vent * (1 + .18 * this.motor.rotation);
      const mid = body + airLevel * this.centre.sample(random);
      const side = .88 * airLevel * this.side.sample(random);
      left[i] = .058 * (mid + side);
      right[i] = .058 * (mid - side);
    }
  }
}
