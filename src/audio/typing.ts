import { NoiseBand } from './voiceFilters';

// Difference of two decays. A new strike adds equal amounts to both,
// starting at zero and leaving earlier strikes free to ring out.
class Impact {
  private readonly rise: number;
  private readonly fall: number;
  private slow = 0;
  private fast = 0;

  constructor(rate: number, attack: number, decay: number) {
    this.rise = Math.exp(-1 / (rate * attack));
    this.fall = Math.exp(-1 / (rate * decay));
  }

  strike(force: number) {
    this.slow += force;
    this.fast += force;
  }

  sample() {
    this.slow *= this.fall;
    this.fast *= this.rise;
    return this.slow - this.fast;
  }
}

// Round off coincident peaks, keeping the small taps unchanged.
function cushion(x: number) {
  const excess = Math.abs(x) - .122;
  return excess <= 0 ? x : Math.sign(x) * (.122 + excess / (1 + 6 * excess));
}

// A plastic keycap rings at a slightly different pitch on every stroke.
// The damped sine begins at zero. Two slots let the downstroke ring out
// while the key rises back to its stop.
class Keycap {
  private a = 0;
  private b = 0;
  private x = 0;
  private y = 0;
  private remaining = 0;
  pan = 0;

  strike(rate: number, frequency: number, decay: number, gain: number, pan: number) {
    const angle = 2 * Math.PI * frequency / rate;
    const r = Math.exp(-1 / (rate * decay));
    this.a = 2 * r * Math.cos(angle);
    this.b = r * r;
    this.x = 0;
    this.y = r * Math.sin(angle) * gain;
    this.pan = pan;
    this.remaining = Math.ceil(rate * decay * 7);
  }

  sample() {
    if (this.remaining <= 0) return 0;
    this.remaining--;
    const next = this.a * this.y - this.b * this.x;
    this.x = this.y;
    this.y = next;
    return this.x;
  }
}

export class TypingVoice {
  private readonly down = new Keycap();
  private readonly up = new Keycap();
  private readonly desk: Impact;
  private readonly cap: Impact;
  private readonly tip: Impact;
  private readonly edge: Impact;
  private readonly floor: NoiseBand;
  private readonly room: NoiseBand;
  private readonly frame: NoiseBand;
  private readonly shell: NoiseBand;
  private readonly plastic: NoiseBand;
  private readonly stop: NoiseBand;
  private readonly spring: NoiseBand;
  private readonly brush: NoiseBand;
  private readonly reflections: Float32Array;
  private readonly early: number;
  private head = 0;
  private smooth = 0;
  private readonly damp: number;
  private readonly contactGain: number;
  private gap = 0;
  private release = 0;
  private lift = 0;
  private run = 0;
  private stride = 1;
  private pan = 0;
  private pitch = 1;

  constructor(private readonly rate: number, private readonly random: () => number) {
    this.reflections = new Float32Array(Math.ceil(.0179 * rate));
    this.early = Math.ceil(.0083 * rate);
    this.damp = 1 - Math.exp(-2 * Math.PI * 4100 / rate);
    // At 32 kHz the narrower top octave costs about half a decibel.
    // Match the key levels across sample rates without raising the room noise.
    this.contactGain = 1 + .075 * Math.min(1, Math.max(0, (44100 - rate) / 12100));
    this.desk = new Impact(rate, .002, .021);
    // A fingertip settles on a cushioned switch. The bright edge builds
    // over several milliseconds and disperses before the key springs back.
    this.cap = new Impact(rate, .0026, .012);
    this.tip = new Impact(rate, .0037, .0155);
    this.edge = new Impact(rate, .0037, .0155);
    this.floor = new NoiseBand(rate, 138, 1.6);
    this.room = new NoiseBand(rate, 540, .55);
    this.frame = new NoiseBand(rate, 198, 5);
    this.shell = new NoiseBand(rate, 461, 11);
    this.plastic = new NoiseBand(rate, 1040, 1.7);
    this.stop = new NoiseBand(rate, 2590, 3.3);
    this.spring = new NoiseBand(rate, 5230, 1.47);
    this.brush = new NoiseBand(rate, 7980, 1.57);
  }

