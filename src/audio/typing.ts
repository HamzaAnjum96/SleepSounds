import { Filter, NoiseBand } from './voiceFilters';

// Difference of two decays. A new strike adds equal amounts to both,
// starting at zero and leaving earlier strikes free to ring out.
class Impact {
  private readonly rise: number;
  private readonly fall: number;
  private slow = 0;
  private fast = 0;

  constructor(rate: number, attack: number, decay: number) {
    this.rise = Math.exp(-1 / (rate * attack));
    this.fall = Math.exp(-1 / (rate * decay));
  }

  strike(force: number) {
    this.slow += force;
    this.fast += force;
  }

  sample() {
    this.slow *= this.fall;
    this.fast *= this.rise;
    return this.slow - this.fast;
  }
}

// Round off coincident peaks, keeping the small taps unchanged.
function cushion(x: number) {
  const excess = Math.abs(x) - .155;
  return excess <= 0 ? x : Math.sign(x) * (.155 + excess / (1 + 4 * excess));
}

export class TypingVoice {
  private readonly distance: Filter;
  private readonly returnSound: Impact;
  private readonly rattle: NoiseBand;
  private readonly desk: Impact;
  private readonly cap: Impact;
  private readonly tip: Impact;
  private readonly edge: Impact;
  private readonly floor: NoiseBand;
  private readonly room: NoiseBand;
  private readonly board: NoiseBand;
  private readonly frame: NoiseBand;
  private readonly shell: NoiseBand;
  private readonly plastic: NoiseBand;
  private readonly hollow: NoiseBand;
  private readonly spring: NoiseBand;
  private readonly switchTop: NoiseBand;
  private readonly switchBase: NoiseBand;
  private readonly brush: NoiseBand;
  private gap = 0;
  private release = 0;
  private lift = 0;
  private run = 0;
  private stride = 1;
  private pan = 0;

  constructor(private readonly rate: number, private readonly random: () => number) {
    this.distance = new Filter(rate, 'low', 6080, .72);
    this.returnSound = new Impact(rate, .00032, .009);
    this.rattle = new NoiseBand(rate, 2390, 34);
    this.desk = new Impact(rate, .005, .034);
    this.cap = new Impact(rate, .0018, .014);
    this.tip = new Impact(rate, .00028, .0053);
    this.edge = new Impact(rate, .00028, .0053);
    this.floor = new NoiseBand(rate, 48, 3);
    this.room = new NoiseBand(rate, 96, 1.7);
    this.board = new NoiseBand(rate, 143, 6);
    this.frame = new NoiseBand(rate, 213, 10);
    this.shell = new NoiseBand(rate, 356, 6);
    this.plastic = new NoiseBand(rate, 563, 10);
    this.hollow = new NoiseBand(rate, 777, 12);
    this.spring = new NoiseBand(rate, 1220, 2.5);
    this.switchTop = new NoiseBand(rate, 2230, 10);
    this.switchBase = new NoiseBand(rate, 2800, 9);
    this.brush = new NoiseBand(rate, 6320, 3);
  }

  private contact(force: number, taps: number, thud: number, up: boolean) {
    const { random } = this;
    const tap = (.52 + 1.14 * taps) * force;
    const tick = tap * ((up ? .92 : .22) + .9 * random());
    // A lifting key excites a narrower, longer ring at the top of
    // the switch. The downstroke transfers more force to the desk.
    if (up) this.returnSound.strike(tick);
    this.tip.strike(tick);
    this.edge.strike(tick * this.pan);
    this.cap.strike(tap * ((up ? .47 : .48) + .86 * random()));
    this.desk.strike((.35 + 1.3 * thud) * force * (up ? .07 : .13 + 1.43 * random() ** 1.5));
  }

  private press(speed: number, taps: number, thud: number) {
    const { random, rate } = this;
    // Pick a pace per word. A heavier, more central space bar ends
    // each run, usually with a short hesitation, occasionally a rest.
    if (this.run === 0) {
      this.run = 3 + Math.floor(8 * random());
      this.stride = .78 + .39 * random();
    }
    const space = --this.run === 0;
    const pace = .14 + speed * .225;
    const span = (.021 + .031 * random()) * this.stride / pace;
    const pause = space ? .032 + .38 * random() ** 4 : 0;
    this.gap = rate * (span + pause);
    this.release = rate * Math.min(span * .86, .055 + .043 * random());
    this.pan = (random() - .5) * (space ? .42 : 1.42);
    const force = (.62 + .66 * random()) * (space ? 1.16 : 1);
    this.lift = force * (.38 + .57 * random());
    this.contact(force, taps, space ? thud * 1.8 : thud, false);
  }

  render(left: Float32Array, right: Float32Array, speed: number, taps: number, thud: number) {
    const random = this.random;
    for (let i = 0; i < left.length; i++) {
      // Edits affect future contacts only. Existing tails keep their
      // amplitudes and positions until they die away.
      if (--this.gap <= 0) this.press(speed, taps, thud);
      if (this.release > 0 && --this.release <= 0) this.contact(this.lift, taps, thud, true);

      const shell = this.shell.sample(2 * random() - 1);
      const desk = this.desk.sample();
      const thump = .4 * this.board.sample(2 * random() - 1) + .77 * this.frame.sample(2 * random() - 1);
      const cap = .53 * this.plastic.sample(2 * random() - 1) + .67 * this.hollow.sample(2 * random() - 1)
        + .37 * this.spring.sample(2 * random() - 1);
      const switchNoise = 2 * random() - 1;
      const tip = this.distance.sample(.61 * this.switchTop.sample(switchNoise)
        + .6 * this.switchBase.sample(2 * random() - 1) + .53 * this.brush.sample(2 * random() - 1));
      const returning = this.returnSound.sample() * this.rattle.sample(switchNoise);
      const mid = .0205 * this.floor.sample(2 * random() - 1) + .105 * desk * (thump + .37 * shell)
        + .134 * this.cap.sample() * cap + .22 * this.tip.sample() * tip + .093 * returning;
      const side = .024 * desk * shell + .0084 * this.room.sample(2 * random() - 1) + .232 * this.edge.sample() * tip;
      left[i] = cushion(mid + side);
      right[i] = cushion(mid - side);
    }
  }
}
