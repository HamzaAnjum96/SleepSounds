// Thunder takes its shape from the lightning. The channel is kilometres long
// and crooked, and every stretch of it sounds at the same instant, so what we
// hear is the channel laid out by distance. Stretches that run across our line
// of sight arrive together as a surge. Stretches that run away from us arrive
// one after another as a roll. We walk a new channel for each strike and let
// that geometry do the rest.
const METRES_PER_SECOND = 343;
const SEGMENTS = 900;
const EVENTS = SEGMENTS * 2;
const STEP = 128;

/** One strike: a queue of pressure changes, played back in order of arrival. */
class Strike {
  private readonly order = new Float64Array(EVENTS);
  private readonly left = new Float32Array(EVENTS);
  private readonly right = new Float32Array(EVENTS);
  private next = EVENTS;
  private clock = 0;
  // Two poles turn each pressure change into a short, rounded pulse.
  private pulse = 0;
  private riseL = 0;
  private riseR = 0;
  private bodyL = 0;
  private bodyR = 0;
  // Air takes the top off as the sound travels, so later arrivals are darker.
  private air = 0;
  private range = 0;
  private hz = 0;
  private drawing: Iterator<void> | null = null;
  outL = 0;
  outR = 0;

  constructor(private readonly rate: number) {}

  get active() {
    return !!this.drawing || this.next < EVENTS || Math.abs(this.outL) + Math.abs(this.outR) > 1e-7;
  }

  begin(random: () => number, distance: number, rumble: number, strength: number) {
    this.next = EVENTS;
    this.drawing = this.draw(random, distance, rumble, strength);
  }

  // Draw the channel a little at a time over the 40 ms before it is heard.
  // All at once, it could overrun the audio deadline on a slow phone.
  private *draw(random: () => number, distance: number, rumble: number, strength: number) {
    const { rate, order, left, right } = this;
    const samples = rate / METRES_PER_SECOND;
    this.range = 1300 + 5200 * distance * (.85 + .3 * random());
    this.hz = 400 + 2200 * (1 - distance);
    this.pulse = 1 - Math.exp(-2 * Math.PI * (284 - 124 * rumble - 74 * distance) / rate);

    // Begin where the channel comes closest and wander away through the cloud.
    const length = METRES_PER_SECOND * (3.7 + 3.5 * random()) * (1 + 1.5 * distance) * (.85 + .3 * rumble);
    const size = 1.9 * length / SEGMENTS;
    let x = this.range * (random() - .5), y = Math.sqrt(this.range ** 2 - x * x), z = 1500 + 1500 * random();
    let course = Math.atan2(y, x) + 1.5 * (random() - .5), climb = .5 * (random() - .5);
    let bend = 0, vigour = 0;
    const nearest = Math.sqrt(x * x + y * y + z * z);
    let from = 0;
    // The first stretch fades in. A sleeping listener should never be startled.
    const rise = METRES_PER_SECOND * (.72 + 1.12 * distance);
    // Turbulence and echoes spread every stretch over tens of milliseconds.
    // Without that, a straight run across our view would land as a crack.
    const shortest = Math.ceil(.0005 * rate);
    const smear = (.068 + .075 * distance) * rate;
    // Keep the same loudness at any sample rate.
    const scale = strength * (rate / 1000) ** 2;
    for (let i = 0; i < EVENTS; i += 2) {
      // Long bends with sharp kinks along them, as in a photograph of lightning.
      // Some stretches carry far more current than others.
      const step = size * (.25 + 1.5 * random());
      bend = .93 * bend + .32 * (random() - .5);
      vigour = .97 * vigour + .46 * (random() - .5);
      const heading = course + bend + 1.9 * (random() - .5);
      const pitch = climb + .9 * (random() - .5);
      if (random() < .012) {
        course = Math.atan2(y, x) + 2.3 * (random() - .5);
        climb = .8 * (random() - .5);
      }
      x += step * Math.cos(pitch) * Math.cos(heading);
      y += step * Math.cos(pitch) * Math.sin(heading);
      z = Math.max(700, z + step * Math.sin(pitch));
      const range = Math.sqrt(x * x + y * y + z * z);
      const to = Math.max(0, range - nearest);
      const nudge = smear * (random() + random());
      const start = Math.round(nudge + Math.min(from, to) * samples);
      const end = Math.max(start + shortest, Math.round(nudge + Math.max(from, to) * samples));
      const ease = Math.min(1, to / rise);
      const force = scale * step / (end - start) * Math.exp(1.5 * vigour)
        * (.12 + .88 * ease * ease * (3 - 2 * ease)) * (nearest / range) ** 1.5 * (1 - .75 * i / EVENTS);
      const pan = .5 * x / range;
      // Pack the position into the sort key so one native sort orders everything.
      order[i] = start * EVENTS + i;
      order[i + 1] = end * EVENTS + i + 1;
      left[i] = force * (1 - pan);
      right[i] = force * (1 + pan);
      left[i + 1] = -left[i];
      right[i + 1] = -right[i];
      from = to;
      if (i % 120 === 0) yield;
    }
    order.sort();
    this.next = this.clock = 0;
  }

