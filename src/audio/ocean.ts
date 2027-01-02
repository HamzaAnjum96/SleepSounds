import { NoiseBand } from './voiceFilters';

const STEP = 128;

// Two trains of breaking waves. Their envelopes travel along the beach at
// different speeds, but no audio is delayed or copied across the stereo pair.
function rise(t: number) {
  return t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
}

function pulse(age: number, attack: number, fall: number) {
  return age < 0 ? rise(1 + age / attack) : rise(1 - age / fall);
}

class Wave {
  private time = 0;
  private length = 0;
  private height = 0;
  private peak = 0;
  private offset = 0;
  private impact = 0;
  private lag = 0;
  private collapse = 0;
  private readonly random: () => number;
  private readonly scale: number;
  swell = 0;
  crest = 0;
  wash = 0;
  lip = 0;
  sprayL = 0;
  sprayR = 0;

  constructor(random: () => number, scale: number) {
    this.random = random;
    this.scale = scale;
  }

  advance(seconds: number, size: number) {
    this.time += seconds;
    if (this.time >= this.length) {
      const initial = this.length === 0;
      this.time -= this.length;
      const random = this.random;
      this.length = (3.25 + 7.7 * size) * this.scale * (.79 + .47 * random());
      this.height = .69 + .42 * random();
      this.peak = this.length * (.24 + .12 * random());
      // Both sides must have finished receding before the next front.
      const tail = this.length - this.peak;
      this.offset = Math.min(.16 * tail, (.08 + .3 * random()) * this.scale) * (random() < .5 ? 1 : -1);
      this.impact = .53 + .55 * random();
      this.lag = Math.min(.37 * tail, .68 + .68 * random());
      this.collapse = .093 + .16 * random();
      // On first play, the outer break is already receding.
      if (initial) this.time = this.length * (this.scale === 1 ? .08 : .55);
    }

    const age = this.time - this.peak;
    const tail = this.length - this.peak;
    this.swell = this.height * pulse(age, this.peak, tail * .68);
    // One section of the lip falls first. The main front follows and
    // sends a shorter surge along the beach before the foam arrives.
    const breakTime = this.collapse;
    const attack = Math.min(breakTime * 1.5, this.peak * .5);
    const drop = pulse(age + this.lag * .42, attack, breakTime * 2);
    const crash = pulse(age, breakTime, breakTime * 2.1);
    const follow = pulse(age - breakTime * 1.9, breakTime * 1.25, breakTime * 2);
    this.lip = this.height * this.impact * (.6 * drop + crash + .46 * follow);
    const build = Math.min(this.peak, .35 + breakTime);
    this.crest = this.height * this.impact * pulse(age, build, .44 + tail * .16);
    this.wash = this.height * pulse(age - tail * .57, tail * .43, tail * .43);
    this.sprayL = this.spray(age + this.offset, tail);
    this.sprayR = this.spray(age - this.offset, tail);
  }

  private spray(age: number, tail: number) {
    // The front breaks in two, then the thin sheet runs up the sand.
    const lip = pulse(age, this.collapse, .31 + tail * .17);
    const run = pulse(age - this.lag, .36, tail * .42);
    return this.height * (lip * this.impact * .69 + run * .88);
  }
}

function pole(rate: number, hz: number) {
  return 1 - Math.exp(-2 * Math.PI * hz / rate);
}

// Separate bursts of spray in each ear. Faster fluctuations ride on
// slower patches of foam, independent of the larger wave periods.
class Spray {
  private phase = 1;
  private speed = 0;
  private last = 0;
  private next = 0;
  private patch = 0;
  private fleck = 0;
  private bass = 0;
  private mid = 0;
  private top = 0;
  private readonly cut: number;
  private readonly high: number;
  private readonly random: () => number;

  constructor(rate: number, random: () => number) {
    this.cut = pole(rate, 810);
    this.high = pole(rate, 3150);
    this.random = random;
  }

  advance(seconds: number) {
    this.phase += seconds * this.speed;
    if (this.phase >= 1) {
      this.phase -= 1;
      this.last = this.next;
      this.next = .58 + .84 * this.random();
      this.speed = 1 / (.03 + .19 * this.random());
    }
    // Fine grains of fizz ride on the larger patches. A pair of
    // smoothing stages removes sharp edges from the random changes.
    const k = seconds / (.013 + seconds);
    this.patch += (.83 * Math.sqrt(k)) * (this.random() - .5) - k * this.patch;
    this.fleck += k * (this.patch - this.fleck);
    return (this.last + rise(this.phase) * (this.next - this.last)) *
      (1 + Math.max(-.36, Math.min(.42, this.fleck)));
  }

  sample(edge: number) {
    const x = 2 * this.random() - 1;
    this.bass += this.cut * (x - this.bass);
    this.mid += edge * (x - this.bass - this.mid);
    this.top += this.high * (this.mid - this.top);
    return this.top;
  }
}

