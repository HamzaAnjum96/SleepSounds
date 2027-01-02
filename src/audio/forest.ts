import { Mode } from './voiceFilters';
import { Drift, Edge } from './wind';

const STEP = 128;
// Where each tree stands from left to right, its usual pitch in Hz, and how
// close it is. Nearer trees are brighter and their leaves are easier to hear.
const TREES = [
  { pan: -.74, hz: 455, near: .5 },
  { pan: -.3, hz: 640, near: .86 },
  { pan: .06, hz: 385, near: .3 },
  { pan: .4, hz: 560, near: 1 },
  { pan: .78, hz: 500, near: .62 },
] as const;
// Seconds of wind to remember, so a gust can cross the trees in turn.
const MEMORY = 4;

class Tree {
  private readonly canopy = new Edge();
  private readonly leaves = new Edge();
  private readonly eddy: Drift;
  private readonly flutter: Drift;
  private readonly smooth: number;
  private readonly haze: number;
  private cut = 0;
  private soft = 0;
  private crisp = 0;
  private sound = 0;
  private rustle = 0;
  private soundTarget = 0;
  private rustleTarget = 0;
  readonly left: number;
  readonly right: number;

  constructor(private readonly rate: number, random: () => number, private readonly tree: typeof TREES[number]) {
    this.eddy = new Drift(.35, 1.3, random);
    this.flutter = new Drift(.08, .24, random);
    this.smooth = 1 - Math.exp(-1 / (.03 * rate));
    // Even the nearest leaves are overhead, with their sharpest edges lost.
    this.haze = 1 - Math.exp(-2 * Math.PI * (1440 + 880 * tree.near) / rate);
    this.left = Math.cos((tree.pan + 1) * Math.PI / 4);
    this.right = Math.sin((tree.pan + 1) * Math.PI / 4);
  }

  advance(dt: number, wind: number, leaves: number) {
    const { rate, tree: { hz, near } } = this;
    const speed = wind * (.88 + .24 * this.eddy.advance(dt));
    const flutter = this.flutter.advance(dt);
    // Faster air sheds smaller eddies from every twig and needle, so a gust
    // climbs in pitch as it grows.
    this.canopy.tune(hz * (.62 + .56 * speed) / rate, .5);
    this.cut = 1 - Math.exp(-2 * Math.PI * (520 + 370 * near + 840 * speed) / rate);
    this.soundTarget = speed ** 1.35 * (.8 + .3 * near);
    // Needles only hiss. Broad leaves clap together, brighter and sooner, even
    // in light air.
    this.leaves.tune((1230 + 970 * leaves + 250 * near + 350 * speed) / rate, .62);
    this.rustleTarget = near * speed ** 1.65 * (.05 + 1.1 * leaves ** 1.5) * (.67 + .66 * flutter);
    return this.soundTarget;
  }

  sample(random: () => number) {
    this.sound += this.smooth * (this.soundTarget - this.sound);
    this.rustle += 4 * this.smooth * (this.rustleTarget - this.rustle);
    this.soft += this.cut * (this.canopy.sample(2 * random() - 1) * this.sound - this.soft);
    this.crisp += this.haze * (this.leaves.sample(2 * random() - 1) * this.rustle - this.crisp);
    return this.soft + this.crisp;
  }
}

// Now and then a bough leans and creaks as its fibres stick and slip, or a few
// dry twigs knock together. Each one is a different piece of wood.
class Bough {
  private readonly wood = [new Mode(), new Mode(), new Mode()];
  private readonly ease: number;
  private wait: number;
  private ringing = 0;
  // A creak is a run of slips that quickens as the bough leans.
  private creak = 0;
  private length = 1;
  private hz = 0;
  private phase = 0;
  private taps = 0;
  private gap = 0;
  private push = 0;
  private press = 0;
  private force = 0;
  private hush = 1;
  private sway = 0;
  private pan = 0;
  left = 0;
  right = 0;

  constructor(private readonly rate: number, private readonly random: () => number) {
    // Distance rounds the edge off every knock.
    this.ease = 1 - Math.exp(-1 / (.00028 * rate));
    this.wait = 7 + 6 * random();
  }

  advance(dt: number, wind: number, twigs: number, stir: number) {
    const { random, rate, wood } = this;
    // Wood moves with the leaves around it, so they always half cover it.
    this.sway = .2 + 2.2 * stir;
    // Only a real gust moves the heavier wood.
    this.wait -= dt * Math.min(1, 3 * Math.max(0, wind - .2));
    if (this.wait > 0 || this.ringing > 0 || twigs < .02) return;
    this.wait = (1 + 13 * random()) / (.25 + 1.8 * twigs);
    this.pan = 1.1 * (random() - .5);
    const leaning = random() < .5;
    const pitch = (leaning ? 270 : 610) * 2 ** (.8 * (random() - .5));
    // A thicker twig would knock louder. Keep them level, so none stands out.
    this.force = (leaning ? 1 : pitch / 255) * (.66 + .26 * random()) * (.3 + 1.5 * twigs);
    const ring = leaning ? .03 : .011;
    wood[0].tune(rate, pitch, ring);
    wood[1].tune(rate, pitch * (1.75 + .2 * random()), .6 * ring);
    wood[2].tune(rate, pitch * (2.9 + .5 * random()), .4 * ring);
    if (leaning) {
      this.length = this.creak = (.5 + 1.1 * random()) * rate;
      this.hz = 18 + 14 * random();
      this.ringing = this.length + .4 * rate;
    } else {
      this.taps = 1 + Math.floor(3.5 * random());
      this.hush = .6;
      this.ringing = (.25 * this.taps + .3) * rate;
    }
  }

