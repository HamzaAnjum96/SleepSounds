import { Mode } from './voiceFilters';
import { Drift } from './wind';

const STEP = 96;
// Five deep porch tubes, A3 to F#4, in the order they hang around the ring.
const NOTES = [277.18, 220, 329.63, 246.94, 369.99];
// The bending modes of a free tube: pitch over the lowest, how fast the shape
// turns along the tube, how long each rings beside the lowest, and how much
// better it carries through the air. A real tube has some width, which makes
// the upper modes a little flatter than a thin rod's.
const BENDS = [
  [1, 4.73, 1, 1], [2.7, 7.853, .34, 1.3], [5.14, 10.996, .12, 1], [8.1, 14.137, .055, 1.4], [11.4, 17.279, .03, 1.8],
] as const;

// Metres. The clapper hangs in the middle, a finger's width from every tube.
const RING = .055;
const GAP = .016;

/** One tube. It rings when struck, and swings away on its own cord. */
class Tube {
  readonly homeX: number;
  readonly homeY: number;
  x: number;
  y: number;
  vx = 0;
  vy = 0;
  ringing = false;
  private readonly modes = BENDS.flatMap(() => [new Mode(), new Mode()]);
  private readonly tok = new Mode();
  private readonly push = new Float64Array(BENDS.length * 2);
  private readonly splits: number[];
  private readonly grain: number;
  private readonly height: number;
  private readonly left: number;
  private readonly right: number;
  private phase = 1;
  private phaseStep = 0;
  private knock = 0;

  constructor(private readonly rate: number, private readonly hz: number, angle: number, random: () => number) {
    this.x = this.homeX = RING * Math.cos(angle);
    this.y = this.homeY = RING * Math.sin(angle);
    // A drawn tube is never quite round, so each note is two notes a hair apart
    // and the ring shimmers as they slide past each other.
    // In recorded chimes the two sit .1 to 1.1% apart.
    this.splits = BENDS.map((_, i) => (.0012 + .0036 * random()) * (1 + .2 * i));
    this.grain = Math.PI * random();
    // Long and short tubes hang from one plate, so each is struck somewhere else.
    this.height = .03 + .07 * random();
    const pan = (.62 * Math.cos(angle) + 1) * Math.PI / 4;
    this.left = Math.cos(pan);
    this.right = Math.sin(pan);
    this.tok.tune(rate, 760 + 260 * random(), .005);
  }

  tune(sustain: number) {
    const seconds = (2.6 * (300 / this.hz) ** .6 + .4) * (.55 + .9 * sustain);
    BENDS.forEach(([ratio, , fade], i) => {
      const hz = this.hz * ratio, split = this.splits[i];
      this.modes[2 * i].tune(this.rate, hz * (1 - split), seconds * fade);
      this.modes[2 * i + 1].tune(this.rate, hz * (1 + split), seconds * fade * .94);
    });
  }

  /** Land a blow from this direction. Hard wood touches the tube only briefly. */
  strike(force: number, angle: number, contact: number, wobble: number) {
    const at = this.height + wobble;
    const lean = angle - this.grain;
    BENDS.forEach(([, turn, , carry], i) => {
      const reach = force * carry * (i & 1 ? Math.sin(turn * at) : Math.cos(turn * at));
      // One of the pair always leads, so the ring never beats itself silent.
      const other = .13 + .24 * Math.sin(lean) ** 2;
      this.push[2 * i] = reach * (1 - other);
      this.push[2 * i + 1] = reach * other;
    });
    this.knock = force;
    this.phase = 0;
    this.phaseStep = 1 / Math.max(2, contact * this.rate);
    this.ringing = true;
  }

  render(left: Float32Array, right: Float32Array, from: number, to: number) {
    const { modes, push } = this;
    for (let i = from; i < to; i++) {
      let press = 0;
      if (this.phase < 1) {
        press = this.phaseStep * (1 - Math.cos(2 * Math.PI * this.phase));
        this.phase += this.phaseStep;
      }
      let sum = .1 * this.tok.sample(press * this.knock);
      for (let m = 0; m < modes.length; m++) sum += modes[m].sample(press * push[m]);
      left[i] += this.left * sum;
      right[i] += this.right * sum;
    }
  }

  /** Once the last of the ring has faded, rest until the next blow. */
  settle() {
    let alive = this.tok.ringing();
    for (const mode of this.modes) if (mode.ringing()) alive = true;
    this.ringing = alive || this.phase < 1;
  }
}

/** A wooden clapper on a cord, pushed about by the wind among five tubes. Its
 *  swings decide every note, so flurries, doubles and rests come by themselves. */
export class ChimesVoice {
  private readonly tubes: Tube[];
  private readonly gust: Drift;
  private readonly heading: Drift;
  private readonly flurryX: Drift;
  private readonly flurryY: Drift;
  private remaining = 0;
  private clock = 0;
  private stir: number;
  private opened = false;
  private x = 0;
  private y = 0;
  private vx = 0;
  private vy = 0;
  private sustain = -1;
  private contact = 0;
  private level = 0;