// Leave the quiet bed alone, softening only unusually strong crests.
function safe(x: number) {
  const excess = Math.abs(x) - .56;
  return excess <= 0 ? x : Math.sign(x) * (.56 + excess / (1 + 3 * excess));
}

export class OceanVoice {
  private readonly rate: number;
  private readonly random: () => number;
  private readonly inner: Wave;
  private readonly outer: Wave;
  private readonly left: Spray;
  private readonly right: Spray;
  private readonly cut: number;
  private readonly low: number;
  private readonly mid: number;
  private readonly high: number;
  private readonly gain: number;
  private readonly foamBand: NoiseBand;
  private remaining = 0;
  private edge = 0;
  private edgeStep = 0;
  private bassStep = 0;
  private washStep = 0;
  private foamStep = 0;
  private leftStep = 0;
  private rightStep = 0;
  private foamGain = 0;
  private sub = 0;
  private rush = 0;
  private roll = 0;
  private undertow = 0;
  private bassGain = 0;
  private washGain = 0;
  private sprayGainL = 0;
  private sprayGainR = 0;

  constructor(sampleRate: number, random: () => number) {
    this.rate = sampleRate;
    this.random = random;
    this.inner = new Wave(random, 1);
    this.outer = new Wave(random, .72);
    this.left = new Spray(sampleRate, random);
    this.right = new Spray(sampleRate, random);
    this.cut = pole(sampleRate, 49);
    this.low = pole(sampleRate, 149);
    this.mid = pole(sampleRate, 600);
    this.high = pole(sampleRate, 1400);
    this.foamBand = new NoiseBand(sampleRate, 1550, 2.6);
    this.gain = .644 * Math.sqrt(sampleRate / 32000);
  }

  // Keep the same motion when a render buffer straddles two updates.
  private advance(waveSize: number, foam: number, depth: number) {
    const seconds = STEP / this.rate;
    const a = this.inner, b = this.outer;
    a.advance(seconds, waveSize);
    b.advance(seconds, waveSize);

    const swell = a.swell + .45 * b.swell;
    const crest = a.crest + .44 * b.crest;
    const wash = a.wash + .48 * b.wash;
    const lip = a.lip + .56 * b.lip;
    const l = this.left.advance(seconds), r = this.right.advance(seconds);
    // The larger patches of foam lift the rush underneath them. Keep
    // some of the roughness in the middle when listening in mono.
    const patch = (l + r) * .5;
    const churn = (patch - 1) * (.285 + .33 * lip);
    const weight = (.16 + 1.29 * depth) * (.41 + .37 * swell + .24 * crest + .61 * lip);
    const surf = (1 + .28 * waveSize - .26 * depth) *
      (.3 + .18 * swell + (.14 + .26 * foam) * crest + (.24 + .48 * foam) * lip + .16 * wash);
    const bubbles = (.193 + .134 * foam) * (1.04 - .26 * depth + .16 * waveSize);
    const retreat = .28 + .18 * swell + .32 * wash + .33 * lip;
    const sprayL = bubbles * (retreat + a.sprayL + .4 * b.sprayL) * l;
    const sprayR = bubbles * (retreat + a.sprayR + .4 * b.sprayR) * r;
    // A short, brighter hiss from the collapsing lip stays close to
    // the centre. The wider spray lasts through the run up the sand.
    const froth = (.0094 + .015 * foam) * (retreat + .6 * crest + .45 * lip) * patch;
    const edge = pole(this.rate, 1970 + 1690 * foam + 820 * lip);
    this.edgeStep = (edge - this.edge) / STEP;
    this.bassStep = (weight * (1 + churn) - this.bassGain) / STEP;
    this.washStep = (surf * (1 + churn) - this.washGain) / STEP;
    this.foamStep = (froth - this.foamGain) / STEP;
    this.leftStep = (sprayL - this.sprayGainL) / STEP;
    this.rightStep = (sprayR - this.sprayGainR) / STEP;
  }

  render(left: Float32Array, right: Float32Array, waveSize: number, foam: number, depth: number) {
    for (let i = 0; i < left.length; i++) {
      if (!this.remaining) {
        this.advance(waveSize, foam, depth);
        this.remaining = STEP;
      }
      this.remaining--;
      this.edge += this.edgeStep;
      this.bassGain += this.bassStep;
      this.washGain += this.washStep;
      this.foamGain += this.foamStep;
      this.sprayGainL += this.leftStep;
      this.sprayGainR += this.rightStep;
      const x = 2 * this.random() - 1;
      this.sub += this.cut * (x - this.sub);
      this.rush += this.high * (x - this.sub - this.rush);
      this.roll += this.mid * (this.rush - this.roll);
      this.undertow += this.low * (this.roll - this.undertow);
      const body = this.undertow * this.bassGain + this.roll * this.washGain;
      const foamSound = this.foamGain * this.foamBand.sample(2 * this.random() - 1);
      left[i] = safe(foamSound + this.gain * (body + this.left.sample(this.edge) * this.sprayGainL));
      right[i] = safe(foamSound + this.gain * (body + this.right.sample(this.edge) * this.sprayGainR));
    }
  }
}
