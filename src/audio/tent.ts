import { Filter, NoiseBand } from './voiceFilters';

// Each side of the fly catches its own shower. A drop only excites the
// fabric and the spray above it. The impulse itself never reaches the mix.
class Flysheet {
  private readonly lowPass: Filter;
  private readonly rumble: NoiseBand;
  private readonly cloth: NoiseBand;
  private readonly roof: NoiseBand;
  private readonly spray: NoiseBand;
  private readonly outside: NoiseBand;
  private readonly rolloff: Filter;
  private readonly rise: number;
  private remaining = 0;
  private force = 0;
  private mist = 0;
  private decay = 0;
  private splash = 0;
  private flex = 0;
  low = 0;
  high = 0;

  constructor(private readonly rate: number) {
    this.lowPass = new Filter(rate, 'low', 78, .8);
    this.rumble = new NoiseBand(rate, 48, 1.16);
    this.cloth = new NoiseBand(rate, 405, 1.25);
    this.roof = new NoiseBand(rate, 830, 1.05);
    this.spray = new NoiseBand(rate, 4800, .81);
    this.outside = new NoiseBand(rate, 2150, .88);
    this.rolloff = new Filter(rate, 'low', 9300, .7);
    this.rise = 1 - Math.exp(-1 / (.00028 * rate));
  }

  sample(random: () => number, rain: number, fabric: number, drops: number) {
    if (--this.remaining <= 0) {
      // Irregular arrival times and overlapping tails, even within a block.
      this.remaining = this.rate * (.00029 - .00325 * Math.log(1 - random()));
      this.decay = Math.exp(-1 / (this.rate * (.00084 + .00182 * random())));
      const size = .3 + 1.9 * random() ** 2;
      // Glancing drops scatter more water and flex the roof less.
      const angle = .58 + .84 * random();
      this.force = Math.min(2.35, this.force + size * angle);
      this.mist = Math.min(2.35, this.mist + size * (2 - angle));
    }
    this.force *= this.decay;
    this.mist *= this.decay;
    this.splash += this.rise * (this.mist - this.splash);
    this.flex += this.rise * (this.force - this.flex);

    const roll = this.lowPass.sample(this.rumble.sample(2 * random() - 1));
    const fabricNoise = this.cloth.sample((2 * random() - 1) * (.41 + .78 * this.flex));
    const patter = this.roof.sample((2 * random() - 1) * (.276 + .855 * this.flex));
    const spray = this.spray.sample((2 * random() - 1) * (.215 + .87 * this.splash));
    const bed = this.outside.sample(2 * random() - 1);
    this.low = fabric * (.28 * roll + .405 * fabricNoise);
    this.low += drops * 1.115 * patter;
    this.high = this.rolloff.sample(rain * .353 * bed + drops * .528 * spray);
  }
}

// Soften only the occasional peak when several drops land together.
function limit(sample: number) {
  const over = Math.abs(sample) - .38;
  return over <= 0 ? sample : Math.sign(sample) * (.38 + over / (1 + 3 * over));
}

export class TentVoice {
  private readonly a: Flysheet;
  private readonly b: Flysheet;
  private readonly smooth: number;
  private outside = 0;
  private cloth = 0;
  private patter = 0;

  constructor(rate: number, private readonly random: () => number) {
    this.a = new Flysheet(rate);
    this.b = new Flysheet(rate);
    this.smooth = 1 - Math.exp(-1 / (.025 * rate));
  }

  render(left: Float32Array, right: Float32Array, rain: number, fabric: number, drops: number) {
    const { a, b, random } = this;
    // Start directly at the selected preset and ease later edits over 25 ms.
    const bed = .014 + .09 * rain;
    const bass = .012 + .09 * fabric;
    const roof = .018 + .09 * drops;
    if (!this.outside) {
      this.outside = bed;
      this.cloth = bass;
      this.patter = roof;
    }
    for (let i = 0; i < left.length; i++) {
      this.outside += this.smooth * (bed - this.outside);
      this.cloth += this.smooth * (bass - this.cloth);
      this.patter += this.smooth * (roof - this.patter);
      a.sample(random, this.outside, this.cloth, this.patter);
      b.sample(random, this.outside, this.cloth, this.patter);
      // Low fabric vibrations carry across the tent. Spray stays closer
      // to the point of impact, with enough overlap for mono playback.
      left[i] = limit(.90 * a.low + .436 * b.low + .938 * a.high + .347 * b.high);
      right[i] = limit(.90 * b.low + .436 * a.low + .938 * b.high + .347 * a.high);
    }
  }
}
