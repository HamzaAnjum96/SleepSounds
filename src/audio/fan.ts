import { NoiseBand } from './voiceFilters';
import { Drift } from './wind';

const STEP = 128;
const BLADES = 4;
const TURN = 2048; // steps around one turn of the shaft, or one cycle of the mains

// A motor hums at even multiples of the mains: [multiple of 60 Hz, level].
const MOTOR = [[1, .2], [2, 1], [4, .6], [6, .5], [8, .15], [10, .2]] as const;

/** Centre a looped shape on zero and scale it to unit RMS. */
function settle(shape: Float64Array) {
  const mean = shape.reduce((sum, x) => sum + x, 0) / TURN;
  const rms = Math.sqrt(shape.reduce((sum, x) => sum + (x - mean) ** 2, 0) / TURN);
  const loop = Float64Array.from({ length: TURN + 1 }, (_, i) => (shape[i % TURN] - mean) / rms);
  return loop;
}

function read(loop: Float64Array, turn: number) {
  const at = turn * TURN, i = at | 0;
  return loop[i] + (at - i) * (loop[i + 1] - loop[i]);
}

function limit(x: number) {
  const over = Math.abs(x) - .5;
  return over <= 0 ? x : Math.sign(x) * (.5 + over / (1 + 2.2 * over));
}

/** One fan, heard from one place. The air is shaped by the blades that push it,
 *  so the rush, the flutter and the drone all follow the same turning shaft. */
export class FanVoice {
  private readonly wake: Float64Array;
  private readonly drone: Float64Array;
  private readonly motor: Float64Array;
  private readonly weight: NoiseBand;
  private readonly cage: NoiseBand;
  private readonly grille: NoiseBand;
  private readonly breath: Drift;
  private readonly eddy: Drift;
  private readonly slip: Drift;
  private readonly load: Drift;
  private readonly smooth: number;
  private remaining = 0;
  private speed = -1;
  private size = 0;
  private airflow = 0;
  private shaft = 0;
  private shaftStep = 0;
  private mains = 0;
  private cut = 0;
  private lift = 0;
  private floor = 0;
  private low = 0;
  private bass = 0;
  private soft = 0;
  private mellow = 0;
  private tone = 0;
  private air = 0;
  // Air, flutter, weight, casing, blade drone and motor hum.
  private readonly levels = new Float64Array(6);
  private readonly targets = new Float64Array(6);

  constructor(private readonly rate: number, private readonly random: () => number) {
    // No two blades are quite alike. The small differences come round once a turn.
    const blades = Array.from({ length: BLADES }, (_, i) => [(i + .05 * (random() - .5)) / BLADES, .85 + .3 * random()]);
    const wake = Float64Array.from({ length: TURN }, (_, i) => blades.reduce((sum, [at, strength]) => {
      const away = Math.abs(((i / TURN - at + 1.5) % 1) - .5);
      return sum + strength * Math.exp(-.5 * (away / .026) ** 2);
    }, 0));
    this.wake = settle(wake);
    // Pressure jumps as each blade arrives, so the drone has a harder edge.
    const edge = settle(wake.map((x, i) => x - wake[(i + TURN - 1) % TURN]));
    this.drone = settle(wake.map((_, i) => this.wake[i] + .7 * edge[i]));
    this.motor = settle(Float64Array.from({ length: TURN }, (_, i) =>
      MOTOR.reduce((sum, [order, level]) => sum + level * Math.sin(2 * Math.PI * order * i / TURN + order), 0)));
    this.weight = new NoiseBand(rate, 92, .8);
    this.cage = new NoiseBand(rate, 370, 1.6);
    this.grille = new NoiseBand(rate, 930, 2.2);
    this.breath = new Drift(2.2, 5, random);
    this.eddy = new Drift(.3, .9, random);
    this.slip = new Drift(3, 7, random);
    this.load = new Drift(1.5, 4, random);
    this.smooth = 1 - Math.exp(-1 / (.025 * rate));
    this.shaft = random();
  }