  sample() {
    if (this.ringing <= 0) return;
    const { random, rate, wood } = this;
    let hit = 0;
    if (this.creak > 0) {
      // Ease into the lean and out again, so that no creak starts with a snap.
      const lean = Math.sin(Math.PI * (1 - --this.creak / this.length));
      this.phase += this.hz * (.7 + .9 * lean) / rate;
      if (this.phase >= 1) {
        this.phase -= 1 + .3 * (random() - .5);
        hit = .74 * this.force * this.sway * lean * lean * (.75 + .5 * random());
      }
    } else if (this.taps > 0 && --this.gap <= 0) {
      this.taps--;
      this.gap = (.05 + .18 * random()) * rate;
      // Twigs brush together before they knock.
      hit = this.hush * this.force * this.sway * (.7 + .4 * random());
      this.hush = 1;
    }
    this.push += this.ease * (hit - this.push);
    this.press += this.ease * (this.push - this.press);
    let ring = wood[0].sample(this.press) + .6 * wood[1].sample(this.press) + .3 * wood[2].sample(this.press);
    if (--this.ringing <= 0) ring = this.push = this.press = 0;
    this.left = ring * (1 - this.pan);
    this.right = ring * (1 + this.pan);
  }
}

function limit(x: number) {
  const over = Math.abs(x) - .5;
  return over <= 0 ? x : Math.sign(x) * (.5 + over / (1 + 2.5 * over));
}

export class ForestVoice {
  private readonly trees: Tree[];
  private readonly bough: Bough;
  private readonly weather: Drift;
  private readonly gust: Drift;
  private readonly direction: Drift;
  private readonly history: Float32Array;
  private readonly lowCut: number;
  private remaining = 0;
  private at = 0;
  private calm = 1;
  private lowL = 0;
  private lowR = 0;

  constructor(private readonly rate: number, private readonly random: () => number) {
    this.trees = TREES.map(tree => new Tree(rate, random, tree));
    this.bough = new Bough(rate, random);
    this.weather = new Drift(7, 13, random);
    this.gust = new Drift(1.5, 3.9, random);
    this.direction = new Drift(15, 30, random);
    this.history = new Float32Array(Math.ceil(MEMORY * rate / STEP)).fill(.22);
    this.lowCut = 1 - Math.exp(-2 * Math.PI * 60 / rate);
  }

  private advance(leaves: number, twigs: number, breeze: number) {
    const { history, trees } = this;
    const dt = STEP / this.rate;
    const weather = this.weather.advance(dt);
    const gust = this.gust.advance(dt);
    // Open in a lull and let the wind arrive.
    this.calm *= 1 - dt / 3.2;
    // Keep a moving canopy in the lulls. Let the strongest gusts
    // add more fine leaf detail than overall level.
    const wind = (1 - .45 * this.calm) * (.209 + .297 * breeze + (.09 + .09 * breeze) * weather
      + (.139 + .177 * breeze) * gust ** 1.8);
    this.at = (this.at + 1) % history.length;
    history[this.at] = wind;

    // Each gust sweeps through from one side. Trees further along feel it later.
    const heading = 2 * this.direction.advance(dt) - 1;
    let stir = 0;
    for (let i = 0; i < trees.length; i++) {
      const late = (1 + TREES[i].pan * heading) / 2 * (MEMORY - .2) / dt;
      const whole = Math.floor(late);
      const a = history[(this.at - whole + history.length) % history.length];
      const b = history[(this.at - whole - 1 + 2 * history.length) % history.length];
      stir += trees[i].advance(dt, a + (b - a) * (late - whole), leaves) / trees.length;
    }
    this.bough.advance(dt, wind, twigs, stir);
  }

  render(left: Float32Array, right: Float32Array, leaves: number, twigs: number, breeze: number) {
    const { trees, bough, random } = this;
    for (let i = 0; i < left.length; i++) {
      if (!this.remaining) {
        this.advance(leaves, twigs, breeze);
        this.remaining = STEP;
      }
      this.remaining--;
      bough.sample();
      let l = .85 * bough.left, r = .85 * bough.right;
      for (const tree of trees) {
        const sound = tree.sample(random);
        l += tree.left * sound;
        r += tree.right * sound;
      }
      this.lowL += this.lowCut * (l - this.lowL);
      this.lowR += this.lowCut * (r - this.lowR);
      left[i] = limit(.11 * (l - this.lowL));
      right[i] = limit(.11 * (r - this.lowR));
    }
  }
}
