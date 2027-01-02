import { Mode, NoiseBand } from './voiceFilters';
import { Drift } from './wind';

const STEP = 128;
// A coach rides on two bogies with two axles each, and every axle crosses every
// rail joint. One joint is heard four times: da-dum beneath your seat, then a
// softer da-dum from the far end just as the next joint comes round.
const AXLES = [0, 2.6, 15.7, 18.3]; // metres
const RAIL = 19;
const WHEEL = 2.9; // metres around the rim

// What a wheel sets ringing as it drops into a joint, from the floor up to the
// fittings: pitch in Hz, seconds to fade, and level.
const BLOW = [[62, .055, 6], [128, .03, 5.4], [245, .022, 4.8], [470, .015, 4.4], [880, .008, 2.4]] as const;
// The steady roar beneath it: pitch in Hz, filter Q, and level.
const ROAR = [[58, .9, 1], [118, .8, .66], [205, .8, .7]] as const;

function limit(x: number) {
  const over = Math.abs(x) - .3;
  return over <= 0 ? x : Math.sign(x) * (.3 + over / (1 + 2 * over));
}

/** One side of the carriage. Each blow lands as a dull knock in the floor, then
 *  shakes the panels and loose fittings for about a tenth of a second. */
class Wall {
  private readonly modes: Mode[];
  private readonly panels: NoiseBand;
  private readonly fittings: NoiseBand;
  private readonly soften: number;
  private readonly muffle: number;
  private readonly swell: number;
  private readonly settle: number;
  private readonly soak: number;
  private readonly level: number;
  private rest = 0;
  private near = 0;
  private far = 0;
  private push = 0;
  private slow = 0;
  private fast = 0;
  private dull = 0;

  constructor(rate: number, shift: number) {
    this.modes = BLOW.map(([hz, seconds]) => {
      const mode = new Mode();
      mode.tune(rate, hz * shift, seconds);
      return mode;
    });
    this.panels = new NoiseBand(rate, 290 * shift, .9);
    this.fittings = new NoiseBand(rate, 1050 * shift, .8);
    // Worn rail ends ease the wheel over. A bare impulse would click like a key.
    this.soften = 1 - Math.exp(-1 / (.0012 * rate));
    this.muffle = 1 - Math.exp(-1 / (.003 * rate));
    this.swell = Math.exp(-1 / (.014 * rate));
    this.settle = Math.exp(-1 / (.042 * rate));
    this.soak = 1 - Math.exp(-2 * Math.PI * 1300 / rate);
    this.level = 1 - Math.exp(-2 * Math.PI * 16 / rate);
  }

  strike(near: number, far: number) {
    this.near += near;
    this.far += far;
    this.slow += near + .8 * far;
    this.fast += near + .8 * far;
  }

  sample(noise: number, loose: number, deep: number) {
    // From the far bogie the blow arrives duller, through the length of the floor.
    const give = this.soften * this.near, pass = this.muffle * this.far;
    this.near -= give;
    this.far -= pass;
    this.push += this.soften * (give + pass - this.push);
    this.slow *= this.settle;
    this.fast *= this.swell;
    const shake = this.slow - this.fast;
    const rattle = shake * (4.6 * this.panels.sample(noise) + 1.3 * loose * this.fittings.sample(noise));
    // Panels and seats soak up the sharp edge, or it would hiss.
    this.dull += this.soak * (rattle - this.dull);
    let sum = this.dull;
    for (let i = 0; i < BLOW.length; i++) {
      sum += (BLOW[i][0] < 200 ? deep : 1) * BLOW[i][2] * this.modes[i].sample(this.push);
    }
    // Every blow pushes the floor the same way. Let it spring back to level.
    this.rest += this.level * (sum - this.rest);
    return sum - this.rest;
  }
}

export class TrainVoice {
  private readonly left: Wall;
  private readonly right: Wall;
  private readonly roar: NoiseBand[];
  private readonly air: NoiseBand;
  // The roar, its width, the depth of the floor and the looseness of the fittings.
  private readonly levels = new Float64Array(ROAR.length + 3);
  private readonly targets = new Float64Array(ROAR.length + 3);
  private readonly sway: Drift;
  private readonly track: Drift;
  private readonly grit: Drift;
  private readonly pace: Drift;
  private readonly smooth: number;
  // The joints ahead, as [metres, strength, side]. Each axle keeps its place.
  private readonly joints: [number, number, number][] = [];
  private readonly passed = [0, 0, 0, 0];
  private next: number;
  private travelled = 0;
  private stride = 0;
  private remaining = 0;
  private speed = -1;
  private force = 0;
  private cut = 0;
  private centre = 0;
  private wide = 0;
  private hum = 0;
  private humStep = 0;
  private humLevel = 0;

  constructor(private readonly rate: number, private readonly random: () => number) {
    this.left = new Wall(rate, .97);
    this.right = new Wall(rate, 1.03);
    this.roar = ROAR.map(([hz, q]) => new NoiseBand(rate, hz, q));
    this.air = new NoiseBand(rate, 330, .7);
    this.sway = new Drift(1.2, 3.3, random);
    this.track = new Drift(4, 9, random);
    this.grit = new Drift(.07, .2, random);
    this.pace = new Drift(9, 14, random);
    this.smooth = 1 - Math.exp(-1 / (.025 * rate));
    this.layRails(4 + 12 * random() - RAIL);
    this.next = this.joints[0][0];
  }

