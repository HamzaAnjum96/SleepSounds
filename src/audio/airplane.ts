import { NoiseBand } from './voiceFilters';
import { Drift } from './wind';

const STEP = 128;

/** What brings noise through two matching one-pole filters back to unit RMS. */
function lift(pole: number) {
  const kept = (1 - pole) ** 2;
  return Math.sqrt(3 * (1 - kept) ** 3 / (1 + kept)) / (pole * pole);
}

function limit(x: number) {
  const over = Math.abs(x) - .5;
  return over <= 0 ? x : Math.sign(x) * (.5 + over / (1 + 2.2 * over));
}

/** Noise with its top rolled off twice, held at unit RMS wherever that falls. */
class Roll {
  private first = 0;
  private second = 0;
  private pole = 1;
  private gain = 1;

  constructor(private readonly rate: number) {}

  tune(hz: number) {
    this.pole = 1 - Math.exp(-2 * Math.PI * hz / this.rate);
    this.gain = lift(this.pole);
  }

  sample(noise: number) {
    this.first += this.pole * (this.gain * noise - this.first);
    this.second += this.pole * (this.first - this.second);
    return this.second;
  }
}

/** A seat in the cabin of a twin jet, somewhere over the sea at night. */
export class AirplaneVoice {
  private readonly roarMid: Roll;
  private readonly roarSide: Roll;
  private readonly hushMid: Roll;
  private readonly hushSide: Roll;
  private readonly floor: NoiseBand;
  private readonly panel: NoiseBand;
  private readonly fuselage: NoiseBand;
  private readonly lining: NoiseBand;
  private readonly sky: Drift;
  private readonly flow: Drift;
  private readonly patch: Drift;
  private readonly lurch: Drift;
  private readonly jolt: Drift;
  private readonly rattle: Drift;
  private readonly near: Drift;
  private readonly far: Drift;
  private readonly smooth: number;
  private readonly seat: number;
  private readonly head: number;
  private readonly deep: number;
  private remaining = 0;
  private altitude = -1;
  private bassMid = 0;
  private bassSide = 0;
  private deepMid = 0;
  private lowMid = 0;
  private lowSide = 0;
  private nearTurn = 0;
  private farTurn = 0;
  private nearStep = 0;
  private farStep = 0;
  // Roar, hush, floor, panels, and the two engines.
  private readonly levels = new Float64Array(6);
  private readonly targets = new Float64Array(6);

  constructor(private readonly rate: number, private readonly random: () => number) {
    this.roarMid = new Roll(rate);
    this.roarSide = new Roll(rate);
    this.hushMid = new Roll(rate);
    this.hushSide = new Roll(rate);
    this.floor = new NoiseBand(rate, 42, .8);
    this.fuselage = new NoiseBand(rate, 205, 1.55);
    this.lining = new NoiseBand(rate, 205, 1.55, 'band');
    this.panel = new NoiseBand(rate, 620, 1.1);
    this.sky = new Drift(4, 9, random);
    this.flow = new Drift(.8, 2.6, random);
    this.patch = new Drift(5, 12, random);
    this.lurch = new Drift(.5, 1.4, random);
    this.jolt = new Drift(.28, .57, random);
    this.rattle = new Drift(.08, .11, random);
    this.near = new Drift(6, 12, random);
    this.far = new Drift(6, 12, random);
    this.smooth = 1 - Math.exp(-1 / (.024 * rate));
    this.seat = 1 - Math.exp(-2 * Math.PI * 140 / rate);
    this.head = 1 - Math.exp(-2 * Math.PI * 450 / rate);
    this.deep = 1 - Math.exp(-2 * Math.PI * 112 / rate);
    this.nearTurn = random();
    this.farTurn = random();
  }