  constructor(private readonly rate: number, private readonly random: () => number) {
    const turn = 2 * Math.PI * random() / NOTES.length;
    this.tubes = NOTES.map((hz, i) => new Tube(rate, hz, turn + 2 * Math.PI * i / NOTES.length, random));
    this.gust = new Drift(2.2, 4.6, random);
    this.heading = new Drift(5, 9, random);
    this.flurryX = new Drift(.22, .55, random);
    this.flurryY = new Drift(.22, .55, random);
    // Open on a strike, once the mixer has faded in.
    this.stir = 1.65 + .8 * random();
  }

  private advance(activity: number, tone: number, sustain: number) {
    const { rate, random, tubes } = this;
    const dt = STEP / rate;
    this.clock += dt;
    if (sustain !== this.sustain) {
      this.sustain = sustain;
      for (const tube of tubes) tube.tune(sustain);
    }
    // The clapper has a softer face on the still settings. The tube
    // bends stay in tune, but less of the initial tap reaches the ear.
    this.contact = .001 * .2 ** tone * (1.03 + .19 * (1 - activity));
    // A soft touch on a still evening would otherwise be lost in the mix. This
    // is set blow by blow, so moving a slider never jolts a tube in mid-ring.
    const breeze = Math.min(1, activity / .5);
    this.level = .33 * (.8 + .42 * breeze) * (1 - .44 * activity) * (1.04 - .28 * tone * tone);
    const gust = this.gust.advance(dt), heading = 4 * Math.PI * this.heading.advance(dt);
    const pushX = this.flurryX.advance(dt) - .5, pushY = this.flurryY.advance(dt) - .5;
    // Calm air is truly calm. The wind only carries the clapper across in a gust.
    const wind = this.opened ? (.06 + 1.7 * activity ** 1.3) * gust * gust : 0;
    // After a long rest, a breath of air still finds the clapper.
    if (this.clock > this.stir) {
      const way = 2 * Math.PI * random(), speed = this.opened ? .15 + .1 * random() : .22 + .1 * random();
      this.vx += speed * Math.cos(way);
      this.vy += speed * Math.sin(way);
      this.opened = true;
      this.rest(activity);
    }
    // A cord about 30 cm long: one swing takes a little over a second.
    this.vx += dt * (wind * (.55 * Math.cos(heading) + 2.4 * pushX) - 32 * this.x - .9 * this.vx);
    this.vy += dt * (wind * (.55 * Math.sin(heading) + 2.4 * pushY) - 32 * this.y - .9 * this.vy);
    this.x += dt * this.vx;
    this.y += dt * this.vy;
    for (const tube of tubes) {
      if (tube.ringing) tube.settle();
      tube.vx += dt * (18 * (tube.homeX - tube.x) - .5 * tube.vx);
      tube.vy += dt * (18 * (tube.homeY - tube.y) - .5 * tube.vy);
      tube.x += dt * tube.vx;
      tube.y += dt * tube.vy;
      this.meet(tube, activity);
    }
  }

  private rest(activity: number) {
    this.stir = this.clock + (8.5 - 5 * activity) * (.75 + .5 * this.random());
  }

  /** If the clapper has reached this tube, part them and let the tube ring. */
  private meet(tube: Tube, activity: number) {
    const dx = tube.x - this.x, dy = tube.y - this.y;
    const apart = Math.hypot(dx, dy), overlap = RING - GAP - apart;
    if (overlap <= 0) return;
    const nx = dx / apart, ny = dy / apart;
    this.x -= nx * overlap;
    this.y -= ny * overlap;
    const closing = (this.vx - tube.vx) * nx + (this.vy - tube.vy) * ny;
    if (closing <= 0) return;
    // The tube weighs about four times as much as the clapper.
    const blow = 1.55 * closing * .8;
    this.vx -= blow * nx;
    this.vy -= blow * ny;
    tube.vx += blow * nx / 4;
    tube.vy += blow * ny / 4;
    if (closing < .012) return; // leaning, not striking
    // The ear hears a light touch and a good knock as closer than they are.
    const speed = closing / .3;
    // The cord and soft face absorb part of a hard swing. Quiet taps
    // carry almost unchanged and the free decay stays untouched.
    const force = speed ** .8 / Math.sqrt(1 + .38 * speed * speed);
    tube.strike(this.level * force, Math.atan2(ny, nx), this.contact * Math.max(.3, force) ** -.25, .02 * (this.random() - .5));
    this.rest(activity);
  }

  render(left: Float32Array, right: Float32Array, activity: number, tone: number, sustain: number) {
    left.fill(0);
    right.fill(0);
    for (let from = 0; from < left.length;) {
      if (!this.remaining) {
        this.advance(activity, tone, sustain);
        this.remaining = STEP;
      }
      const to = Math.min(left.length, from + this.remaining);
      for (const tube of this.tubes) if (tube.ringing) tube.render(left, right, from, to);
      this.remaining -= to - from;
      from = to;
    }
    for (let i = 0; i < left.length; i++) {
      left[i] = limit(left[i]);
      right[i] = limit(right[i]);
    }
  }
}

function limit(x: number) {
  const over = Math.abs(x) - .5;
  return over <= 0 ? x : Math.sign(x) * (.5 + over / (1 + 2.2 * over));
}
