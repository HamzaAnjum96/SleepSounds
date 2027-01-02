import { NoiseBand } from './voiceFilters';

const STEP = 128;

function rise(t: number) {
  return t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
}

function pulse(age: number, attack: number, fall: number) {
  return age < 0 ? rise(1 + age / attack) : rise(1 - age / fall);
}

// Follow one stretch of shoreline. The swell arrives first, the wash
// travels up the sand, then a thinner sheet drains back the other way.
// Times are fractions of a wave so edits can change pace mid-swell.
class Wave {
  private phase: number;
  private period = 1;
  private height = 1;
  private crest = 0;
  private lag = 0;
  private slope = 0;
  private spread = 0;
  private readonly random: () => number;
  private readonly offshore: boolean;
  swell = 0;
  rush = 0;
  foamL = 0;
  foamR = 0;
  drainL = 0;
  drainR = 0;

  constructor(random: () => number, offshore: boolean) {
    this.random = random;
    this.offshore = offshore;
    this.phase = offshore ? 1.57 : 1.07;
  }

  advance(seconds: number, size: number) {
    this.phase += seconds / ((6 + 10.5 * size) * this.period);
    if (this.phase >= 1) {
      this.phase -= 1;
      const random = this.random;
      this.period = (.82 + .36 * random()) * (this.offshore ? .74 : 1);
      this.height = .72 + .44 * random();
      this.crest = .23 + .085 * random();
      this.lag = .117 + .064 * random();
      this.slope = .36 + .09 * random();
      this.spread = (random() - .5) * .068;
    }

    const age = this.phase - this.crest;
    this.swell = this.height * pulse(age, this.crest, this.slope);
    this.rush = this.height * pulse(age - .045, this.crest * .8, this.slope + .08);
    if (this.offshore) return;

    // Even on the steepest beach, finish the return before the next
    // wave. Overlap with the quieter offshore swell fills the trough.
    const run = age - this.lag;
    const drain = this.phase - .68;
    this.foamL = this.height * pulse(run + this.spread, .20, this.slope);
    this.foamR = this.height * pulse(run - this.spread, .20, this.slope);
    this.drainL = this.height * pulse(drain - this.spread, .32, .285);
    this.drainR = this.height * pulse(drain + this.spread, .32, .285);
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
  private readonly sand: NoiseBand;
  private readonly high: number;
  private readonly random: () => number;

  constructor(rate: number, random: () => number) {
    this.cut = pole(rate, 810);
    this.sand = new NoiseBand(rate, 790, 1.1);
    this.high = pole(rate, 3150);
    this.random = random;
  }

  advance(seconds: number) {
    this.phase += seconds * this.speed;
    if (this.phase >= 1) {
      this.phase -= 1;
      this.last = this.next;
      this.next = .73 + .54 * this.random();
      this.speed = 1 / (.075 + .26 * this.random());
    }
    // Fine grains of fizz ride on the larger patches. A pair of
    // smoothing stages removes sharp edges from the random changes.
    const k = seconds / (.013 + seconds);
    this.patch += (.62 * Math.sqrt(k)) * (this.random() - .5) - k * this.patch;
    this.fleck += k * (this.patch - this.fleck);
    return (this.last + rise(this.phase) * (this.next - this.last)) *
      (1 + Math.max(-.36, Math.min(.42, this.fleck)));
  }

  sample(edge: number, spray: number, drain: number) {
    const x = 2 * this.random() - 1;
    this.bass += this.cut * (x - this.bass);
    this.mid += edge * (x - this.bass - this.mid);
    this.top += this.high * (this.mid - this.top);
    return spray * this.top + drain * this.sand.sample(x);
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
  private readonly ease: number;
  private size = 0;
  private foam = 0;
  private depth = 0;
  private started = false;
  private remaining = 0;
  private edge = 0;
  private edgeStep = 0;
  private bassStep = 0;
  private washStep = 0;
  private drainStepL = 0;
  private drainStepR = 0;
  private leftStep = 0;
  private rightStep = 0;
  private drainGainL = 0;
  private drainGainR = 0;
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
    this.inner = new Wave(random, false);
    this.outer = new Wave(random, true);
    this.left = new Spray(sampleRate, random);
    this.right = new Spray(sampleRate, random);
    this.cut = pole(sampleRate, 49);
    this.low = pole(sampleRate, 149);
    this.mid = pole(sampleRate, 600);
    this.high = pole(sampleRate, 1400);
    this.gain = .644 * Math.sqrt(sampleRate / 32000);
    this.ease = 1 - Math.exp(-STEP / (.09 * sampleRate));
  }

  // Keep the same motion when a render buffer straddles two updates.
  private advance(sizeTarget: number, foamTarget: number, depthTarget: number) {
    // Start at the requested settings. Ease live edits, especially the
    // change in bass when switching from a small lap to heavy surf.
    const mix = this.started ? this.ease : 1;
    this.started = true;
    this.size += mix * (sizeTarget - this.size);
    this.foam += mix * (foamTarget - this.foam);
    this.depth += mix * (depthTarget - this.depth);
    const { size: waveSize, foam, depth } = this;
    const seconds = STEP / this.rate;
    const a = this.inner, b = this.outer;
    a.advance(seconds, waveSize);
    b.advance(seconds, waveSize);

    const swell = a.swell + .4 * b.swell;
    const wash = a.rush + .36 * b.rush;
    const l = this.left.advance(seconds), r = this.right.advance(seconds);
    const patch = (l + r) * .5;
    // Calm beaches keep more sound between waves. The offshore swell
    // moves independently, even when the near shore is draining away.
    const contrast = .64 + .68 * foam;
    const weight = (.16 + 1.29 * depth) * (.56 + contrast * (.43 + .09 * waveSize) * swell);
    const surf = (1 + .18 * waveSize - .26 * depth) *
      (.39 + contrast * (.35 * wash + .045 * swell));
    // Keep texture in the water, without making the whole ocean pulse
    // with the fine fizz. The softer return has a lower, sandy colour.
    const bubbles = (.148 + .224 * foam) * (1.04 - .26 * depth + .14 * waveSize);
    const distant = .36 + .25 * b.rush;
    const sprayL = bubbles * (distant + a.foamL) * l;
    const sprayR = bubbles * (distant + a.foamR) * r;
    // NoiseBand already compensates for sample rate, unlike the poles.
    const drain = (.0097 + .0026 * foam) * (1.12 - .4 * depth) / this.gain;
    const edge = pole(this.rate, 1390 + 1850 * foam + 780 * (a.foamL + a.foamR));
    this.edgeStep = (edge - this.edge) / STEP;
    this.bassStep = (weight - this.bassGain) / STEP;
    this.washStep = (surf * (1 + .24 * (patch - 1)) - this.washGain) / STEP;
    this.drainStepL = (drain * a.drainL * l - this.drainGainL) / STEP;
    this.drainStepR = (drain * a.drainR * r - this.drainGainR) / STEP;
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
      this.drainGainL += this.drainStepL;
      this.drainGainR += this.drainStepR;
      this.sprayGainL += this.leftStep;
      this.sprayGainR += this.rightStep;
      const x = 2 * this.random() - 1;
      this.sub += this.cut * (x - this.sub);
      this.rush += this.high * (x - this.sub - this.rush);
      this.roll += this.mid * (this.rush - this.roll);
      this.undertow += this.low * (this.roll - this.undertow);
      const body = this.undertow * this.bassGain + this.roll * this.washGain;
      left[i] = safe(this.gain * (body + this.left.sample(this.edge, this.sprayGainL, this.drainGainL)));
      right[i] = safe(this.gain * (body + this.right.sample(this.edge, this.sprayGainR, this.drainGainR)));
    }
  }
}
