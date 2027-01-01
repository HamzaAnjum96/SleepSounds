// One parameter map serves the fire processor and its seeded WAV fallback.
// Each entry holds the editor default, minimum and maximum.
export const fireParams = {
  intensity: [.30, 0, 1], dryness: [.80, 0, 1], crackleBias: [.65, 0, 1],
  size: [.65, 0, 1], distance: [.58, 0, 1], wind: [.22, 0, 1],
  bodyVol: [.46, 0, 2], bodyLp: [.007, .001, .05], roarMean: [.55, 0, 1],
  roarSpeed: [.00005, .000005, .0002], roarSigma: [.0015, 0, .005],
  crackleBase: [15, 0, 15], crackleVol: [6, 0, 6], popVol: [2.4, 0, 3], hiss: [.14, 0, 1],
} as const;

// Fire dynamics use the same mean-reverting random walk as the original
// 32 kHz voice. Advance its mean and variance by 64 samples in one step.
function wander(x: number, mean: number, rate: number, sigma: number, random: () => number) {
  const retention = Math.exp(-64 * rate);
  const normal = Math.sqrt(-2 * Math.log(Math.max(1e-9, random()))) * Math.cos(2 * Math.PI * random());
  return mean + (x - mean) * retention + sigma * normal * Math.sqrt((1 - retention ** 2) / (2 * rate));
}

// Reuse a bounded set of short noise bursts. A low-Q filter colours the
// smaller crackles. Larger pops have a slower attack and no resonant tail.
class Spark {
  remaining = 0;
  private amp = 0;
  private onset = 0;
  private attack = 0;
  private decay = 0;
  private dry = 0;
  private b = 0;
  private a1 = 0;
  private a2 = 0;
  private z1 = 0;
  private z2 = 0;

  start(sr: number, random: () => number, pop: boolean, intensity: number, bias: number, gain: number) {
    this.remaining = Math.ceil(sr * (pop ? .018 + .05 * random() : .004 + .015 * random()));
    this.decay = Math.exp(-(pop ? 12 : 7.5) / this.remaining);
    this.attack = 1 / (sr * (pop ? .00042 : .00012));
    this.onset = this.z1 = this.z2 = 0;
    this.dry = pop ? 1 : .4;
    if (pop) {
      this.amp = gain * (.05 + .08 * random()) * (.65 + .35 * intensity);
      this.b = this.a1 = this.a2 = 0;
    } else {
      this.amp = gain * (.02 + .08 * random() * random()) * (.55 + .45 * intensity) * (.5 + .8 * bias);
      const w = 2 * Math.PI * Math.min(.4, (1200 + 4200 * random()) / sr);
      const alpha = Math.sin(w) / (1 + 2.4 * random());
      this.b = alpha / (1 + alpha);
      this.a1 = 2 * Math.cos(w) / (1 + alpha);
      this.a2 = (alpha - 1) / (1 + alpha);
    }
  }

  sample(x: number) {
    this.remaining--;
    this.onset = Math.min(1, this.onset + this.attack);
    const n = x * this.amp * this.onset;
    this.amp *= this.decay;
    const y = this.b * n + this.z1;
    this.z1 = this.a1 * y + this.z2;
    this.z2 = this.a2 * y - this.b * n;
    return y + this.dry * n;
  }
}

export class FireVoice {
  private readonly sparks = Array.from({ length: 16 }, () => new Spark());
  private active = 0;
  private energy = .48;
  private stress = .6;
  private embers = .3;
  private turbulence = .4;
  private roar = .55;
  private tick = 0;
  private low = 0;
  private sub = 0;
  private hissBass = 0;
  private hissAir = 0;
  private warm = 0;
  private pan = 0;
  private target = 0;
  private hold = 0;
  private readonly cut: number;
  private readonly high: number;
  private readonly air: number;
  private readonly slew: number;
  private readonly scale: number;

  constructor(private readonly sr: number, private readonly random: () => number) {
    this.cut = 1 - Math.exp(-2 * Math.PI * 24 / sr);
    this.high = 1 - Math.exp(-2 * Math.PI * 2400 / sr);
    this.air = 1 - .55 ** (32000 / sr);
    this.slew = 1 - Math.exp(-38 / sr);
    this.scale = Math.sqrt(sr / 32000);
  }

