import { Filter } from './voiceFilters';

// Rain at three distances. The diffuse spray fills the gaps between tiny
// splashes. A nearer drop has a short splash, a damped surface response and
// sometimes a much smaller secondary impact from the same direction.
export const rainDefaults = {
  intensity: .48, heaviness: .42, surface: .55, bed: .62,
  drops: .07, softness: .68, movement: .22, space: .18, glass: 0, metallic: 0,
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

// A few drops can land together on the same part of a surface. Keep
// separate patches for fine and close drops. Movement changes where
// impacts land and how they scatter, never the gain of the whole shower.
class Patch {
  position = 0;
  colour = 0;
  private landed = false;

  land(random: () => number, follow: number) {
    const position = 2 * random() - 1;
    const colour = random();
    if (random() < follow && this.landed) {
      this.position = .96 * this.position + .04 * position;
      this.colour = .92 * this.colour + .08 * colour;
    } else {
      this.position = position;
      this.colour = colour;
      this.landed = true;
    }
  }
}

class Spray {
  private deep: Band;
  private low: Band;
  private mid: Band;
  private high: Band;
  wash = 0;
  spray = 0;
  private readonly drift: number;
  private readonly scatter: number;
  private patch = 0;
  private localMean = 0;
  private cutoff: number;
  private prev = 0;
  private prev2 = 0;
  constructor(rate: number) {
    this.drift = 1 - Math.exp(-1 / (.018 * rate));
    // Keep the patch variation independent of sample rate for uniform noise.
    this.scatter = Math.sqrt(3 * this.drift * (2 - this.drift));
    this.cutoff = 1 - Math.exp(-2 * Math.PI * 3020 / rate);
    this.deep = new Band(rate, 137, 169);
    this.low = new Band(rate, 441, 505);
    this.mid = new Band(rate, 990, 1410);
    this.high = new Band(rate, 2840, 2280);
  }
  tick(x: number, local: number, weight: number, air: number, depth: number) {
    // The many distant splashes gather in small, independently moving
    // patches. Keep the low wash steady as their edges scatter.
    this.patch += this.scatter * local - this.drift * this.patch;
    // Let a cluster pass without pulling the slower level up or down.
    // Average over roughly 180 ms, ten times the patch time constant.
    this.localMean += .1 * this.drift * (this.patch - this.localMean);
    const detail = this.patch - .72 * this.localMean;
    const scatter = detail / (1 + .4 * Math.abs(detail));
    const drive = x - this.prev2;
    this.prev2 = this.prev;
    this.prev = x;
    const wash = depth * this.deep.tick(drive) + weight * this.low.tick(drive);
    const spray = (1 + .335 * scatter) * this.mid.tick(drive)
      + (1 + .41 * scatter) * air * this.high.tick(drive);
    this.wash += this.cutoff * (wash - this.wash);
    this.spray += this.cutoff * (spray - this.spray);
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

// The glass carries a soft lower knock and two short, brighter responses.
// Their frequencies follow the broad peaks of the window recording.
// The frame also picks up the lower wash from outside.
class Pane {
  private readonly frame: Filter;
  private readonly lower: Filter;
  private readonly upper: Filter;

  constructor(rate: number) {
    this.frame = new Filter(rate, 'band', 270, 1.8);
    this.lower = new Filter(rate, 'band', 1180, 14);
    this.upper = new Filter(rate, 'band', 1670, 17);
  }

  sample(hit: number, wash: number) {
    return 1.5 * this.frame.sample(hit + .7 * wash) + 1.5 * this.lower.sample(hit)
      + 1.2 * this.upper.sample(hit);
  }
}

export class RainVoice {
  // 128 concurrent tails plus one spare slot for unusually dense showers.
  private readonly strikes = Array.from({ length: 129 }, () => new Strike());
  private active = 0;
  private quantum = 128;
  private rate: number;
  private random: () => number;
  private readonly a: Spray;
  private readonly b: Spray;
  private readonly paneL: Pane;
  private readonly paneR: Pane;
  private glass = 0;
  private readonly rollL: Filter;
  private readonly rollR: Filter;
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
  private readonly finePatch = new Patch();
  private readonly nearPatch = new Patch();
  private washDirect = 0;
  private washCross = 0;
  private sprayDirect = 0;
  private sprayCross = 0;
  private body = 0;
  private air = 0;
  private depth = 0;
  private noiseState: number;

  constructor(rate: number, random: () => number) {
    this.rate = rate;
    this.random = random;
    this.noiseState = (random() * 4294967296 | 0) || 1;
    this.runoffGap = .4 + random();
    this.a = new Spray(rate);
    this.b = new Spray(rate);
    this.paneL = new Pane(rate);
    this.paneR = new Pane(rate);
    this.rollL = new Filter(rate, 'low', 10300, .70);
    this.rollR = new Filter(rate, 'low', 10300, .70);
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
    const loss = .56 * damp / length;
    const end = Math.min(length, s.index + count);
    let { seed, x1, x2, y1, y2, envelope, filtered } = s;
    for (let i = s.index; i < end; i++) {
      seed ^= seed << 13;
      seed ^= seed >>> 17;
      seed ^= seed << 5;
      const x = (seed / 2147483648) * envelope * Math.min(1, i * rise);
      const response = a * y1 - b * y2 + (x - x2);
      // The bright splash disperses first. Leave a darker tail as
      // the surface absorbs the high frequencies.
      filtered += (damp - loss * i) * (response - filtered);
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

  // Rain collecting at a roof edge or sill releases a short train of
  // drops. Each train falls on the same patch. The next bead takes
  // longer to collect as the flow slows. Count down between impacts so
  // the whole train never has to fit in the delay buffer.
  private runoff(p: Record<string, number>, gain: number, width: number) {
    const { random } = this;
    const { metallic, heaviness, softness } = p;
    if (!this.beads) {
      this.edge = (random() < .5 ? -1 : 1) * (.38 + .58 * random());
      this.contact = (920 + 420 * random()) * (1.46 - .96 * heaviness + 1.32 * metallic);
      this.beads = 2 + Math.floor(3 * random());
    }
    const pan = (this.edge + (random() - .5) * .08) * width;
    const pitch = this.contact * (.92 + .16 * random());
    const amp = gain * (.67 + .11 * this.beads) * (.86 + .28 * random());
    const room = .31;
    this.strike(0, pan, amp, pitch, .47 * pitch, 1 + 1.6 * softness, 6.8, room, pitch * 1.5);
    this.strike(1.6, pan, amp * .55, 2300 + 1500 * random(), 1250, .5 + softness, 2.9, room);
    this.beads--;
    this.runoffGap = this.beads ? (.08 + .29 * random()) / this.beads : .6 - Math.log(1 - random());
  }

  private drop(p: Record<string, number>, gain: number, width: number, near: boolean, follow: number) {
    const { random } = this;
    const { heaviness, metallic, surface, drops, softness } = p;
    const patch = near ? this.nearPatch : this.finePatch;
    patch.land(random, follow);
    const pan = patch.position * width;
    const size = .6 * random() + .4 * heaviness;
    // Soften the strongest impacts at the source, before they overlap.
    const weight = random();
    const contrast = 1.55 - .81 * softness;
    const strength = near ? .6 + .64 * contrast * weight ** 2 : .37 + 1.4 * contrast * weight ** 3;
    const impact = gain * strength * (.74 + size * .49);
    // The listening surface sets early reflections and the spacing of
    // secondary splashes. A narrower image still has the same impacts.
    const cover = drops * (1 - metallic);
    const room = .11 + .17 * drops;
    // Some of the finest spray still reaches the listener past a roof.
    // Let a few bright contacts through the darker, sheltered wash.
    const splash = (near ? 1850 + patch.colour * 3050 : 1620 + patch.colour ** 2 * 6530)
      * (1.25 - .61 * size + .21 * metallic - .17 * cover);
    const hard = 1 - surface;
    const timber = cover * hard * heaviness;
    // Shallow hits scatter into bright spray. Steeper ones transfer more
    // energy to the surface. Sometimes the splash follows the tap.
    const angle = near ? random() : 0;
    const spray = near ? (.12 + 1.09 * angle) * (1 - .56 * timber)
      : .55 + .07 * patch.colour + .1 * metallic - .19 * timber;
    this.strike(near ? random() ** 2 * 4.5 : 0, pan, impact * spray, splash,
      splash * (.33 + .49 * random()), .16 + .22 * surface + .51 * softness ** 3,
      1.08 + size * 1.42 + .62 * softness, room, near ? 9900 - 5100 * softness : 0);
    if (!near) return;

    const amp = impact * (1.26 - .5 * angle);
    const pitch = (1110 + random() * 1650) * (1.19 - size * .75 - cover * .19)
      * (1 + metallic * 1.33 - .63 * timber);
    const depth = 2.35 + 1.85 * size + drops * (2.4 + metallic * 2.1) + 1.2 * softness;
    this.strike(.18 + random() * 1.15, pan, amp * (.96 + size * .21),
      pitch, pitch * (.31 + .18 * surface + random() * .28) * (1 - .38 * metallic),
      .45 + surface * .61 + .89 * softness, depth, room, pitch * (1.3 + .7 * angle - .42 * softness));

    // Secondary beads land in short, irregular groups on the same
    // patch. A heavy hit throws more spray, each following bead is smaller.
    const wet = surface * surface * (1 - metallic);
    if (random() < .13 + .42 * drops + .42 * wet + .19 * size) {
      const count = 1 + Math.floor(random() * (1 + size * 1.5 + wet));
      let delay = 1.5;
      let bead = amp * (.33 + .32 * random());
      for (let i = 0; i < count; i++) {
        delay += 2 + random() ** 2 * (18 + 8 * drops);
        const direction = pan * .93 + (random() - .5) * .12 * width;
        this.strike(delay, direction, bead, pitch * (1.15 + random()),
          760 + random() * 960, .34 + softness, 1.6 + size * 2, room, 2900 + 3300 * metallic);
        bead *= .69;
      }
    }
    // Wet surfaces scatter the splash back in a soft fan of spray.
    if (random() < wet) {
      const centre = (1200 + 1400 * random()) * (1.2 - .61 * size);
      this.strike(2 + random() * 5, pan * .65, amp * (.43 + .65 * wet), centre,
        centre * (.17 + .44 * random()), 1.4 + softness, 4.1 + size, room, 3000);
    }
    // Adjacent strikes excite the same sheet. Its modes vary much less
    // than the sound of the water, even across very different drop sizes.
    if (metallic > 0 && random() < metallic * metallic) {
      const mode = random() < .61 ? 990 : 1810;
      this.strike(.5, pan, amp * metallic * .73, mode * (.93 + random() * .14),
        70 + random() * 85, 1.2 + softness, 9 + metallic * 7, room);
    }
    // Three parts of a wooden roof have distinct damped modes.
    if (random() < timber * (1.62 + size)) {
      const board = patch.position < -.28 ? 476 : patch.position > .30 ? 742 : 587;
      this.strike(.92, pan * .76, amp * (.72 + .32 * timber),
        board * (.9 + .20 * random()), 185 + random() * 190, 1.32 + softness, 5 + 4.6 * size, room, 1300);
    }
    // Harder surfaces also carry a lower thump.
    if (random() < .04 + (size * size + hard * .61) * (.48 + .38 * drops)) {
      this.strike(1.2, pan, amp * (.1 + .19 * size + drops * .42) * (1 - metallic * .35),
        pitch * (.39 + .29 * random()), 205 + random() * 310, 1.13 + softness, depth * (.71 + hard * .73), room, pitch);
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
    const glass = p.glass ?? 0;
    const { intensity, heaviness, bed, movement, metallic, drops, space, surface, softness } = p;
    // The background and both arrival clocks depend only on the
    // controls. Each clock still produces irregular, independent gaps.
    const fineRate = 78 + 710 * intensity;
    const density = 1 + 1.54 * softness ** 3;
    const nearRate = (8 + 56 * intensity + drops * 20) * density;
    const follow = Math.sqrt(movement);
    const shelter = drops * (1 - metallic) * (1 - surface);
    // Between groups, time measures collected rain. Within a group it
    // counts down in seconds, even as the shower changes intensity.
    const runoffRate = 2.9 * shelter * (.18 + intensity);
    if (!runoffRate && this.beads) {
      this.beads = 0;
      this.runoffGap = 1;
    }
    const width = .96 * Math.sqrt(1 - Math.exp(-2.3 * space));
    const sprayWidth = .98 * Math.sqrt(1 - Math.exp(-3.3 * space));
    const level = (.58 + .78 * intensity) * (1 - .25 * drops * metallic);
    const fine = (1 - .19 * glass) * .0295 * level * (.84 + .24 * bed) * (1 - .04 * shelter);
    // Softness increases overlap and lengthens the attack. Compensate
    // for density at the source. The background never follows the peaks.
    const presence = .84 * (1 - Math.exp(-28 * drops)) + .52 * drops;
    const near = .0472 * level * presence * (1 + .22 * drops * heaviness) * (1 + .24 * shelter)
      / (Math.sqrt(density) * (1 + .19 * intensity + .57 * drops + .16 * metallic + .96 * shelter ** 3));
    const body = (.198 + heaviness * .77 + .25 * shelter + .30 * drops * metallic) * (1 - .92 * glass);
    // A roof transmits more of the low wash than the fine hiss outside.
    const depth = heaviness * .29 + shelter * 3.92 + drops * .25;
    const air = 1.135 * (.681 + .18 * metallic - .57 * heaviness) * (1 - .96 * shelter);
    const target = .019 * (1 - .52 * shelter - .28 * drops * metallic ** 2) * bed * (.31 + intensity * 1.47);
    const slew = 1 - Math.exp(-1 / (.025 * rate));
    // Treat the background as two adjacent strips of falling rain. Each
    // channel hears both. Mix at constant power as the image narrows, with
    // more overlap at low frequencies and no inverted copy in either ear.
    const bassAngle = Math.PI / 4 - .54 * Math.sqrt(1 - Math.exp(-4 * space));
    const sprayAngle = Math.PI / 4 * Math.exp(-16 * space);
    const washDirect = 1.11 * target * Math.cos(bassAngle);
    const washCross = 1.11 * target * Math.sin(bassAngle);
    const outdoor = 1.265 * target * (1 - .58 * glass);
    const sprayDirect = outdoor * Math.cos(sprayAngle);
    const sprayCross = outdoor * Math.sin(sprayAngle);

    // Count down in expected arrivals. A change of intensity affects
    // the next impact immediately without restarting either clock.
    for (let i = 0; i < left.length; i++) {
      if ((this.fineGap -= fineRate / rate) <= 0) {
        this.drop(p, fine, sprayWidth, false, .91 * follow);
        this.fineGap += -Math.log(1 - random());
      }
      if (near > 0 && (this.nearGap -= nearRate / rate) <= 0) {
        this.drop(p, near, width, true, .84 * follow);
        this.nearGap += -Math.log(1 - random());
      }
      if ((this.runoffGap -= (this.beads ? 1 : runoffRate) / rate) <= 0) {
        this.runoff(p, near, width);
      }
      // Ease the spectrum and stereo width along with the level. Existing
      // drops keep ringing at their original position through a preset edit.
      this.washDirect += (washDirect - this.washDirect) * slew;
      this.washCross += (washCross - this.washCross) * slew;
      this.sprayDirect += (sprayDirect - this.sprayDirect) * slew;
      this.sprayCross += (sprayCross - this.sprayCross) * slew;
      this.body += (body - this.body) * slew;
      this.air += (air - this.air) * slew;
      this.depth += (depth - this.depth) * slew;
      // A patch of fine spray covers both ears, with some independent
      // variation on each side. The underlying low wash stays steady.
      const shared = .755 * this.noise();
      const { a, b } = this;
      a.tick(this.noise(), shared + .656 * this.noise(), this.body, this.air, this.depth);
      b.tick(this.noise(), shared + .656 * this.noise(), this.body, this.air, this.depth);
      const pos = this.cursor;
      const lowL = this.washDirect * a.wash + this.washCross * b.wash;
      const lowR = this.washDirect * b.wash + this.washCross * a.wash;
      let hitL = this.left[pos], hitR = this.right[pos];
      if (glass || this.glass) {
        this.glass += (glass - this.glass) * slew;
        hitL += this.glass * (this.paneL.sample(hitL, lowL) - .24 * hitL);
        hitR += this.glass * (this.paneR.sample(hitR, lowR) - .24 * hitR);
      }
      left[i] = this.rollL.sample(lowL
        + this.sprayDirect * a.spray + this.sprayCross * b.spray + hitL);
      right[i] = this.rollR.sample(lowR
        + this.sprayDirect * b.spray + this.sprayCross * a.spray + hitR);
      this.left[pos] = this.right[pos] = 0;
      this.cursor = (pos + 1) & mask;
    }
    if (this.glass < 1e-7) this.glass = 0;
  }
}