  /** Follow the arrival further out, where the air has absorbed more. */
  advance() {
    if (this.drawing?.next().done) this.drawing = null;
    const travelled = 1 + this.clock / this.rate * METRES_PER_SECOND / this.range;
    this.air = 1 - Math.exp(-2 * Math.PI * this.hz * travelled ** -.8 / this.rate);
  }

  sample() {
    const { order, pulse, air } = this;
    const now = (++this.clock) * EVENTS;
    let l = 0, r = 0;
    while (this.next < EVENTS && order[this.next] < now) {
      const i = order[this.next++] % EVENTS;
      l += this.left[i];
      r += this.right[i];
    }
    this.riseL += pulse * (l - this.riseL);
    this.riseR += pulse * (r - this.riseR);
    this.bodyL += pulse * (this.riseL - this.bodyL);
    this.bodyR += pulse * (this.riseR - this.bodyR);
    this.outL += air * (this.bodyL - this.outL);
    this.outR += air * (this.bodyR - this.outR);
  }
}

// Trees, rooftops and broken ground scatter each pressure change into a short
// burst. Every stage passes all frequencies at the same level, so a surge loses
// its edge without losing its colour.
class Scatter {
  private readonly lines: Float32Array[];
  private readonly at: Int32Array;

  constructor(rate: number, delays: readonly number[]) {
    this.lines = delays.map(s => new Float32Array(Math.round(s * rate)));
    this.at = new Int32Array(delays.length);
  }

  sample(x: number) {
    for (let i = 0; i < this.lines.length; i++) {
      const line = this.lines[i], at = this.at[i];
      const held = line[at];
      const y = held - .64 * x;
      line[at] = x + .64 * y + 1e-12;
      this.at[i] = at + 1 === line.length ? 0 : at + 1;
      x = y;
    }
    return x;
  }
}

// Hills and cloud return the sound for several seconds. Eight long delays feed
// each other through a mixing matrix that adds no energy, so the tail thickens
// without settling into a repeat.
const DELAYS = [.0891, .1129, .1373, .1663, .1951, .2293, .2711, .3167];

class Valley {
  private readonly lines: Float32Array[];
  private readonly at = new Int32Array(DELAYS.length);
  private readonly damp = new Float64Array(DELAYS.length);
  private readonly out = new Float64Array(DELAYS.length);
  private readonly keep = new Float64Array(DELAYS.length);
  private cut = 0;
  mid = 0;
  side = 0;

  constructor(private readonly rate: number) {
    this.lines = DELAYS.map(s => new Float32Array(Math.round(s * rate)));
  }

  tune(seconds: number, hz: number) {
    for (let i = 0; i < DELAYS.length; i++) this.keep[i] = 10 ** (-3 * DELAYS[i] / seconds);
    this.cut = 1 - Math.exp(-2 * Math.PI * hz / this.rate);
  }

  sample(input: number) {
    const { lines, at, damp, out, keep } = this;
    let sum = 0, mid = 0, side = 0;
    for (let i = 0; i < lines.length; i++) {
      damp[i] += this.cut * (lines[i][at[i]] - damp[i]);
      const x = out[i] = damp[i] * keep[i];
      sum += x;
      mid += i & 2 ? -x : x;
      side += i & 1 ? -x : x;
    }
    sum *= 2 / lines.length;
    for (let i = 0; i < lines.length; i++) {
      // The tiny offset keeps a fading tail clear of slow denormal arithmetic.
      lines[i][at[i]] = input + out[i] - sum + 1e-12;
      if (++at[i] === lines[i].length) at[i] = 0;
    }
    this.mid = mid;
    this.side = side;
  }
}

// Now and then many stretches land together and a surge towers over the rest.
// Real storms do that, but here it could wake someone. Listen a quarter of a
// second ahead and ease the strongest ones back before they are heard.
class Ease {
  private readonly mids: Float32Array;
  private readonly sides: Float32Array;
  private readonly follow: number;
  private readonly glide: number;
  private readonly release: number;
  private at = 0;
  private power = 0;
  private held = 0;
  private target = 1;
  private gain = 1;
  mid = 0;
  side = 0;

  constructor(rate: number) {
    this.mids = new Float32Array(Math.round(.25 * rate));
    this.sides = new Float32Array(this.mids.length);
    this.follow = 1 - Math.exp(-1 / (.06 * rate));
    this.glide = 1 - Math.exp(-1 / (.05 * rate));
    this.release = Math.exp(-STEP / (1.45 * rate));
  }

