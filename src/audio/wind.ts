// Interpolate independent weather, gust, and turbulence targets in seconds.
// Each new target is drawn once, so the future is independent of past cycles.
export class Drift {
  private from: number;
  private to: number;
  private phase = 1;
  private speed = 0;

  constructor(private readonly lo: number, private readonly range: number, private readonly draw: () => number) {
    this.from = this.to = draw();
  }

  advance(seconds: number) {
    if (this.phase >= 1) {
      this.from = this.to;
      this.to = this.draw();
      this.speed = 1 / (this.lo + this.range * this.draw());
      this.phase = 0;
    }
    const t = this.phase;
    this.phase += seconds * this.speed;
    return this.from + (this.to - this.from) * t * t * (3 - 2 * t);
  }
}

// A gust excites bands of air around edges. A state-variable filter lets
// each resonance migrate without restarting it or introducing a pure tone.
export class Edge {
  private state1 = 0;
  private state2 = 0;
  private a1 = 0;
  private a2 = 0;
  private a3 = 0;
  private gain = 0;

  tune(normalizedHz: number, q: number) {
    const g = Math.tan(Math.PI * normalizedHz);
    this.a1 = 1 / (1 + g * (g + 1 / q));
    this.a2 = g * this.a1;
    this.a3 = g * this.a2;
    // Hold noise power steady as the bandwidth and sample rate change.
    this.gain = Math.sqrt(3 / (q * this.a2));
  }

  sample(x: number) {
    const u = x - this.state2;
    const band = this.a1 * this.state1 + this.a2 * u;
    const low = this.state2 + this.a2 * this.state1 + this.a3 * u;
    this.state1 = 2 * band - this.state1;
    this.state2 = 2 * low - this.state2;
    return band * this.gain;
  }
}

function pole(hz: number, sr: number) {
  return 1 - Math.exp(-2 * Math.PI * hz / sr);
}

function limit(x: number) {
  const excess = Math.abs(x) - .58;
  return excess <= 0 ? x : Math.sign(x) * (.58 + excess / (1 + 3 * excess));
}

const STEP = 128;
// Preserve the level of Wind in existing mixes after easing the gusts.
// Trim all bands together before the existing peak limiter.
const MIX_GAIN = 1.16;

export class WindVoice {
  private remaining = 0;
  private readonly valley = new Edge();
  private readonly ridge = new Edge();
  private gusts = 0;
  private whistle = 0;
  private tone = 0;
  private wake = 0;
  private started = false;
  private bodyPole = 0;
  private airPole = 0;
  private pan = 0;
  private pressureGain = 0;
  private breezeGain = 0;
  private nearGain = 0;
  private farGain = 0;
  private rushGain = 0;
  private valleyAir = 0;
  private ridgeAir = 0;
  private readonly rushCut: number;
  private readonly weather: Drift;
  private readonly gust: Drift;
  private readonly eddy: Drift;
  private readonly flutter: Drift;
  private readonly direction: Drift;
  private readonly near = new Edge();
  private readonly far = new Edge();
  private readonly lowCut: number;
  private readonly midCut: number;
  private readonly sideCut: number;
  private readonly rateGain: number;
  private readonly smooth: number;
  private pressure = 0;
  private breeze = 0;
  private nearLevel = 0;
  private farLevel = 0;

  private sub = 0;
  private low = 0;
  private body = 0;
  private midBass = 0;
  private mid = 0;
  private midAir = 0;
  private sideBass = 0;
  private side = 0;
  private sideAir = 0;

  constructor(private readonly sr: number, private readonly random: () => number) {
    this.weather = new Drift(6, 11, random);
    this.gust = new Drift(1.45, 3.2, random);
    this.eddy = new Drift(.22, 1.29, random);
    this.flutter = new Drift(.14, .35, random);
    this.direction = new Drift(1.2, 3.6, random);
    this.rushCut = pole(1250, sr);
    this.lowCut = pole(80, sr);
    this.midCut = pole(280, sr);
    this.sideCut = pole(660, sr);
    this.rateGain = MIX_GAIN * Math.sqrt(sr / 32000);
    this.smooth = 1 - Math.exp(-1 / (.012 * sr));
  }