  private advance(speed: number, hum: number, airTarget: number, sizeTarget: number) {
    const { rate, targets } = this;
    const dt = STEP / rate;
    // Ease the air path as well as the motor. A preset can change
    // the cutoff and the blade frequency in the same render block.
    const ease = this.speed < 0 ? 1 : dt / (.14 + dt);
    this.size += ease * (sizeTarget - this.size);
    this.airflow += ease * (airTarget - this.airflow);
    const { size, airflow } = this;
    // Heavy blades take a moment to answer the slider.
    this.speed = this.speed < 0 ? speed : this.speed + (speed - this.speed) * Math.min(1, dt / .7);
    const fast = this.speed;
    const breath = this.breath.advance(dt) - .5, eddy = this.eddy.advance(dt) - .5, load = this.load.advance(dt) - .5;
    // A workshop fan swings fewer, slower blades than one beside the bed.
    const t = Math.min(1, Math.max(0, (size - .3) / .6));
    const passing = (72 + 100 * fast) * (1 - .58 * t * t * (3 - 2 * t));
    this.shaftStep = passing / BLADES * (1 + .006 * (this.slip.advance(dt) - .5)) / rate;
    const pole = (hz: number) => 1 - Math.exp(-2 * Math.PI * hz / rate);
    // Small machines can't move the low notes, and big ones roar lower.
    const small = Math.exp(-size / .07), built = Math.min(1, size / .18);
    this.cut = pole(((165 + 560 * fast + 170 * airflow) * (1.12 - .45 * size) + 330 * small) * (1 + .09 * eddy + .07 * breath));
    // Across a room the top of the rush is soft. Any brighter and it hisses.
    this.soft = pole(1370 + 1320 * fast + 820 * airflow);
    // Dampen the beating between the blade and motor overtones.
    this.mellow = pole(1200 - 920 * hum * fast);
    this.floor = pole(45 + 330 * small);
    this.lift = Math.sqrt(3 * (2 - this.cut) / this.cut);
    // Turn up a big machine and you would stand further back from it.
    const back = 1.12 - .68 * size;
    const push = back * (.7 + .42 * airflow) * (.7 + .3 * built) * (1 + .14 * breath + .1 * eddy);
    targets[0] = .8 * push;
    targets[1] = (.05 + .32 * size) * (1 + .7 * load);
    targets[2] = .95 * size ** 1.5 * push;
    // Let the air carry the blade pulse. Across the bed there is
    // less of the bright grille, blade drone and motor hum.
    targets[3] = .125 * push;
    targets[4] = .30 * back * hum * (.25 + .75 * built) * (.8 + 1.1 * size) * (1 + .3 * load);
    targets[5] = .28 * back * hum * (.25 + .75 * built) * (.9 + .6 * size) * (1 - .24 * breath);
  }

  render(left: Float32Array, right: Float32Array, speed: number, hum: number, airflow: number, size: number) {
    const { levels, targets, smooth, random } = this;
    for (let i = 0; i < left.length; i++) {
      if (!this.remaining) {
        this.advance(speed, hum, airflow, size);
        this.remaining = STEP;
      }
      this.remaining--;
      for (let j = 0; j < levels.length; j++) levels[j] += smooth * (targets[j] - levels[j]);
      this.shaft += this.shaftStep;
      if (this.shaft >= 1) this.shaft -= 1;
      this.mains += 60 / this.rate;
      if (this.mains >= 1) this.mains -= 1;

      const gust = (2 * random() - 1) * (1 + levels[1] * read(this.wake, this.shaft));
      this.low += this.cut * (this.lift * gust - this.low);
      this.bass += this.floor * (this.low - this.bass);
      const casing = levels[3] * (this.cage.sample(gust) + .5 * this.grille.sample(gust));
      this.air += this.soft * (levels[0] * (this.low - this.bass) + casing - this.air);
      const tone = levels[4] * read(this.drone, this.shaft) + levels[5] * read(this.motor, this.mains);
      this.tone += this.mellow * (tone - this.tone);
      // A fan is a small thing in one place. Spreading it out thinned its hush.
      left[i] = right[i] = limit(.175 * (this.air + levels[2] * this.weight.sample(gust) + this.tone));
    }
  }
}
