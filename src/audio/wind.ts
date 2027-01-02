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

export class WindVoice {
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
    this.weather = new Drift(4, 8, random);
    this.gust = new Drift(.76, 2.84, random);
    this.eddy = new Drift(.22, 1.29, random);
    this.flutter = new Drift(.08, .29, random);
    this.direction = new Drift(1.2, 3.6, random);
    this.lowCut = pole(80, sr);
    this.midCut = pole(280, sr);
    this.sideCut = pole(660, sr);
    this.rateGain = Math.sqrt(sr / 32000);
    this.smooth = 1 - Math.exp(-1 / (.012 * sr));
  }

  render(left: Float32Array, right: Float32Array, gusts: number, whistle: number, tone: number) {
    const { sr, random } = this;
    const dt = left.length / sr;
    const weather = this.weather.advance(dt);
    const gust = this.gust.advance(dt);
    const eddy = this.eddy.advance(dt);
    const flutter = this.flutter.advance(dt);
    const pan = this.direction.advance(dt) * 2 - 1;
    // Air begins to hiss as the front arrives. Slower changes in pressure
    // and small turbulent flares keep different gusts from sounding alike.
    const speed = .33 * weather + .53 * gust + .14 * eddy;
    // On still nights the high rush retreats before the low, distant
    // pressure dies down. The smooth knee keeps quiet breezes distinct.
    const rise = Math.min(1, gusts / .4);
    const exposure = rise * rise * (3 - 2 * rise);
    const surge = 1 + (.15 + 1.71 * gusts) * (speed - .5);
    const air = (.59 + .43 * exposure) * (.74 + .32 * eddy + .19 * flutter);
    const bodyPole = pole(195 + tone * 162 + speed * 140, sr);
    const airPole = pole(485 + tone * 1310 + speed * 730 + 360 * eddy, sr);
    const volume = (.86 + .15 * exposure) * surge * (.93 + flutter * .14) * this.rateGain;
    const pressureGain = volume * (1.42 - .49 * tone) * (1 - .19 * whistle);
    const breezeGain = volume * air * (.19 + .21 * tone);
    const edge = whistle * (.015 + .163 * speed * speed);
    const nearGain = edge * (.80 + .32 * eddy);
    const farGain = edge * (.25 + .54 * gust);
    this.near.tune((173 + 114 * tone + 132 * speed + 28 * eddy) / sr, 5 + 25 * whistle);
    this.far.tune((530 + 325 * tone + 210 * gust + 62 * flutter) / sr, 3 + 13 * whistle);

    for (let i = 0; i < left.length; i++) {
      const x = random() * 2 - 1;
      const y = random() * 2 - 1;
      const z = random() * 2 - 1;
      this.sub += this.lowCut * (x - this.sub);
      this.low += bodyPole * (x - this.sub - this.low);
      this.body += bodyPole * (this.low - this.body);
      this.midBass += this.midCut * (y - this.midBass);
      this.mid += airPole * (y - this.midBass - this.mid);
      this.midAir += airPole * (this.mid - this.midAir);
      this.sideBass += this.sideCut * (z - this.sideBass);
      this.side += airPole * (z - this.sideBass - this.side);
      this.sideAir += airPole * (this.side - this.sideAir);

      // Smooth changing block-rate gains across each render boundary.
      this.pressure += this.smooth * (pressureGain - this.pressure);
      this.breeze += this.smooth * (breezeGain - this.breeze);
      this.nearLevel += this.smooth * (nearGain - this.nearLevel);
      this.farLevel += this.smooth * (farGain - this.farLevel);
      // The pressure stays centred. Only air and the two local
      // resonances move, so the full gust survives on a mono speaker.
      const near = this.near.sample(y) * this.nearLevel;
      const far = this.far.sample(x) * this.farLevel;
      const center = this.body * this.pressure + this.midAir * this.breeze + near + far;
      const sides = this.breeze * (.70 * this.sideAir + .22 * pan * this.midAir)
        + .28 * near - .37 * far;
      left[i] = limit(center + sides);
      right[i] = limit(center - sides);
    }
  }
}
