// A submerged, moving field. The low current is common to both channels.
// Short, soft air pockets surface in irregular groups, with no sustained
// whistles or pitch sweeps. State is retained across audio render quanta.
export class UnderwaterVoice {
  private readonly sr: number;
  private readonly random: () => number;
  private readonly rateGain: number;
  private readonly subCut: number;
  private readonly sideCut: number;
  private deep = 0; private pressure = 0;
  private bass = 0; private mid = 0;
  private side = 0; private sideTop = 0; private sideBass = 0;
  private drift = 0; private target = 0; private change = 0;
  private eddy = 0; private flutter = 0; private hold = 0;
  private pending = 0; private gap = 0; private duration = 0; private age = 0;
  private pan = 0; private position = 0;
  private phase = 0; private rate = 0; private size = 0;
  private bubbleTone = 0;

  constructor(sr: number, random: () => number) {
    this.sr = sr;
    this.random = random;
    this.rateGain = Math.sqrt(sr / 44100);
    this.subCut = 1 - Math.exp(-2 * Math.PI * 54 / sr);
    this.sideCut = 1 - Math.exp(-2 * Math.PI * 205 / sr);
    this.gap = sr * (.16 + random() * .61);
  }

  render(left: Float32Array, right: Float32Array, depth: number, bubbles: number, current: number) {
    const sr = this.sr, random = this.random;
    const cutoff = 1 - Math.exp(-2 * Math.PI * (380 - 260 * depth) / sr);
    const detail = 1 - Math.exp(-2 * Math.PI * (840 - 470 * depth) / sr);
    const smooth = 1 - Math.exp(-2 * Math.PI * (1270 - 500 * depth) / sr);
    const gain = 1.46 + 1.32 * depth * depth;
    const driftSlew = 1 / (sr * .95);
    const eddySlew = 1 / (sr * .16);

    for (let i = 0; i < left.length; i++) {
      if (--this.change <= 0) {
        this.target = random() * 2 - 1;
        this.change = sr * (1.25 + random() * 4.1) / (.72 + current * .72);
      }
      if (--this.hold <= 0) {
        this.flutter = 2 * random() - 1;
        this.hold = sr * (.14 + random() * .7);
      }
      this.drift += driftSlew * (this.target - this.drift);
      this.eddy += eddySlew * (this.flutter - this.eddy);
      const turbulence = 1 + current * (.53 * this.drift + .13 * this.eddy);
      const x = (random() * 2 - 1) * this.rateGain;
      const y = (random() * 2 - 1) * this.rateGain;
      this.deep += this.subCut * (x - this.deep);
      this.pressure += this.subCut * (x - this.deep - this.pressure);
      this.bass += cutoff * (x - this.deep - this.pressure - this.bass);
      this.mid += cutoff * (this.bass - this.mid);
      this.sideBass += this.sideCut * (y - this.sideBass);
      this.side += detail * (y - this.sideBass - this.side);
      this.sideTop += detail * (this.side - this.sideTop);
      const body = this.mid * gain * turbulence;
      const water = this.sideTop * (.16 + .32 * current) * (1 + .26 * this.eddy);

      if (--this.gap <= 0) {
        if (this.pending === 0) {
          this.position = random() - .5;
          this.pending = 1 + Math.floor(random() * (1 + bubbles * 4));
        }
        this.pan = this.position + (random() - .5) * .31;
        this.age = 0;
        this.phase = 0;
        this.rate = 2 * Math.PI * (285 + random() * (650 - depth * 310)) / sr;
        this.size = bubbles * (.115 + random() * .23) * (1 - .25 * depth);
        this.duration = sr * (.010 + random() * .016);
        this.gap = --this.pending > 0 ? sr * (.045 + random() * .113)
          : sr * (.31 + random() * 1.06) / (.43 + 1.5 * bubbles);
      }
      let air = 0;
      if (this.age < this.duration) {
        const t = this.age++ / this.duration;
        this.phase += this.rate * (1 + .095 * t);
        const window = 4 * t * (1 - t);
        air = this.size * window * window * Math.sin(this.phase);
      }
      this.bubbleTone += smooth * (air - this.bubbleTone);
      left[i] = Math.tanh(body + water + this.bubbleTone * (.83 - this.pan));
      right[i] = Math.tanh(body - water + this.bubbleTone * (.83 + this.pan));
    }
  }
}
