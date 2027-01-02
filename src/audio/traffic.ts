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
  private readonly whine = new Band();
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
  private readonly road: Float32Array;
  private position = 0;
  private axleDelay = 0;
  private cut = 0;
  private body = 0;
  private engine = 0;
  private hiss = 0;
  private detail = 0;
  private hissStep = 0;
  private detailStep = 0;
  private readonly bassCut: number;
  private topCut = 0;
  pan = 0;

  constructor(private readonly rate: number, private readonly random: () => number,
    private readonly direction: number) {
    this.rumble.tune(140, rate, .44);
    this.spray.tune(2500, rate, .68);
    this.road = new Float32Array(Math.ceil(.15 * rate / STEP));
    this.bassCut = 1 - Math.exp(-2 * Math.PI * 530 / rate);
  }

  advance(density: number, distance: number, tyres: number) {
    const { rate, random } = this;
    if (this.phase >= 1) {
      this.phase = this.duration ? this.phase - 1 : (this.direction > 0 ? .23 : .57);
      this.duration = 5.5 + 7 * random();
      this.speed = .8 + .42 * random();
      // A 2.7 m wheelbase at about 28 m/s. Keep the axle delay
      // independent of the density slider.
      this.axleDelay = Math.round(.095 * rate / (this.speed * STEP));
      this.weight = .78 + .41 * random();
      this.engineHz = 64 + 57 * random();
      this.tyreHz = 865 + 391 * random();
    }

    const flow = .42 + 1.98 * density * density;
    const time = (this.phase - .42) * this.duration / flow;
    // Slower fall than rise as the sound trails the vehicle. The taper
    // reaches zero at either end, before drawing the next engine and tyres.
    const x = time * this.speed / ((time < 0 ? .74 : 1.2) + distance * .88);
    const radial = x / Math.sqrt(1 + x * x);
    const edge = Math.min(1, 6 * Math.min(this.phase, 1 - this.phase));
    const taper = edge * edge * (3 - 2 * edge);
    const pass = taper / (1 + x * x);
    const presence = Math.sqrt(pass);
    // A tail of finer spray follows the rear wheels. It peaks later
    // on wet tarmac, when tyre noise is turned up.
    const trail = x - (.11 + .36 * tyres);
    const spray = taper / (1 + trail * trail);
    this.phase += STEP * flow / (rate * this.duration);
    // The engine rises first. Distant cars blend into the other lane
    // for longer, so more of the sound comes from the continuous road.
    const level = (1.02 - .53 * distance) * this.weight;
    const close = level * pass;
    const body = level * taper / (1 + .72 * x * x);
    // Irregular changes of road surface ride on the passing tread.
    const k = STEP / (.095 * rate);
    this.grain += Math.sqrt(k) * .24 * (2 * random() - 1) - k * this.grain;
    // The back wheels cross the same patches of tarmac as the front.
    const rear = this.road[(this.position + this.road.length - this.axleDelay) % this.road.length];
    this.road[this.position] = this.grain;
    if (++this.position === this.road.length) this.position = 0;

    const pitch = 1 / (1 + .085 * this.speed * radial);
    this.motor.tune(this.engineHz * pitch, rate, 49);
    this.overtone.tune(2 * this.engineHz * pitch, rate, 34);
    this.whine.tune(4 * this.engineHz * pitch, rate, 23);
    this.tread.tune(1060 + presence * (this.tyreHz * pitch - 1060), rate, 1.9 + .77 * pass);
    const far = .85 + .30 * density;
    const wet = (.47 + 1.325 * tyres) * (1.39 - .60 * distance);
    const tread = wet / (1 + .42 * Math.max(0, wet - 1));
    // High frequencies fade faster with distance than the rumble.
    // Open both filters briefly as the rear wheels pass.
    this.cut = 1 - Math.exp(-2 * Math.PI * (760 + 1400 * (1 - distance) + 1900 * spray) / rate);
    this.topCut = 1 - Math.exp(-2 * Math.PI * (1380 + 1550 * (1 - distance) + 5500 * spray) / rate);
    this.body = .018 * far + .019 * body;
    this.engine = .016 * body;
    // Interpolate rapid variations in the hiss between position updates.
    const grain = Math.max(-.37, Math.min(.37, .83 * this.grain + .65 * rear));
    const hiss = tread * (.020 * far + .042 * close * (1 + grain));
    const splash = spray * spray * (1 + 1.4 * Math.max(-.4, Math.min(.4, rear)));
    const detail = tread * (.002 * far + .027 * level * splash);
    this.hissStep = (hiss - this.hiss) / STEP;
    this.detailStep = (detail - this.detail) / STEP;
    this.pan = this.direction * (.045 + .24 * radial * presence);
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
    const motor = this.motor.sample(x) + .65 * this.overtone.sample(x) + .48 * this.whine.sample(x);
    return this.body * this.low + this.engine * motor + this.surface;
  }
}

function limit(x: number) {
  const excess = Math.abs(x) - .55;
  return excess <= 0 ? x : Math.sign(x) * (.55 + excess / (1 + 4 * excess));
}

export class TrafficVoice {
  // A short, dispersed reflection fills the stereo field without pulling
  // every individual car hard to one ear. It drops out in mono.
  private readonly reflection: Float32Array;
  private index = 0;
  private readonly offset: number;
  private readonly near: Lane;
  private readonly far: Lane;
  private readonly smooth: number;
  private remaining = 0;
  private density = 0;
  private distance = 0;
  private tyres = 0;
  private started = false;

  constructor(rate: number, random: () => number) {
    this.offset = Math.ceil(.0152 * rate);
    this.reflection = new Float32Array(2 * this.offset);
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
      // Delay then scatter through a single all-pass section.
      const late = this.reflection[this.index];
      const early = this.reflection[(this.index + this.offset) % this.reflection.length];
      const spread = late - .55 * early;
      this.reflection[this.index] = a - b + .55 * early;
      if (++this.index === this.reflection.length) this.index = 0;
      const side = a * near.pan + b * far.pan + .38 * spread;
      left[i] = limit(mid + side);
      right[i] = limit(mid - side);
    }
  }
}
