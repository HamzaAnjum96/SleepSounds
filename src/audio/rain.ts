// Rain at three distances. The diffuse spray fills the gaps between tiny
// splashes. A nearer drop has a short splash, a later surface response and
// sometimes a much smaller secondary impact from the same direction.
export const rainDefaults = {
  intensity: .48, heaviness: .42, surface: .55, bed: .62,
  drops: .07, movement: .22, space: .18, metallic: 0,
};

// Noise through a pair of damped poles with zeros at DC and Nyquist.
// The numerator gain keeps white noise power stable across sample rates.
class Band {
  private a: number;
  private b: number;
  private gain: number;
  private y1 = 0;
  private y2 = 0;
  constructor(rate: number, hz: number, bandwidth: number) {
    const r = Math.exp(-Math.PI * bandwidth / rate);
    this.a = 2 * r * Math.cos(2 * Math.PI * hz / rate);
    this.b = r * r;
    this.gain = Math.sqrt((1 - this.b) * .5);
  }
  tick(x: number) {
    const y = this.a * this.y1 - this.b * this.y2 + x * this.gain;
    this.y2 = this.y1;
    this.y1 = y;
    return y;
  }
}

// Slowly varying local rainfall. Left and right patches change on their
// own clocks. Broader changes in the distant spray also reach the close drops.
class Drift {
  private time = 0;
  private value = 0;
  private target = 0;

  step(dt: number, period: number, random: () => number) {
    this.time -= dt;
    if (this.time <= 0) {
      this.time += period * (.48 + random());
      this.target = random() * 2 - 1;
    }
    this.value += (this.target - this.value) * (1 - Math.exp(-dt * 3 / period));
    return this.value;
  }
}

class Spray {
  private low: Band;
  private mid: Band;
  private high: Band;
  private smooth = 0;
  private cutoff: number;
  private prev = 0;
  private prev2 = 0;
  constructor(rate: number) {
    this.cutoff = 1 - Math.exp(-2 * Math.PI * 2700 / rate);
    this.low = new Band(rate, 230, 275);
    this.mid = new Band(rate, 1320, 1450);
    this.high = new Band(rate, 4220, 3350);
  }
  tick(x: number, weight: number, air: number) {
    const drive = x - this.prev2;
    this.prev2 = this.prev;
    this.prev = x;
    const sum = weight * this.low.tick(drive) + this.mid.tick(drive) + air * this.high.tick(drive);
    this.smooth += this.cutoff * (sum - this.smooth);
    return this.smooth;
  }
}

// A strike keeps only its filter, envelope and destination offsets.
class Strike {
  a = 0; b = 0; fade = 0; rise = 0; envelope = 0;
  gainL = 0; gainR = 0; room = 0;
  lt = 0; rt = 0; echo = 0; length = 0; index = 0; seed = 0;
  x1 = 0; x2 = 0; y1 = 0; y2 = 0;
}

export class RainVoice {
  // 128 concurrent tails plus one spare slot for unusually dense showers.
  private readonly strikes = Array.from({ length: 129 }, () => new Strike());
  private active = 0;
  private quantum = 128;
  private rate: number;
  private random: () => number;
  private mid: Spray;
  private side: Spray;
  // The longest combination of scatter delay, resonant tail and early
  // reflection fits inside the ring. Nothing is allocated per impact.
  // Chunks can mix in a different order. Round only at the stereo output.
  private left: Float64Array;
  private right: Float64Array;
  private mask: number;
  private cursor = 0;
  private fineGap = 0;
  private nearGap = 0;
  private readonly front = new Drift();
  private readonly west = new Drift();
  private readonly east = new Drift();
  private local = 0;
  private lean = 0;
  private wash = 0;
  private noiseState: number;

  constructor(rate: number, random: () => number) {
    this.rate = rate;
    this.random = random;
    this.noiseState = (random() * 4294967296 | 0) || 1;
    this.mid = new Spray(rate);
    this.side = new Spray(rate);
    const size = 2 ** Math.ceil(Math.log2(.2 * rate));
    this.left = new Float64Array(size);
    this.right = new Float64Array(size);
    this.mask = size - 1;
  }

