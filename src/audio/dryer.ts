import { NoiseBand } from './voiceFilters';

// Advance the drum on a fixed clock, even when a fallback render uses
// larger buffers than the worklet.
const STEP = 128;
const TAU = 2 * Math.PI;

// The fan motor sits near 43.7 Hz. Its third and fifth harmonics carry
// further through the cabinet than the fundamental. Rotate a single phasor
// so all the partials follow small changes in motor load together.
class Rotor {
  protected x = 1;
  protected y = 0;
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

  turn() {
    const { x, y } = this;
    this.x = this.cos * x - this.sin * y;
    this.y = this.sin * x + this.cos * y;
  }
}

class Motor extends Rotor {
  sample() {
    const { x, y } = this;
    this.turn();
    const s2 = 2 * x * y;
    const c2 = 2 * x * x - 1;
    const s3 = x * s2 + y * c2;
    const c3 = x * c2 - y * s2;
    const c4 = 2 * c2 * c2 - 1;
    const s5 = s3 * c2 + c3 * s2;
    const c6 = 2 * c3 * c3 - 1;
    const s7 = 2 * c2 * s5 - s3;
    const c10 = 1 - 2 * s5 * s5;
    return .12 * y - .18 * s2 + .46 * s3 + .31 * c4 - .56 * s5 + .27 * c6 + .215 * s7 + .16 * c10;
  }
}

// A short rub against the drum repeats several times per turn. Let the
// cloth lift clear on some passes, and catch twice on others.
class Rattle {
  private readonly scuff: NoiseBand;
  private readonly seam: NoiseBand;
  private readonly edge: NoiseBand;
  private readonly attack: number;
  private fade = 0;
  private angle = 1;
  private next = .04;
  private force = 0;
  private level = 0;

  constructor(private readonly rate: number) {
    this.scuff = new NoiseBand(rate, 1480, 3.2);
    this.seam = new NoiseBand(rate, 2790, 2.4);
    this.edge = new NoiseBand(rate, 8080, 4.8);
    this.attack = 1 - Math.exp(-1 / (.008 * rate));
  }

  advance(turns: number, random: () => number, tumble: number) {
    this.next -= turns;
    if (this.next <= 0) {
      // The seam can skip a baffle or briefly catch twice.
      const gap = .22 + .12 * random();
      const catchPoint = random();
      this.next += gap * (catchPoint < .14 ? .5 : catchPoint > .9 ? 1.55 : 1);
      this.force = (.38 + .75 * random() ** 2) * (.38 + 1.4 * tumble);
      this.angle = .7 + .6 * random();
      this.fade = Math.exp(-1 / (this.rate * (.021 + .014 * random())));
    }
  }

  sample(random: () => number) {
    this.force *= this.fade;
    this.level += this.attack * (this.force - this.level);
    const grain = 2 * random() - 1;
    return this.level * (.22 * (2 - this.angle) * this.scuff.sample(grain)
      + .185 * this.seam.sample(grain) + .22 * this.angle * this.edge.sample(grain));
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
  private readonly rattle: Rattle;
  // A separate 200 Hz cabinet vibration stays put as the belt slows.
  private readonly cabinet = new Rotor();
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
    this.rattle = new Rattle(rate);
    this.drum = new NoiseBand(rate, 143, 10);
    this.cloth = new NoiseBand(rate, 213, 14);
    this.shell = new NoiseBand(rate, 275, 6);
    this.blower = new NoiseBand(rate, 437, 22);
    this.rustle = new NoiseBand(rate, 555, 2.25);
    this.centre = new Vent(rate);
    this.side = new Vent(rate);
    this.smooth = 1 - Math.exp(-STEP / (.085 * rate));
    this.ease = 1 - Math.exp(-1 / (.093 * rate));
  }

  private advance(speed: number, tumble: number, air: number) {
    const { rate, random } = this;
    const dt = STEP / rate;
    this.speed += (this.started ? this.smooth : 1) * (speed - this.speed);
    // Each turn lifts a different bundle. Draw the next weight and
    // timing at the trough, where the load on the belt is smallest.
    const turns = (.52 + .68 * this.speed) * dt * this.pace;
    this.rattle.advance(turns, random, tumble);
    this.phase += turns;
    if (this.phase >= 1) {
      this.phase--;
      this.pace = .94 + .12 * random();
      this.weight = .68 + .64 * random();
    }
    const lift = .5 - .5 * Math.cos(TAU * this.phase);
    const load = lift * lift * this.weight;
    const drag = load - .375;
    this.slip += Math.sqrt(dt) * (2 * random() - 1) - 5 * dt * this.slip;
    this.cabinet.tune(TAU * 200 / rate);
    this.motor.tune(TAU * (43.66 + 3 * (this.speed - .5) - .32 * drag + .43 * this.slip) / rate);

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
    this.humTarget = 1 + (.035 + .6 * tumble) * drag;
    this.thudTarget = .48 + tumble * (.63 + .79 * load + .84 * impact);
    this.ventTarget = (.19 + 1.48 * air + .18 * air ** 2) * (1 + .08 * drag + .14 * impact);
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
      const folds = .14 * this.drum.sample(2 * random() - 1)
        + .168 * this.cloth.sample(2 * random() - 1) + .21 * this.shell.sample(2 * random() - 1);
      const fan = .277 * this.blower.sample(2 * random() - 1) + .19 * this.rustle.sample(2 * random() - 1);
      this.cabinet.turn();
      const body = this.hum * this.motor.sample() + .153 * this.cabinet.rotation + this.thud * folds + fan;
      // Keep the cabinet centred. Only the air reflected off the walls
      // spreads across the channels.
      const airLevel = this.vent * (1 + .12 * this.motor.rotation);
      const mid = body + airLevel * this.centre.sample(random) + (.63 + .47 * this.vent) * this.rattle.sample(random);
      const side = .97 * airLevel * this.side.sample(random);
      left[i] = .060 * (mid + side);
      right[i] = .060 * (mid - side);
    }
  }
}