  private layRails(after: number) {
    const { joints, random } = this;
    while (joints.length < 4) {
      after = (joints.length ? joints[joints.length - 1][0] : after) + RAIL * (.96 + .08 * random());
      // About one joint in seven has been welded smooth.
      joints.push([after, random() < .15 ? 0 : .8 + .12 * random(), random() - .5]);
    }
  }

  private advance(speed: number, rumble: number, clatter: number) {
    const { rate, targets } = this;
    const dt = STEP / rate;
    // A train takes a moment to answer the slider.
    this.speed = this.speed < 0 ? speed : this.speed + (speed - this.speed) * Math.min(1, dt / .8);
    const fast = this.speed;
    const metres = (40 + 180 * fast) / 3.6 * (.97 + .06 * this.pace.advance(dt));
    this.stride = metres / rate;
    const sway = .82 + .36 * this.sway.advance(dt);
    const track = .84 + .32 * this.track.advance(dt) + .14 * (this.grit.advance(dt) - .5);
    // No wheel is perfectly round. Two of them drift in and out of step.
    const turn = 2 * Math.PI * this.travelled / WHEEL;
    const round = 1 + .09 * (Math.sin(turn) + Math.sin(1.013 * turn));
    const deep = .25 + 1.5 * rumble;
    targets[0] = ROAR[0][2] * deep * sway;
    targets[1] = ROAR[1][2] * (.4 + .6 * deep) * sway * round;
    targets[2] = ROAR[2][2] * (.6 + .88 * fast) * track * round;
    targets[3] = .5 * targets[2];
    targets[4] = deep;
    targets[5] = .28 + .7 * clatter;
    this.cut = 1 - Math.exp(-2 * Math.PI * (350 + 1250 * fast + 1300 * clatter) / rate);
    this.humStep = 2 * Math.PI * (46 + 28 * fast) / rate;
    this.humLevel = .12 * (1.1 - .8 * fast);
    // A loose joint can only drop a wheel so far, so the blows level off.
    this.force = 2.5 * clatter / (.75 + clatter);
    // With everything up at once, step back a little to keep clear of the limiter.
    const ease = 1 - .28 * (fast * rumble) ** 2 * clatter;
    for (let b = 0; b < targets.length; b++) targets[b] *= ease;
    this.humLevel *= ease;
    this.force *= ease;
  }

  /** An axle has reached a joint. Strike it, then find whichever comes next. */
  private cross() {
    const { joints, passed, random, travelled } = this;
    for (let axle = 0; axle < AXLES.length; axle++) {
      const [at, strength, side] = joints[passed[axle]];
      if (at + AXLES[axle] > travelled) continue;
      passed[axle]++;
      const force = this.force * strength * (.92 + .1 * random()) * (axle & 1 ? .9 : 1);
      if (axle < 2) {
        this.left.strike(force * (1 - .5 * side), 0);
        this.right.strike(force * (1 + .5 * side), 0);
      } else {
        // These lead into the next pair beneath you, so the swell comes in two steps.
        this.left.strike(0, .68 * force * (1 + .3 * side));
        this.right.strike(0, .68 * force * (1 - .3 * side));
      }
    }
    // Forget any joint the whole coach has cleared, and lay another ahead.
    while (passed[3] > 0) {
      joints.shift();
      for (let axle = 0; axle < AXLES.length; axle++) passed[axle]--;
    }
    this.layRails(0);
    this.next = Infinity;
    for (let axle = 0; axle < AXLES.length; axle++) {
      this.next = Math.min(this.next, joints[passed[axle]][0] + AXLES[axle]);
    }
  }

  render(left: Float32Array, right: Float32Array, speed: number, rumble: number, clatter: number) {
    const { roar, air, levels, targets, smooth, random } = this;
    for (let i = 0; i < left.length; i++) {
      if (!this.remaining) {
        this.advance(speed, rumble, clatter);
        this.remaining = STEP;
      }
      this.remaining--;
      this.travelled += this.stride;
      if (this.travelled >= this.next) this.cross();

      const noise = 2 * random() - 1, other = 2 * random() - 1;
      let sum = 0;
      for (let b = 0; b < roar.length; b++) {
        levels[b] += smooth * (targets[b] - levels[b]);
        sum += levels[b] * roar[b].sample(noise);
      }
      for (let b = roar.length; b < levels.length; b++) levels[b] += smooth * (targets[b] - levels[b]);
      // Low notes stay in the centre. Higher ones fill the carriage.
      this.centre += this.cut * (sum - this.centre);
      this.wide += this.cut * (levels[3] * air.sample(other) - this.wide);
      this.hum += this.humStep;
      if (this.hum > 2 * Math.PI) this.hum -= 2 * Math.PI;
      const middle = this.centre + this.humLevel * (Math.sin(this.hum) + .5 * Math.sin(2 * this.hum + .8));
      left[i] = limit(.0488 * (middle + this.wide + this.left.sample(noise, levels[5], levels[4])));
      right[i] = limit(.0488 * (middle - this.wide + this.right.sample(other, levels[5], levels[4])));
    }
  }
}