  // Keep the high-rate noise independent of the arrival clocks. Changing
  // the length of a tail leaves the rest of the shower undisturbed.
  private noise() {
    let x = this.noiseState;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.noiseState = x;
    return x / 2147483648;
  }

  // Excite a small resonant patch with a fresh, exponentially decaying
  // burst of noise. Timing is in milliseconds, including the interaural lag.
  private strike(start: number, pan: number, amp: number, hz: number,
    bandwidth: number, attack: number, decay: number, room: number) {
    const { rate, random } = this;
    const s = this.strikes[this.active];
    const r = Math.exp(-Math.PI * bandwidth / rate);
    const speed = 1000 / rate;
    const pos = this.cursor + Math.round(start / speed);
    s.a = 2 * r * Math.cos(2 * Math.PI * Math.min(.40 * rate, hz) / rate);
    s.b = r * r;
    s.fade = Math.exp(-speed / decay);
    s.rise = speed / attack;
    s.length = Math.ceil(5 * decay / speed);
    s.envelope = amp * Math.sqrt((1 - s.b) * .5);
    s.gainL = Math.sqrt(1 - pan);
    s.gainR = Math.sqrt(1 + pan);
    s.room = room;
    s.lt = pos + Math.round(Math.max(0, pan) * .43 / speed);
    s.rt = pos + Math.round(Math.max(0, -pan) * .43 / speed);
    s.seed = (random() * 4294967296 | 0) || 1;
    s.echo = pos + Math.round((4 + random() * 13) / speed);
    s.x1 = s.x2 = s.y1 = s.y2 = s.index = 0;

    // The last slot is scratch space for overflow. Render that hit in
    // full to preserve the tails and avoid allocating on the audio thread.
    const limit = this.active === this.strikes.length - 1 ? s.length : this.quantum;
    if (this.advance(s, limit)) this.active++;
  }

  private advance(s: Strike, count: number) {
    const { left, right, mask } = this;
    const { a, b, lt, rt, echo, gainL, gainR, room, rise, fade, length } = s;
    const speed = 1000 / this.rate;
    const end = Math.min(length, s.index + count);
    let { seed, x1, x2, y1, y2, envelope } = s;
    for (let i = s.index; i < end; i++) {
      seed ^= seed << 13;
      seed ^= seed >>> 17;
      seed ^= seed << 5;
      const x = (seed / 2147483648) * envelope * Math.min(1, i * rise);
      const response = a * y1 - b * y2 + (x - x2);
      const y = response * Math.min(1, (length - i) * speed);
      left[(lt + i) & mask] += y * gainL;
      right[(rt + i) & mask] += y * gainR;
      left[(echo + i) & mask] += y * gainR * room;
      right[(echo + i) & mask] += y * gainL * room;
      x2 = x1; x1 = x;
      y2 = y1; y1 = response;
      envelope *= fade;
    }
    if (end === length) return false;
    s.index = end;
    s.seed = seed;
    s.envelope = envelope;
    s.x1 = x1; s.x2 = x2;
    s.y1 = y1; s.y2 = y2;
    return true;
  }

  // A drop on water briefly traps air. Its pitch rises as the cavity
  // shrinks. Keep the ring short enough to blend with the splash.
  private ripple(delay: number, pan: number, weight: number, amp: number) {
    const { random, rate, left, right, mask } = this;
    const hz = (1660 + random() * 3240) * (1.18 - .76 * weight);
    const bend = .08 + .19 * random();
    const angle = 2 * Math.sin(Math.PI * Math.min(.25, hz / rate));
    const life = (.00105 + .0017 * weight) * (.72 + .55 * random()) * rate;
    const decay = Math.exp(-1 / life);
    const duration = Math.ceil(life * 5);
    const base = this.cursor + Math.round(delay * .001 * rate);
    const lt = base + Math.round(Math.max(0, pan) * .00043 * rate);
    const rt = base + Math.round(Math.max(0, -pan) * .00043 * rate);
    const l = amp * Math.sqrt(1 - pan), r = amp * Math.sqrt(1 + pan);
    let x = 0, y = 1, envelope = 1;
    for (let i = 0; i < duration; i++) {
      const step = angle * (1 + bend * (1 - envelope));
      x += step * y;
      y -= step * x;
      const square = envelope * envelope;
      const sample = x * envelope * (1 - square * square);
      left[(lt + i) & mask] += sample * l;
      right[(rt + i) & mask] += sample * r;
      envelope *= decay;
    }
  }

