import { NoiseBand } from './voiceFilters';

// The envelope follows the moving point at a fixed control rate across
// both worklet blocks and longer WAV renders. Audio-rate smoothing keeps
// the reversals and live pressure edits continuous.
const STEP = 32;

// Leave light strokes untouched and round off peaks on rough paper.
function soften(x: number) {
  const over = Math.abs(x) - .235;
  return over <= 0 ? x : Math.sign(x) * (.235 + over / (1 + 4 * over));
}

export class PencilVoice {
  private readonly room: NoiseBand;
  private readonly desk: NoiseBand;
  private readonly page: NoiseBand;
  private readonly wood: NoiseBand;
  private readonly lead: NoiseBand;
  private readonly fibre: NoiseBand;
  private readonly tooth: NoiseBand;
  private readonly dust: NoiseBand;
  private readonly side: NoiseBand;
  private readonly smooth: number;
  private remaining = 0;
  private time = 0;
  private length = 0;
  private gap = 0;
  private run = 0;
  private speed = 1;
  private weight = 1;
  private angle = 1;
  private tilt = 0;
  private pan = 0;
  private targetPan = 0;
  private direction = 1;
  private texture = 0;
  private roughness = 0;
  private targetDrag = 0;
  private targetScratch = 0;
  private targetAir = 0;
  private drag = 0;
  private scratch = 0;
  private air = 0;

  constructor(private readonly rate: number, private readonly random: () => number) {
    this.smooth = 1 - Math.exp(-1 / (.004 * rate));
    this.room = new NoiseBand(rate, 111, 2.2);
    this.desk = new NoiseBand(rate, 222, 4.6);
    this.page = new NoiseBand(rate, 316, 2.7);
    this.wood = new NoiseBand(rate, 1450, 2.9);
    this.lead = new NoiseBand(rate, 2180, 5.4);
    // Broader resonances keep rough paper from whistling as pressure rises.
    this.fibre = new NoiseBand(rate, 4410, 4.6);
    this.tooth = new NoiseBand(rate, 7550, 5.5);
    this.dust = new NoiseBand(rate, 10800, 1.8);
    this.side = new NoiseBand(rate, 6420, 1.5);
  }

  private stroke(pace: number) {
    const { random } = this;
    if (!this.run) {
      this.run = 2 + Math.floor(8 * random());
      this.speed = .75 + .48 * random();
      this.angle = .74 + .48 * random();
      this.targetPan = .48 * (random() - .5);
    }
    // Short runs share a tempo. Reversing the stroke changes which end
    // of the sweep bears the most weight. A lifted point leaves a rest.
    this.direction *= -1;
    this.tilt = this.direction * (.2 + .71 * random());
    this.weight = .74 + .5 * random();
    const span = (.117 + .115 * random()) * this.speed / (.6 + .9 * pace);
    this.length = span * (.64 + .22 * random());
    this.gap = span + (--this.run ? 0 : .126 + .315 * random());
    this.time = 0;
  }

  private advance(pace: number, grain: number, pressure: number) {
    if (this.time >= this.gap) this.stroke(pace);
    const progress = Math.min(1, this.time / this.length);
    this.time += STEP / this.rate;
    const arc = 4 * progress * (1 - progress);
    // The initial contact can briefly catch on the grain before the
    // point slides freely.
    const catchTime = Math.min(1, progress * 5);
    const catchForce = 4 * catchTime * (1 - catchTime) * (.28 - .21 * this.tilt);
    const speed = arc * (1 + this.tilt * (progress - .5)) + catchForce;
    // Small, irregular patches of rough paper vary the friction faster
    // than the motion of the pencil.
    if (--this.texture <= 0) {
      this.texture = this.rate * (.002 + .009 * this.random()) / STEP;
      this.roughness = 2 * this.random() - 1;
    }
    const touch = this.weight * (.64 + .9 * pressure);
    const friction = speed * touch * (1 + (.15 + .45 * grain) * this.roughness);
    this.targetDrag = .033 * (arc + catchForce) * touch;
    this.targetScratch = .035 * friction / this.angle;
    this.targetAir = .061 * friction * this.angle * (.39 + 1.22 * grain);
  }

  render(left: Float32Array, right: Float32Array, pace: number, grain: number, pressure: number) {
    const random = this.random;
    for (let i = 0; i < left.length; i++) {
      if (!this.remaining) {
        this.advance(pace, grain, pressure);
        this.remaining = STEP;
      }
      this.remaining--;
      this.pan += this.smooth * (this.targetPan - this.pan);
      this.drag += this.smooth * (this.targetDrag - this.drag);
      this.scratch += this.smooth * (this.targetScratch - this.scratch);
      this.air += this.smooth * (this.targetAir - this.air);
      const desk = this.desk.sample(2 * random() - 1);
      const page = this.page.sample(2 * random() - 1);
      const paper = .75 * desk + .49 * page;
      const tip = .62 * this.wood.sample(2 * random() - 1) + .7 * this.lead.sample(2 * random() - 1);
      const grit = .45 * this.fibre.sample(2 * random() - 1) + .57 * this.tooth.sample(2 * random() - 1)
        + .36 * this.dust.sample(2 * random() - 1);
      const line = this.scratch * tip + this.air * grit;
      const mid = .0142 * this.room.sample(2 * random() - 1) + this.drag * paper + line;
      const side = (.00055 + .28 * this.air) * this.side.sample(2 * random() - 1)
        + this.pan * line + this.drag * (.135 * desk - .205 * page);
      left[i] = soften(mid + side);
      right[i] = soften(mid - side);
    }
  }
}
