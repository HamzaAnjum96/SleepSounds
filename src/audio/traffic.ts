// Update vehicle positions on a fixed sample clock, independent of how the
// worklet or offline renderer partitions its buffers.
const STEP = 128;

// Bandpass with unit RMS for a uniform [-1,1] input. Keeping the noise power
// independent of bandwidth lets an engine change pitch without changing level.
class Band {
  private x1 = 0;
  private x2 = 0;
  private y1 = 0;
  private y2 = 0;
  private gain = 0;
  private a = 0;
  private b = 0;

  tune(hz: number, rate: number, q: number) {
    const angle = 2 * Math.PI * hz / rate;
    const width = Math.sin(angle) / (2 * q);
    this.a = 2 * Math.cos(angle) / (1 + width);
    this.b = (width - 1) / (1 + width);
    this.gain = Math.sqrt(3 * width / (1 + width));
  }

  sample(x: number) {
    const y = this.gain * (x - this.x2) + this.a * this.y1 + this.b * this.y2;
    this.x2 = this.x1;
    this.x1 = x;
    this.y2 = this.y1;
    this.y1 = y;
    return y;
  }
}

// Two opposing lanes each have a continuous road wash and a changing
// foreground vehicle. The initial offsets put traffic in motion at start.
class Lane {
  private readonly rumble = new Band();
  private readonly motor = new Band();
  private readonly overtone = new Band();
  private readonly tread = new Band();
  private readonly spray = new Band();
  private phase = 1;
  private duration = 0;
  private engineHz = 0;
  private tyreHz = 0;
  private weight = 0;
  private speed = 0;
  private low = 0;
  private air = 0;
  private surface = 0;
  private grain = 0;
  private cut = 0;
  private body = 0;
  private engine = 0;
  private hiss = 0;
  private detail = 0;
  private hissStep = 0;
  private detailStep = 0;
  private readonly bassCut: number;
  private readonly topCut: number;
  pan = 0;

  constructor(private readonly rate: number, private readonly random: () => number,
    private readonly direction: number) {
    this.rumble.tune(155, rate, .46);
    this.spray.tune(2500, rate, .68);
    this.topCut = 1 - Math.exp(-2 * Math.PI * 7380 / rate);
    this.bassCut = 1 - Math.exp(-2 * Math.PI * 530 / rate);
  }

  advance(density: number, distance: number, tyres: number) {
    const { rate, random } = this;
    if (this.phase >= 1) {
      this.phase = this.duration ? this.phase - 1 : (this.direction > 0 ? .23 : .57);
      this.duration = 5.5 + 7 * random();
      this.speed = .8 + .42 * random();
      this.weight = .72 + .53 * random();
      this.engineHz = 64 + 57 * random();
      this.tyreHz = 865 + 391 * random();
    }

    const flow = .42 + 1.98 * density * density;
    const time = (this.phase - .42) * this.duration / flow;
    // Slower fall than rise as the sound trails the vehicle. The taper
    // reaches zero at either end, before drawing the next engine and tyres.
    const x = time * this.speed / ((time < 0 ? .58 : 1.08) + distance * .77);
    const radial = x / Math.sqrt(1 + x * x);
    const edge = Math.min(1, 6 * Math.min(this.phase, 1 - this.phase));
    const pass = edge * edge * (3 - 2 * edge) / (1 + x * x);
    this.phase += STEP * flow / (rate * this.duration);
    const close = (1.24 - .55 * distance) * pass * this.weight;
    // Irregular changes of road surface ride on the passing tread.
    const k = STEP / (.067 * rate);
    this.grain += Math.sqrt(k) * .24 * (2 * random() - 1) - k * this.grain;
    const pitch = 1 / (1 + .085 * this.speed * radial);
    this.motor.tune(this.engineHz * pitch, rate, 49);
    this.overtone.tune(2 * this.engineHz * pitch, rate, 34);
    this.tread.tune(1130 + pass * (this.tyreHz * pitch - 1130), rate, 2 + .77 * pass);
    const far = .85 + .30 * density;
    const level = (.47 + 1.325 * tyres) * (1.39 - .60 * distance);
    const tread = level / (1 + .42 * Math.max(0, level - 1));
    this.cut = 1 - Math.exp(-2 * Math.PI * (1100 + 1660 * (1 - distance) + 840 * pass) / rate);
    this.body = .020 * far + .015 * close;
    this.engine = .017 * close;
    // Interpolate rapid variations in the hiss between position updates.
    const grain = Math.max(-.35, Math.min(.35, this.grain));
    const hiss = tread * (.016 * far + .046 * close * (1 + grain));
    const detail = tread * (.002 * far + .024 * close * pass * (1 + 2 * grain));
    this.hissStep = (hiss - this.hiss) / STEP;
    this.detailStep = (detail - this.detail) / STEP;
    this.pan = this.direction * (.36 + .39 * radial * pass);
  }

  sample() {
    const random = this.random;
    this.low += this.bassCut * (this.rumble.sample(random() * 2 - 1) - this.low);
    this.hiss += this.hissStep;
    this.detail += this.detailStep;
    const tyres = this.hiss * this.tread.sample(random() * 2 - 1)
      + this.detail * this.spray.sample(random() * 2 - 1);
    this.air += this.cut * (tyres - this.air);
    this.surface += this.topCut * (this.air - this.surface);
    const x = random() * 2 - 1;
    const motor = this.motor.sample(x) + .56 * this.overtone.sample(x);
    return this.body * this.low + this.engine * motor + this.surface;
  }
}

function limit(x: number) {
  const excess = Math.abs(x) - .55;
  return excess <= 0 ? x : Math.sign(x) * (.55 + excess / (1 + 4 * excess));
}

export class TrafficVoice {
  private readonly near: Lane;
  private readonly far: Lane;
  private readonly smooth: number;
  private remaining = 0;
  private density = 0;
  private distance = 0;
  private tyres = 0;
  private started = false;

  constructor(rate: number, random: () => number) {
    this.near = new Lane(rate, random, 1);
    this.far = new Lane(rate, random, -1);
    this.smooth = 1 - Math.exp(-STEP / (.08 * rate));
  }

  render(left: Float32Array, right: Float32Array, density: number, distance: number, tyres: number) {
    const { near, far } = this;
    for (let i = 0; i < left.length; i++) {
      if (!this.remaining) {
        const k = this.started ? this.smooth : 1;
        this.started = true;
        this.density += k * (density - this.density);
        this.distance += k * (distance - this.distance);
        this.tyres += k * (tyres - this.tyres);
        near.advance(this.density, this.distance, this.tyres);
        far.advance(this.density, this.distance, this.tyres);
        this.remaining = STEP;
      }
      this.remaining--;
      const a = near.sample(), b = far.sample();
      const mid = a + b;
      const side = a * near.pan + b * far.pan;
      left[i] = limit(mid + side);
      right[i] = limit(mid - side);
    }
  }
}