  // A passing gust first stirs the exposed air, then the heavier
  // pressure catches up. The shelter behind the ridge empties slowly.
  private advance(gustTarget: number, whistleTarget: number, toneTarget: number) {
    const dt = STEP / this.sr;
    const ease = this.started ? dt / (.08 + dt) : 1;
    this.gusts += ease * (gustTarget - this.gusts);
    this.whistle += ease * (whistleTarget - this.whistle);
    this.tone += ease * (toneTarget - this.tone);
    const { sr, gusts, whistle, tone } = this;
    const weather = this.weather.advance(dt);
    const gust = this.gust.advance(dt);
    const eddy = this.eddy.advance(dt);
    const flutter = this.flutter.advance(dt);
    this.pan = this.direction.advance(dt) * 2 - 1;
    const speed = .36 * weather + .51 * gust + .13 * eddy;
    const lag = speed > this.wake ? .31 : .84;
    this.wake += (speed - this.wake) * (this.started ? dt / (lag + dt) : 1);
    this.started = true;

    const rise = Math.min(1, gusts / .4);
    const exposure = rise * rise * (3 - 2 * rise);
    const surge = 1 + (.12 + 1.12 * gusts) * (this.wake - .5);
    const air = (.55 + .44 * exposure) * (.81 + .25 * eddy + .12 * flutter);
    this.bodyPole = pole(202 + tone * 147 + this.wake * 106, sr);
    this.airPole = pole(452 + tone * 1120 + speed * 640 + 305 * eddy, sr);
    this.pressureGain = this.rateGain * surge * (1.01 - .43 * tone) * (1 - .15 * whistle);
    this.breezeGain = this.rateGain * air * (.16 + .18 * tone) * (1 + gusts * (speed - .5));

    // Broad, overlapping bands of air through grass. They move more
    // slowly than the hiss, with independent colour on either side.
    this.valley.tune((350 + 126 * this.wake + 64 * tone) / sr, 1.35);
    this.ridge.tune((620 + 246 * eddy + 138 * tone) / sr, 1.08);
    this.rushGain = MIX_GAIN * (.025 + .028 * exposure) * surge * (.92 + .19 * eddy);

    // Keep the eaves audible without a hard, high-Q whistle on gusts.
    const edge = MIX_GAIN * whistle * (.017 + .079 * speed * speed);
    this.nearGain = edge * (.86 + .21 * eddy);
    this.farGain = edge * (.27 + .39 * gust);
    this.near.tune((206 + 105 * tone + 84 * this.wake + 23 * eddy) / sr, 4 + 12 * whistle);
    this.far.tune((508 + 214 * tone + 138 * gust + 27 * flutter) / sr, 3 + 6 * whistle);
  }

  render(left: Float32Array, right: Float32Array, gusts: number, whistle: number, tone: number) {
    const { random } = this;
    for (let i = 0; i < left.length; i++) {
      if (!this.remaining) {
        this.advance(gusts, whistle, tone);
        this.remaining = STEP;
      }
      this.remaining--;
      const x = random() * 2 - 1;
      const y = random() * 2 - 1;
      const z = random() * 2 - 1;
      this.sub += this.lowCut * (x - this.sub);
      this.low += this.bodyPole * (x - this.sub - this.low);
      this.body += this.bodyPole * (this.low - this.body);
      this.midBass += this.midCut * (y - this.midBass);
      this.mid += this.airPole * (y - this.midBass - this.mid);
      this.midAir += this.airPole * (this.mid - this.midAir);
      this.sideBass += this.sideCut * (z - this.sideBass);
      this.side += this.airPole * (z - this.sideBass - this.side);
      this.sideAir += this.airPole * (this.side - this.sideAir);

      // Smooth changing block-rate gains across each render boundary.
      this.pressure += this.smooth * (this.pressureGain - this.pressure);
      this.breeze += this.smooth * (this.breezeGain - this.breeze);
      this.nearLevel += this.smooth * (this.nearGain - this.nearLevel);
      this.farLevel += this.smooth * (this.farGain - this.farLevel);
      // The pressure stays centred. Only air and the two local
      // resonances move, so the full gust survives on a mono speaker.
      const near = this.near.sample(y) * this.nearLevel;
      const far = this.far.sample(x) * this.farLevel;
      this.valleyAir += this.rushCut * (this.valley.sample(z) - this.valleyAir);
      this.ridgeAir += this.rushCut * (this.ridge.sample(x) - this.ridgeAir);
      const valley = this.valleyAir * this.rushGain;
      const ridge = this.ridgeAir * this.rushGain;
      const center = .86 * valley + .72 * ridge + this.body * this.pressure + this.midAir * this.breeze + near + far;
      const sides = this.breeze * (.62 * this.sideAir + .22 * this.pan * this.midAir)
        + .28 * near - .37 * far + .23 * (valley - ridge);
      left[i] = limit(center + sides);
      right[i] = limit(center - sides);
    }
  }
}