  private drop(p: Record<string, number>, gain: number, width: number, near: boolean) {
    const { random } = this;
    const { heaviness, metallic, surface, space, drops } = p;
    // Bias a patch toward one side without cutting off its outer edge.
    const position = 2 * random() - 1;
    const pan = (position + this.lean * (1 - position * position)) * width;
    const size = .6 * random() + .4 * heaviness;
    const weight = random();
    const amp = gain * (.47 + weight * weight) * (.74 + size * .49);
    const room = .05 + space * .34;
    const shelter = drops * (1 - metallic);
    const splash = (1850 + random() * 3050) * (1.25 - .61 * size + .21 * metallic - .17 * shelter);
    this.strike(0, pan, amp * (near ? .94 - .20 * surface : .50 + .13 * metallic), splash,
      splash * (.37 + .46 * random()), .20 + .48 * surface, 1.28 + size * 1.51, room);
    if (!near) return;

    const hard = 1 - surface;
    // A fraction of heavier drops collect on a hard surface and drain
    // from the same edge. The response changes little between beads.
    const runoff = hard * drops * space * (1 - metallic);
    if (random() < runoff * (.13 + size * .67)) {
      const contact = 1550 + 1250 * metallic + random() * 640;
      let time = 7 + 12 * random();
      let volume = amp * (.68 + random() * .28);
      const count = random() < .65 ? 2 : 3;
      for (let i = 0; i < count; i++) {
        time += 10 + random() * 31;
        this.strike(time, pan, volume, contact * (.88 + random() * .24),
          320 + random() * 390, .41, 2.9, room);
        volume *= .72;
      }
    }
    const pitch = (1260 + random() * 1370) * (1.19 - size * .75 - shelter * .19) * (1 + metallic * 1.10);
    const depth = 2.09 + 1.96 * size + drops * (3.1 + metallic * 2.4);
    this.strike(.15 + random() * 1.6, pan, amp * (.87 + size * .23),
      pitch, pitch * (.24 + .17 * surface + random() * .28) * (1 - .46 * metallic),
      .48 + surface * .95, depth, room);

    // Secondary beads land in short, irregular groups on the same
    // patch. A heavy hit throws more spray, each following bead is smaller.
    const wet = surface * surface * (1 - metallic);
    if (random() < .13 + .42 * drops + .42 * wet + .19 * size) {
      const count = 1 + Math.floor(random() * (1 + size * 1.5 + wet));
      let delay = 1.5;
      let bead = amp * (.39 + .34 * random());
      for (let i = 0; i < count; i++) {
        delay += 2 + random() ** 2 * (14 + 19 * space);
        const direction = pan * .93 + (random() - .5) * .12;
        this.strike(delay, direction, bead, pitch * (1.15 + random()),
          540 + random() * 810, .24, 1.1 + size * 2, room);
        if (random() < wet) this.ripple(delay + 1.5, direction, size * .71, bead * .73);
        bead *= .69;
      }
    }
    if (random() < 1.14 * wet) {
      this.ripple(1.4 + random() * 3.8, pan, size, amp * (.41 + .82 * wet));
    }
    // Adjacent strikes excite the same sheet. Its modes vary much less
    // than the sound of the water, even across very different drop sizes.
    if (metallic > 0 && random() < metallic * metallic) {
      const mode = random() < .61 ? 810 : 1570;
      this.strike(.5, pan, amp * metallic * .36, mode * (.93 + random() * .14),
        60 + random() * 100, .8, 12 + metallic * 8, room);
    }
    // Three parts of a wooden roof have distinct damped modes.
    const timber = shelter * hard * heaviness;
    if (random() < timber * (1 + size)) {
      const board = pan < -.22 ? 655 : pan > .24 ? 905 : 780;
      this.strike(.92, pan * .76, amp * (.34 + .68 * timber),
        board * (.9 + .20 * random()), 215 + random() * 195, .67, 3 + 3.4 * size, room);
    }
    // Harder surfaces also carry a lower thump.
    if (random() < .04 + (size * size + hard * .61) * (.48 + .38 * drops)) {
      this.strike(1.2, pan, amp * (.14 + .21 * size + drops * .60) * (1 - metallic * .35),
        pitch * (.39 + .29 * random()), 205 + random() * 310, .96, depth * (.71 + hard * .73), room);
    }
  }

