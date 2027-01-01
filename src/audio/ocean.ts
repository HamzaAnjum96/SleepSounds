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
      this.lag = Math.min(.32 * tail, .2 + .44 * random());
      this.collapse = .15 + .14 * random();
      // On first play, the outer break is already receding.
      if (initial) this.time = this.length * (this.scale === 1 ? .08 : .55);
    }

    const age = this.time - this.peak;
    const tail = this.length - this.peak;
    this.swell = this.height * pulse(age, this.peak, tail * .68);
    this.crest = this.height * this.impact * pulse(age, .11 + this.collapse, .42 + tail * .19);
    this.wash = this.height * pulse(age - tail * .57, tail * .43, tail * .43);
    this.sprayL = this.spray(age + this.offset, tail);
    this.sprayR = this.spray(age - this.offset, tail);
  }

  private spray(age: number, tail: number) {
    // The front breaks in two, then the thin sheet runs up the sand.
    const lip = pulse(age, this.collapse, .33 + tail * .21);
    const run = pulse(age - this.lag, .23, tail * .47);
    return this.height * (lip * this.impact + run * .55);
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
    this.cut = pole(rate, 620);
    this.high = pole(rate, 5500);
    this.random = random;
  }

  advance(seconds: number) {
    this.phase += seconds * this.speed;
    if (this.phase >= 1) {
      this.phase -= 1;
      this.last = this.next;
      this.next = .66 + .70 * this.random();
      this.speed = 1 / (.044 + .21 * this.random());
    }
    // Fine grains of fizz ride on the larger patches. A pair of
    // smoothing stages removes sharp edges from the random changes.
    const k = seconds / (.019 + seconds);
    this.patch += (.46 * Math.sqrt(k)) * (this.random() - .5) - k * this.patch;
    this.fleck += k * (this.patch - this.fleck);
    return (this.last + rise(this.phase) * (this.next - this.last)) *
      (1 + Math.max(-.23, Math.min(.29, this.fleck)));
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
    this.cut = pole(sampleRate, 82);
    this.low = pole(sampleRate, 195);
    this.mid = pole(sampleRate, 730);
    this.high = pole(sampleRate, 1400);
    this.gain = .67 * Math.sqrt(sampleRate / 32000);
  }

  // One render quantum at a time on both the worklet and WAV paths.
  render(left: Float32Array, right: Float32Array, waveSize: number, foam: number, depth: number) {
    const n = left.length;
    if (!n) return;
    const seconds = n / this.rate;
    const a = this.inner, b = this.outer;
    a.advance(seconds, waveSize);
    b.advance(seconds, waveSize);

    const swell = a.swell + .45 * b.swell;
    const crest = a.crest + .44 * b.crest;
    const wash = a.wash + .48 * b.wash;
    const weight = (.15 + 1.30 * depth) * (.4 + .6 * swell + .12 * crest);
    const surf = (1 + .28 * waveSize - .26 * depth) *
      (.3 + .26 * swell + (.16 + .42 * foam) * crest + .21 * wash);
    const bubbles = (.155 + .2 * foam) * (1.15 - .5 * depth + .28 * waveSize);
    const retreat = .27 + .22 * swell + .50 * wash;
    const sprayL = bubbles * (retreat + a.sprayL + .4 * b.sprayL) * this.left.advance(seconds);
    const sprayR = bubbles * (retreat + a.sprayR + .4 * b.sprayR) * this.right.advance(seconds);
    const edge = pole(this.rate, 2130 + 2140 * foam);
    // Interpolate the envelopes within each render quantum. Filter state
    // persists between calls, including when a control changes mid-wave.
    const dw = (weight - this.bassGain) / n;
    const ds = (surf - this.washGain) / n;
    const dl = (sprayL - this.sprayGainL) / n;
    const dr = (sprayR - this.sprayGainR) / n;
    for (let i = 0; i < n; i++) {
      this.bassGain += dw;
      this.washGain += ds;
      this.sprayGainL += dl;
      this.sprayGainR += dr;
      const x = 2 * this.random() - 1;
      this.sub += this.cut * (x - this.sub);
      this.rush += this.high * (x - this.sub - this.rush);
      this.roll += this.mid * (this.rush - this.roll);
      this.undertow += this.low * (this.roll - this.undertow);
      const body = this.undertow * this.bassGain + this.roll * this.washGain;
      left[i] = safe(this.gain * (body + this.left.sample(edge) * this.sprayGainL));
      right[i] = safe(this.gain * (body + this.right.sample(edge) * this.sprayGainR));
    }
  }
}