  private advance(altitude: number, cabin: number, turbulence: number) {
    const { rate, targets } = this;
    const dt = STEP / rate;
    this.altitude = this.altitude < 0 ? altitude : this.altitude + (altitude - this.altitude) * Math.min(1, dt);
    const high = this.altitude;
    const sky = this.sky.advance(dt) - .5, flow = this.flow.advance(dt) - .5;
    // Rough air comes in patches. Inside one the cabin sinks and shudders, and
    // smoother sky always follows.
    const patch = Math.min(1, Math.max(0, (this.patch.advance(dt) - .62 + .5 * turbulence) / .35));
    const lurch = this.lurch.advance(dt), jolt = this.jolt.advance(dt);
    const force = turbulence * patch * lurch * (.35 + 1.3 * lurch * jolt);
    // A padded seat follows the broad lift and takes the edge off
    // the short jolts. Let the turbulence control keep its long swell.
    const rough = force / (1 + .96 * force);
    const top = 246 * (.72 + .56 * high) * (1 + .08 * flow);
    this.roarMid.tune(top);
    this.roarSide.tune(top);
    this.hushMid.tune(970 + 560 * high);
    this.hushSide.tune(1040 + 660 * high);
    targets[0] = (.96 + .32 * high) * (1 + .1 * sky + .08 * flow + .6 * rough);
    targets[1] = .085 + .45 * cabin ** 1.6;
    targets[2] = .1 * (1 + .3 * sky + 7.7 * rough);
    targets[3] = .38 * rough * rough * this.rattle.advance(dt);
    // Two engines never hold quite the same speed. They slide in and out of
    // step every few seconds, and the drone swells and eases with them.
    const engine = (.14 + 1.02 * high ** 1.8) * (1.1 - .35 * cabin);
    targets[4] = engine;
    targets[5] = .55 * engine;
    // Near the top of the climb, step back a little to keep clear of the limiter.
    const ease = 1 - .22 * high ** 5;
    for (let j = 0; j < targets.length; j++) targets[j] *= ease;
    const hz = 64 + 26 * high;
    this.nearStep = (hz + .1 * (this.near.advance(dt) - .5)) / rate;
    this.farStep = (hz + .31 + .1 * (this.far.advance(dt) - .5)) / rate;
  }

  render(left: Float32Array, right: Float32Array, altitude: number, cabin: number, turbulence: number) {
    const { levels, targets, smooth, seat, head, deep, random } = this;
    for (let i = 0; i < left.length; i++) {
      if (!this.remaining) {
        this.advance(altitude, cabin, turbulence);
        this.remaining = STEP;
      }
      this.remaining--;
      for (let j = 0; j < levels.length; j++) levels[j] += smooth * (targets[j] - levels[j]);

      const w = 2 * random() - 1, x = 2 * random() - 1, y = 2 * random() - 1, z = 2 * random() - 1;
      const drone = (turn: number) => {
        const angle = 2 * Math.PI * turn;
        return Math.sin(angle) + .36 * Math.sin(2 * angle + 1.1) + .2 * Math.sin(3 * angle + .4);
      };
      this.nearTurn += this.nearStep;
      if (this.nearTurn >= 1) this.nearTurn -= 1;
      this.farTurn += this.farStep;
      if (this.farTurn >= 1) this.farTurn -= 1;

      // The roar comes from everywhere. Both ears share its lows, and above
      // those each hears more and more of its own. Its very lowest notes are
      // held back, because a cabin is too small for them to build up.
      const roarMid = this.roarMid.sample(x), roarSide = this.roarSide.sample(w);
      this.deepMid += deep * (roarMid - this.deepMid);
      this.lowMid += head * (roarMid - this.lowMid);
      this.lowSide += head * (roarSide - this.lowSide);
      const hushMid = this.hushMid.sample(y), hushSide = this.hushSide.sample(z);
      this.bassMid += seat * (hushMid - this.bassMid);
      this.bassSide += seat * (hushSide - this.bassSide);
      const shiver = levels[3] * this.panel.sample(y);
      // The cabin carries more of the roar around 200 Hz than at the floor.
      const body = roarMid - .76 * this.deepMid - .34 * (roarMid - this.lowMid)
        + .28 * this.lining.sample(this.fuselage.sample(y));
      const middle = levels[0] * body + .7 * shiver + levels[1] * .67 * (hushMid - this.bassMid)
        + levels[2] * this.floor.sample(x) + levels[4] * drone(this.nearTurn) + levels[5] * drone(this.farTurn);
      // A loose panel shivers somewhere to the left.
      const sides = .6 * (levels[0] * (roarSide - this.lowSide) + levels[1] * (hushSide - this.bassSide)) + .5 * shiver;
      left[i] = limit(.144 * (middle + sides));
      right[i] = limit(.144 * (middle - sides));
    }
  }
}