  render(left: Float32Array, right: Float32Array, p: Record<string, number>) {
    // Finish the current block of existing tails before reading the ring.
    this.quantum = left.length;
    for (let i = this.active - 1; i >= 0; i--) {
      const strike = this.strikes[i];
      if (!this.advance(strike, this.quantum)) {
        this.strikes[i] = this.strikes[--this.active];
        this.strikes[this.active] = strike;
      }
    }
    const { rate, random, mask } = this;
    const { intensity, heaviness, bed, movement, metallic, drops, space } = p;
    // A shower first changes in the distance. The density of close
    // drops catches up gradually, while the spray can shift to one side.
    const dt = left.length / rate;
    const motion = Math.sqrt(movement) * (1 - .34 * intensity ** 3);
    const weather = this.front.step(dt, 2.1, random) * motion;
    const west = this.west.step(dt, .46, random) * motion;
    const east = this.east.step(dt, .57, random) * motion;
    const patch = (west + east) * .5;
    this.local += (weather - this.local) * (1 - Math.exp(-dt / .4));
    this.lean = (east - west) * .25;
    const rain = intensity * (1 + .37 * weather);
    const fineRate = (78 + 710 * rain) * (1 + .51 * patch);
    const nearRate = (7 + 51 * intensity + drops * 18) * (1 + .44 * this.local + .38 * patch);
    const width = .49 + .46 * space;
    const level = .56 + .83 * intensity + .04 * drops;
    const fine = .0205 * level * (.62 + .60 * bed);
    // Let larger drops linger as the taps come forward, compensating
    // for the extra energy of the longer, ringing tails.
    const presence = .61 + .44 * (1 - Math.exp(-36 * drops)) + .27 * drops;
    const near = .045 * level * presence * (1 + .22 * drops * heaviness) / (1 + .19 * intensity + .57 * drops + .16 * metallic);
    const body = (.35 + heaviness * .60 + .23 * drops * (1 - metallic)) * (1 + .18 * this.local);
    const air = (.52 + .41 * metallic - .32 * drops) * (1 + .30 * patch - .12 * this.local);
    const target = .0232 * (1 + .05 * drops) * bed * (.38 + rain * 1.35) * (1 + .22 * patch);
    const slew = 1 - Math.exp(-1 / (.025 * rate));
    // The low end stays near the centre. Fine spray has more stereo width.
    const spread = .67 + space * .33;
    const sideBody = body * .63;
    const sideAir = air * 1.42;
    const lean = this.lean * .35;

    // Count down in expected arrivals. A change of intensity affects
    // the next impact immediately without restarting either clock.
    for (let i = 0; i < left.length; i++) {
      if ((this.fineGap -= fineRate / rate) <= 0) {
        this.drop(p, fine, .18 + .84 * width, false);
        this.fineGap += -Math.log(1 - random());
      }
      if ((this.nearGap -= nearRate / rate) <= 0) {
        this.drop(p, near, width, true);
        this.nearGap += -Math.log(1 - random());
      }
      this.wash += (target - this.wash) * slew;
      const mid = this.wash * this.mid.tick(this.noise(), body, air);
      const side = this.wash * this.side.tick(this.noise(), sideBody, sideAir) * spread;
      const pos = this.cursor;
      left[i] = (mid + side) * (1 - lean) + this.left[pos];
      right[i] = (mid - side) * (1 + lean) + this.right[pos];
      this.left[pos] = this.right[pos] = 0;
      this.cursor = (pos + 1) & mask;
    }
  }
}
