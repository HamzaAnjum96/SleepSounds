// Rain at three distances. The diffuse spray fills the gaps between tiny
// splashes. A nearer drop has a short splash, a damped surface response and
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
  private deep: Band;
  private low: Band;
  private mid: Band;
  private high: Band;
  private smooth = 0;
  private cutoff: number;
  private prev = 0;
  private prev2 = 0;
  constructor(rate: number) {
    this.cutoff = 1 - Math.exp(-2 * Math.PI * 3000 / rate);
    this.deep = new Band(rate, 152, 190);
    this.low = new Band(rate, 275, 430);
    this.mid = new Band(rate, 1170, 1510);
    this.high = new Band(rate, 4480, 3800);
  }
  tick(x: number, weight: number, air: number, depth: number) {
    const drive = x - this.prev2;
    this.prev2 = this.prev;
    this.prev = x;
    const sum = depth * this.deep.tick(drive) + weight * this.low.tick(drive)
      + this.mid.tick(drive) + air * this.high.tick(drive);
    this.smooth += this.cutoff * (sum - this.smooth);
    return this.smooth;
  }
}

// A strike keeps only its filter, envelope and destination offsets.
class Strike {
  a = 0; b = 0; fade = 0; rise = 0; envelope = 0;
  damp = 0; filtered = 0;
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
  private runoffGap: number;
  private beads = 0;
  private edge = 0;
  private contact = 0;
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
    this.runoffGap = .4 + random();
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
    bandwidth: number, attack: number, decay: number, room: number, cutoff = 0) {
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
    // The surface absorbs high frequencies in the tail of a tap.
    s.damp = cutoff ? 1 - Math.exp(-2 * Math.PI * cutoff / rate) : 1;
    s.filtered = 0;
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
    const { a, b, lt, rt, echo, gainL, gainR, room, rise, fade, length, damp } = s;
    const speed = 1000 / this.rate;
    const end = Math.min(length, s.index + count);
    let { seed, x1, x2, y1, y2, envelope, filtered } = s;
    for (let i = s.index; i < end; i++) {
      seed ^= seed << 13;
      seed ^= seed >>> 17;
      seed ^= seed << 5;
      const x = (seed / 2147483648) * envelope * Math.min(1, i * rise);
      const response = a * y1 - b * y2 + (x - x2);
      filtered += damp * (response - filtered);
      const y = filtered * Math.min(1, (length - i) * speed);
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
    s.filtered = filtered;
    s.envelope = envelope;
    s.x1 = x1; s.x2 = x2;
    s.y1 = y1; s.y2 = y2;
    return true;
  }

  // A drop on water briefly traps air. Its pitch rises as the cavity
  // shrinks. Keep the ring short enough to blend with the splash.
  private ripple(delay: number, pan: number, weight: number, amp: number) {
    const { random, rate, left, right, mask } = this;
    const hz = (1560 + random() * 2960) * (1.14 - .72 * weight);
    const bend = .055 + .14 * random();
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

  // Rain collecting at a roof edge or sill releases a short train of
  // drops. Each train falls on the same patch. The next bead takes
  // longer to collect as the flow slows. Count down between impacts so
  // the whole train never has to fit in the delay buffer.
  private runoff(p: Record<string, number>, gain: number, width: number) {
    const { random } = this;
    const { metallic, heaviness, space } = p;
    if (!this.beads) {
      this.edge = (random() < .5 ? -1 : 1) * (.38 + .58 * random()) * width;
      this.contact = (920 + 420 * random()) * (1.46 - .96 * heaviness + 1.32 * metallic);
      this.beads = 2 + Math.floor(3 * random());
    }
    const pan = this.edge + (random() - .5) * .08;
    const pitch = this.contact * (.92 + .16 * random());
    const amp = gain * (.70 + .16 * this.beads) * (.82 + .36 * random());
    const room = .1 + .46 * space;
    this.strike(0, pan, amp, pitch, .19 * pitch, .63, 7.2, room, pitch * 1.35);
    this.strike(1.6, pan, amp * .55, 2300 + 1500 * random(), 1250, .29, 1.76, room);
    if (random() < heaviness) this.ripple(2.4, pan, .54 + .31 * random(), amp * .75);
    this.beads--;
    this.runoffGap = this.beads ? (.08 + .29 * random()) / this.beads : .6 - Math.log(1 - random());
  }

  private drop(p: Record<string, number>, gain: number, width: number, near: boolean) {
    const { random } = this;
    const { heaviness, metallic, surface, space, drops } = p;
    // Bias a patch toward one side without cutting off its outer edge.
    const position = 2 * random() - 1;
    const pan = (position + this.lean * (1 - position * position)) * width;
    const size = .6 * random() + .4 * heaviness;
    const weight = random();
    const impact = gain * (.47 + weight * weight) * (.74 + size * .49);
    const room = .05 + space * .34;
    const cover = drops * (1 - metallic);
    const splash = (1850 + random() * 3050) * (1.25 - .61 * size + .21 * metallic - .17 * cover);
    const hard = 1 - surface;
    const timber = cover * hard * heaviness;
    // Shallow hits scatter into bright spray. Steeper ones transfer more
    // energy to the surface. Sometimes the splash follows the tap.
    const angle = near ? random() : 0;
    const spray = near ? (.11 + 1.18 * angle) * (1 - .79 * timber) : .56 + .09 * metallic - .32 * timber;
    this.strike(near ? random() ** 2 * 4.5 : 0, pan, impact * spray, splash,
      splash * (.30 + .42 * random()), .22 + .50 * surface, 1.18 + size * 1.57, room);
    if (!near) return;

    const amp = impact * (1.42 - .82 * angle);
    const pitch = (1260 + random() * 1370) * (1.19 - size * .75 - cover * .19)
      * (1 + metallic * 1.10 - .63 * timber);
    const depth = 2.09 + 1.96 * size + drops * (3.1 + metallic * 2.4);
    this.strike(.18 + random() * 1.15, pan, amp * (.96 + size * .21),
      pitch, pitch * (.24 + .17 * surface + random() * .28) * (1 - .46 * metallic),
      .49 + surface * .78, depth, room, pitch * (1.15 + .7 * angle));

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
          540 + random() * 810, .24, 1.1 + size * 2, room, 2900 + 3300 * metallic);
        if (random() < wet) this.ripple(delay + 1.5, direction, size * .71, bead * .73);
        bead *= .69;
      }
    }
    if (random() < 1.29 * wet) {
      this.ripple(1.4 + random() * 3.8, pan, size, amp * (.86 + .36 * wet));
    }
    // Adjacent strikes excite the same sheet. Its modes vary much less
    // than the sound of the water, even across very different drop sizes.
    if (metallic > 0 && random() < metallic * metallic) {
      const mode = random() < .61 ? 810 : 1570;
      this.strike(.5, pan, amp * metallic * .36, mode * (.93 + random() * .14),
        60 + random() * 100, .8, 12 + metallic * 8, room);
    }
    // Three parts of a wooden roof have distinct damped modes.
    if (random() < timber * (1.62 + size)) {
      const board = pan < -.22 ? 476 : pan > .24 ? 742 : 587;
      this.strike(.92, pan * .76, amp * (.76 + .38 * timber),
        board * (.9 + .20 * random()), 160 + random() * 168, .91, 5.4 + 5.6 * size, room, 1450);
    }
    // Harder surfaces also carry a lower thump.
    if (random() < .04 + (size * size + hard * .61) * (.48 + .38 * drops)) {
      this.strike(1.2, pan, amp * (.14 + .21 * size + drops * .60) * (1 - metallic * .35),
        pitch * (.39 + .29 * random()), 205 + random() * 310, .96, depth * (.71 + hard * .73), room, pitch);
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
    const { intensity, heaviness, bed, movement, metallic, drops, space, surface } = p;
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
    const rain = intensity * (1 + .42 * weather);
    const fineRate = (78 + 710 * rain) * (1 + .51 * patch);
    const nearRate = (7 + 51 * intensity + drops * 18) * (1 + .58 * this.local + .18 * patch);
    const shelter = drops * (1 - metallic) * (1 - surface);
    // Between groups, time measures collected rain. Within a group it
    // counts down in seconds, even as the shower changes intensity.
    const runoffRate = 6 * shelter * space * (.18 + rain);
    if (!runoffRate && this.beads) {
      this.beads = 0;
      this.runoffGap = 1;
    }
    const width = .49 + .46 * space;
    const level = .56 + .83 * intensity + .04 * drops;
    const fine = .0215 * level * (.62 + .60 * bed);
    // Let larger drops linger as the taps come forward, compensating
    // for the extra energy of the longer, ringing tails.
    const presence = .61 + .44 * (1 - Math.exp(-36 * drops)) + .27 * drops;
    const near = .046 * level * presence * (1 + .22 * drops * heaviness) * (1 + .24 * shelter)
      / (1 + .19 * intensity + .57 * drops + .16 * metallic + .96 * shelter ** 3);
    const body = (.30 + heaviness * .54 + .55 * shelter) * (1 + .18 * this.local);
    // A roof transmits more of the low wash than the fine hiss outside.
    const depth = (heaviness * .24 + shelter * 1.37) * (1 + .29 * this.local);
    const air = (.65 + .3 * metallic - .10 * drops) * (1 - .96 * shelter) * (1 + .55 * patch - .37 * this.local);
    const target = .0208 * (1 - .29 * shelter) * bed * (.38 + rain * 1.35) * (1 + .22 * patch);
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
      if ((this.runoffGap -= (this.beads ? 1 : runoffRate) / rate) <= 0) {
        this.runoff(p, near, width);
      }
      this.wash += (target - this.wash) * slew;
      const mid = this.wash * this.mid.tick(this.noise(), body, air, depth);
      const side = this.wash * this.side.tick(this.noise(), sideBody, sideAir, depth * .48) * spread;
      const pos = this.cursor;
      left[i] = (mid + side) * (1 - lean) + this.left[pos];
      right[i] = (mid - side) * (1 + lean) + this.right[pos];
      this.left[pos] = this.right[pos] = 0;
      this.cursor = (pos + 1) & mask;
    }
  }
}