  render(left: Float32Array, right: Float32Array, p: Record<string, number>) {
    const { sr, random } = this;
    const body = 1 - (1 - p.bodyLp) ** (32000 / sr);
    // Opening the roar filter admits more energy. Taper the extra level
    // above the presets’ range, keeping the crackle and hiss independent.
    const excess = Math.max(0, p.bodyVol * Math.sqrt(p.bodyLp / .007) - 1);
    const bodyGain = 1.1 * p.bodyVol / (1 + .7 * excess);
    const close = 1 - p.distance;
    const distance = 1 - (.982 - .04 * close) ** (32000 / sr);
    const size = 1.2 + p.size * 1.1;
    const gain = 2.9 * size / Math.tanh(size) * this.scale;
    for (let i = 0; i < left.length; i++) {
      if (this.tick <= 0) {
        this.tick += sr / 500;
        this.energy = wander(this.energy, .25 + .75 * p.intensity, .00055, .0028, random);
        this.turbulence = wander(this.turbulence, .2 + .8 * p.wind, .0018, .01, random);
        this.stress = wander(this.stress, .18 + .85 * p.dryness, .0009, .0035, random);
        this.embers = wander(this.embers, .14 + .5 * p.intensity, .0005, .0016, random);
        this.roar = wander(this.roar, p.roarMean, Math.max(.000005, p.roarSpeed), p.roarSigma, random);
      }
      this.tick--;
      const rate = p.crackleBase + 20 * this.energy + 28 * this.stress + 8 * this.embers + 9 * p.crackleBias;
      const popRate = Math.max(0, -.6 + 3.6 * this.stress + 1.2 * this.energy);
      const draw = random() * sr;
      if (draw < rate + popRate && this.active < this.sparks.length) {
        const pop = draw < popRate;
        this.sparks[this.active++].start(sr, random, pop, p.intensity, p.crackleBias, pop ? p.popVol : p.crackleVol);
        this.stress = Math.max(0, this.stress - (pop ? .2 + .15 * random() : .08 + .12 * random()));
        this.embers = Math.min(1.2, this.embers + (pop ? .16 + .2 * random() : .08 + .12 * random()));
      }
      let snaps = 0;
      for (let j = this.active - 1; j >= 0; j--) {
        const spark = this.sparks[j];
        snaps += spark.sample(random() * 2 - 1);
        if (!spark.remaining) {
          this.sparks[j] = this.sparks[--this.active];
          this.sparks[this.active] = spark;
        }
      }

      this.low += body * (random() * 2 - 1 - this.low);
      this.sub += this.cut * (this.low - this.sub);
      const noise = random() * 2 - 1;
      this.hissBass += this.high * (noise - this.hissBass);
      this.hissAir += this.air * (noise - this.hissBass - this.hissAir);
      const flame = (this.low - this.sub) * bodyGain
        + this.hissAir * p.hiss * (.35 + .65 * this.energy) * .85;
      const breath = Math.max(0, this.roar) * (.9 + .25 * this.turbulence);
      this.warm += distance * (flame * breath + snaps - this.warm);

      if (--this.hold <= 0) {
        this.target = (random() * 2 - 1) * (.08 + close * .18);
        this.hold = sr * (.06 + random() * .22);
      }
      this.pan += this.slew * (this.target - this.pan);
      // Smoothly bound unusual settings. The stereo pair shares a single
      // gain so a large snap cannot move the image sideways.
      const x = gain * this.warm;
      const level = x / Math.sqrt((1 + 1.26 * x * x) * (2 + 2 * this.pan * this.pan));
      left[i] = level * (1 - this.pan);
      right[i] = level * (1 + this.pan);
    }
  }
}

export function renderFire(sampleRate: number, random: () => number, left: Float32Array,
  right: Float32Array, settings: Record<string, number>) {
  const values: Record<string, number> = {};
  for (const [name, [def]] of Object.entries(fireParams)) values[name] = settings[name] ?? def;
  new FireVoice(sampleRate, random).render(left, right, values);
}