  advance() {
    this.held = Math.max(this.power, this.held * this.release);
    // Hold back clustered arrivals above about −28 dB. A slower
    // recovery keeps the following echo from swelling up suddenly.
    this.target = (1 + (this.held / .00165) ** 2) ** (-.19);
  }

  sample(mid: number, side: number) {
    const { mids, sides, at } = this;
    this.power += this.follow * (mid * mid + side * side - this.power);
    this.gain += this.glide * (this.target - this.gain);
    this.mid = this.gain * mids[at];
    this.side = this.gain * sides[at];
    mids[at] = mid;
    sides[at] = side;
    this.at = at + 1 === mids.length ? 0 : at + 1;
  }
}

function limit(x: number) {
  const over = Math.abs(x) - .2;
  return over <= 0 ? x : Math.sign(x) * (.2 + over / (1 + 2.4 * over));
}

export class ThunderVoice {
  private readonly strikes: Strike[];
  private readonly centre: Scatter;
  private readonly edges: Scatter;
  private readonly valley: Valley;
  private readonly ease: Ease;
  private readonly highPass: number;
  private remaining = 0;
  private wait: number;
  private activity = .3;
  private first = true;
  private resting = false;
  private next = 0;
  private bass = 0;
  private wet = 0;
  // Seconds of sound left, so that the gaps between strikes cost nothing.
  private tail = 0;

  constructor(private readonly rate: number, private readonly random: () => number) {
    this.strikes = Array.from({ length: 4 }, () => new Strike(rate));
    this.centre = new Scatter(rate, [.0073, .0127, .0211, .0347]);
    this.edges = new Scatter(rate, [.0089, .0149, .0233, .0379]);
    this.valley = new Valley(rate);
    this.ease = new Ease(rate);
    this.highPass = 1 - Math.exp(-2 * Math.PI * 110 / rate);
    // Never open with a strike.
    this.wait = 5 + 5 * random();
  }

  private advance(storm: number, rumble: number, distance: number) {
    const { random } = this;
    const dt = STEP / this.rate;
    // A long rest runs at the pace of the storm as it stands now, so turning up
    // Activity wakes the sky within seconds.
    this.wait -= this.resting ? dt / (1.2 - .85 * storm) : dt;
    this.tail -= dt;
    if (this.wait <= 0) {
      // The first roll comes from far off, whatever the storm is set to.
      const far = this.first ? Math.max(.8, distance) : distance;
      const strength = (this.first ? .85 : .62 + .6 * random()) * (.8 + .4 * rumble) * (1.5 - .78 * far);
      this.strikes[this.next].begin(random, far, rumble, strength);
      this.next = (this.next + 1) % this.strikes.length;
      this.tail = 60;
      // Storm cells come and go. An active one sends a quick reply, then the
      // sky falls quiet again.
      this.activity = Math.min(1, Math.max(0, this.activity + .56 * (random() - .5)));
      const active = storm * (.35 + .9 * this.activity);
      const reply = random() < .3 + .45 * active;
      this.wait = reply ? 2.5 + 6 * random() : 12 + 46 * random();
      // A nearer roll soon follows the first, so the storm is plainly there.
      if (this.first) this.wait = 6 + 8 * random();
      this.resting = !reply && !this.first;
      this.first = false;
    }
    this.valley.tune(3.8 + 3.7 * distance, 850 - 540 * distance);
    this.wet = .14 + .22 * distance;
    for (const strike of this.strikes) if (strike.active) strike.advance();
    this.ease.advance();
  }

  render(left: Float32Array, right: Float32Array, storm: number, rumble: number, distance: number) {
    const { strikes, valley, ease } = this;
    for (let i = 0; i < left.length; i++) {
      if (!this.remaining) {
        this.advance(storm, rumble, distance);
        this.remaining = STEP;
      }
      this.remaining--;
      if (this.tail <= 0) {
        left[i] = right[i] = 0;
        continue;
      }
      let l = 0, r = 0;
      for (const strike of strikes) {
        if (!strike.active) continue;
        strike.sample();
        l += strike.outL;
        r += strike.outR;
      }
      const middle = this.centre.sample(.5 * (l + r));
      const spread = this.edges.sample(.5 * (l - r) + .16 * (l + r));
      valley.sample(middle);
      // Spread the scattered sound, but keep its lowest notes in the centre.
      const wide = spread + .7 * this.wet * valley.side;
      this.bass += this.highPass * (wide - this.bass);
      ease.sample(.123 * (middle + this.wet * valley.mid), .123 * (wide - this.bass));
      left[i] = limit(ease.mid + ease.side);
      right[i] = limit(ease.mid - ease.side);
    }
  }
}
