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
    this.high = new Band(rate, 3780, 3100);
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

export class RainVoice {
  private rate: number;
  private random: () => number;
  private mid: Spray;
  private side: Spray;
  // The longest combination of scatter delay, resonant tail and early
  // reflection fits inside the ring. Nothing is allocated per impact.
  private left: Float32Array;
  private right: Float32Array;
  private mask: number;
  private cursor = 0;
  private fineGap = 0;
  private nearGap = 0;
  private changeIn = 0;
  private patch = 0;
  private front = 0;
  private target = 0;
  private patchTarget = 0;
  private wash = 0;

  constructor(rate: number, random: () => number) {
    this.rate = rate;
    this.random = random;
    this.mid = new Spray(rate);
    this.side = new Spray(rate);
    const size = 2 ** Math.ceil(Math.log2(.2 * rate));
    this.left = new Float32Array(size);
    this.right = new Float32Array(size);
    this.mask = size - 1;
  }

  // Excite a small resonant patch with a fresh, exponentially decaying
  // burst of noise. Timing is in milliseconds, including the interaural lag.
  private strike(start: number, pan: number, amp: number, hz: number,
    bandwidth: number, attack: number, decay: number, room: number) {
    const { rate, mask, random, left, right } = this;
    const r = Math.exp(-Math.PI * bandwidth / rate);
    const a = 2 * r * Math.cos(2 * Math.PI * Math.min(.40 * rate, hz) / rate);
    const b = r * r;
    const speed = 1000 / rate;
    const fade = Math.exp(-speed / decay);
    const rise = speed / attack;
    const length = Math.ceil(5 * decay / speed);
    let envelope = amp * Math.sqrt((1 - b) * .5);
    const gainL = Math.sqrt(1 - pan), gainR = Math.sqrt(1 + pan);
    const pos = this.cursor + Math.round(start / speed);
    const lt = pos + Math.round(Math.max(0, pan) * .43 / speed);
    const rt = pos + Math.round(Math.max(0, -pan) * .43 / speed);
    const echo = pos + Math.round((4 + random() * 13) / speed);
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let i = 0; i < length; i++) {
      const x = (random() * 2 - 1) * envelope * Math.min(1, i * rise);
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
  }

  private drop(p: Record<string, number>, gain: number, width: number, near: boolean) {
    const { random } = this;
    const { heaviness, metallic, surface, space, drops } = p;
    const pan = (2 * random() - 1) * width;
    const size = .6 * random() + .4 * heaviness;
    const weight = random();
    const amp = gain * (.40 + weight * weight * 1.14) * (.68 + size * .62);
    const room = .05 + space * .34;
    const shelter = drops * (1 - metallic);
    const splash = (1850 + random() * 3050) * (1.24 - .67 * size + .21 * metallic - .17 * shelter);
    this.strike(0, pan, amp * (near ? .94 - .20 * surface : .50 + .13 * metallic), splash,
      splash * (.37 + .46 * random()), .13 + .48 * surface, 1.15 + size * 1.65, room);
    if (!near) return;

    const hard = 1 - surface;
    const pitch = (1040 + random() * 1580) * (1.22 - size * .87 - shelter * .13) * (1 + metallic * 1.21);
    const depth = 2.2 + 2.3 * size + drops * (3.1 + metallic * 2.7);
    this.strike(.15 + random() * 1.6, pan, amp * (.8 + size * .36),
      pitch, pitch * (.14 + .28 * surface + random() * .26) * (1 - .46 * metallic),
      .35 + surface * 1.25, depth, room);

    if (random() < .15 + .58 * drops) {
      const delay = 4 + random() ** 2 * 65;
      this.strike(delay, pan, amp * (.3 + random() * .49), pitch * (1.15 + random()),
        350 + random() * 810, .37, depth * .6, room);
    }
    // A tiny trapped bubble rings for a few milliseconds in a puddle.
    if (random() < .45 * surface * (1 - metallic)) {
      this.strike(1.8 + random() * 4, pan, amp * .61, (1900 + random() * 3500) * (1.15 - size * .55),
        130 + random() * 110, .24, 2.9, room);
    }
    // Adjacent strikes excite the same sheet. Its modes vary much less
    // than the sound of the water, even across very different drop sizes.
    if (metallic > 0 && random() < metallic * metallic) {
      const mode = random() < .61 ? 810 : 1570;
      this.strike(.5, pan, amp * metallic * .36, mode * (.93 + random() * .14),
        60 + random() * 100, .8, 12 + metallic * 8, room);
    }
    // Harder surfaces also carry a lower thump.
    if (random() < .35 + hard * .46) {
      this.strike(1.2, pan, amp * (.38 + drops * .55) * (1 - metallic * .28), pitch * (.42 + .35 * random()),
        135 + random() * 298, 1.25, depth * 1.35, room);
    }
  }

  render(left: Float32Array, right: Float32Array, p: Record<string, number>) {
    const { rate, random, mask } = this;
    const { intensity, heaviness, bed, movement, metallic, drops, space } = p;
    // Independent, aperiodic changes to the distant rain and local impacts.
    const dt = left.length / rate;
    this.changeIn -= dt;
    if (this.changeIn <= 0) {
      this.changeIn += .14 + random() * .53;
      this.patchTarget = 2 * random() - 1;
      if (random() < .18) this.target = 2 * random() - 1;
    }
    this.front += (this.target - this.front) * Math.min(1, dt / 1.65);
    this.patch += (this.patchTarget - this.patch) * Math.min(1, dt / .09);
    const rain = intensity * (1 + movement * this.front * .34);
    const scatter = 1 + movement * this.patch * .58;
    const fineRate = (78 + 710 * rain) * scatter;
    const nearRate = (7 + 51 * rain + drops * 18) * scatter;
    const width = .46 + .46 * space;
    const level = .54 + .77 * intensity;
    const fine = .0185 * level * (.62 + .60 * bed);
    // Let larger drops linger as the taps come forward, compensating
    // for the extra energy of the longer, ringing tails.
    const presence = .61 + .44 * (1 - Math.exp(-36 * drops)) + .27 * drops;
    const near = .043 * level * presence / (1 + .19 * intensity + .57 * drops + .16 * metallic);
    const body = .39 + heaviness * .70 + .26 * drops * (1 - metallic);
    const air = .48 + .48 * metallic - .38 * drops;
    const target = .0228 * bed * (.38 + rain * 1.35) * (1 + this.patch * movement * .14);
    const slew = 1 - Math.exp(-1 / (.025 * rate));
    const spread = .55 + space * .38;

    // Count down in expected arrivals. A change of intensity affects
    // the next impact immediately without restarting either clock.
    for (let i = 0; i < left.length; i++) {
      if ((this.fineGap -= fineRate / rate) <= 0) {
        this.drop(p, fine, width, false);
        this.fineGap += -Math.log(1 - random());
      }
      if ((this.nearGap -= nearRate / rate) <= 0) {
        this.drop(p, near, width, true);
        this.nearGap += -Math.log(1 - random());
      }
      this.wash += (target - this.wash) * slew;
      const mid = this.wash * this.mid.tick(random() * 2 - 1, body, air);
      const side = this.wash * this.side.tick(random() * 2 - 1, body, air) * spread;
      const pos = this.cursor;
      left[i] = mid + side + this.left[pos];
      right[i] = mid - side + this.right[pos];
      this.left[pos] = this.right[pos] = 0;
      this.cursor = (pos + 1) & mask;
    }
  }
}