  private contact(force: number, taps: number, thud: number, up: boolean) {
    const { random, pitch, rate, pan } = this;
    const tap = (.54 + 1.1 * taps) * force;
    // A brighter strike excites less of the hollow cap. The release
    // mostly excites the switch and barely disturbs the desk.
    const edge = random();
    // Let the top end recede first at the quiet end of Key taps.
    const brightness = 1 - .25 * (1 - taps) ** 3;
    const tick = tap * brightness * (up ? .8 + .32 * edge : .54 + .38 * edge);
    this.tip.strike(tick);
    this.edge.strike(tick * pan);
    this.cap.strike(tap * (.73 + .7 * random() - .51 * edge));
    this.desk.strike((.24 + 1.4 * thud) * force * (up ? .08 : .5 + .86 * random()));
    const key = up ? this.up : this.down;
    key.strike(rate, (up ? 1140 : 725) * pitch, .0028 + .0032 * random(), tap * (up ? -.11 : .059), pan);
  }

  private press(speed: number, taps: number, thud: number) {
    const { random, rate } = this;
    // Keep a pace for a short phrase before a more central space bar
    // and a hesitation. Each key gets a pitch and position for both
    // directions of travel.
    if (this.run === 0) {
      this.run = 7 + Math.floor(10 * random());
      this.stride = .75 + .45 * random();
    }
    const space = --this.run === 0;
    const span = (.071 + .109 * random()) * this.stride / (.56 + speed * 1.03);
    const pause = space ? .084 + .37 * random() ** 2 : 0;
    this.gap = rate * (span + pause);
    this.release = rate * Math.min(span * .82, .033 + .047 * random());
    this.pan = (random() - .5) * (space ? .55 : .98);
    this.pitch = (space ? .65 : .73) + .58 * random();
    // Keep the space bar only slightly heavier than neighbouring letters.
    // Narrow the range of forces at the source, leaving the room floor alone.
    const force = this.contactGain * (.49 + .54 * random() ** 1.22) * (space ? 1.05 : 1);
    this.lift = force * (.075 + .117 * random());
    this.contact(force, taps, thud, false);
  }

  render(left: Float32Array, right: Float32Array, speed: number, taps: number, thud: number) {
    const random = this.random;
    for (let i = 0; i < left.length; i++) {
      // Edits affect future contacts. Keys already ringing keep their
      // original levels, positions and pitches.
      if (--this.gap <= 0) this.press(speed, taps, thud);
      if (this.release > 0 && --this.release <= 0) this.contact(this.lift, taps, thud, true);
      const down = this.down.sample(), up = this.up.sample();
      const desk = this.desk.sample();
      const frame = this.frame.sample(2 * random() - 1);
      const shell = this.shell.sample(2 * random() - 1);
      const cap = this.cap.sample() * this.plastic.sample(2 * random() - 1);
      const tip = .07 * this.stop.sample(2 * random() - 1)
        + .089 * this.spring.sample(2 * random() - 1) + .086 * this.brush.sample(2 * random() - 1);
      const mid = .0056 * this.floor.sample(2 * random() - 1) + desk * (.026 * frame + .03 * shell)
        + down + up + .083 * cap + this.tip.sample() * tip;
      const side = .0031 * this.room.sample(2 * random() - 1) + .012 * desk * (.7 * shell - frame)
        + down * this.down.pan + up * this.up.pan + this.edge.sample() * tip;
      // Two soft reflections give the switch a short, diffuse tail.
      const early = this.reflections[(this.head + this.early) % this.reflections.length];
      const late = this.reflections[this.head];
      this.smooth += this.damp * (mid - this.smooth);
      this.reflections[this.head] = this.smooth + .27 * late;
      if (++this.head === this.reflections.length) this.head = 0;
      const centre = mid + .23 * early - .18 * late;
      const spread = side + .17 * late + .12 * early;
      left[i] = cushion(1.53 * (centre + spread));
      right[i] = cushion(1.53 * (centre - spread));
    }
  }
}
