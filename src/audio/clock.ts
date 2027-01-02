// The plates, wheels and rod of a longcase movement: frequency in Hz, ring
// time in seconds, then the height in dB of its spectral peak from each of the
// two pallets. A tick and a tock ring the same metal from different places,
// so they share every frequency and differ only in balance.
const MODES: readonly (readonly [number, number, number, number])[] = [
  [355, .026, -20, -8], [425, .026, -24, -7], [630, .023, -21, -9], [802, .019, -4, -11],
  [894, .016, -11, -16], [1007, .016, -14, -12], [1050, .02, -14, -11], [1330, .017, -7, -3],
  [1448, .017, -11, -3], [1567, .016, -12, -6], [1739, .02, -7, -8], [1890, .015, -10, -12],
  [2272, .013, -15, -7], [2498, .015, 0, 0], [2686, .012, -11, -13], [3042, .012, -20, -18],
  [3526, .011, -19, -12], [3758, .011, -20, -13], [4237, .012, -15, -13], [4760, .01, -21, -20],
  [5240, .009, -22, -21], [5873, .01, -20, -21], [6640, .009, -22, -23], [8210, .018, -19, -12],
];

// One beat in milliseconds: the tooth unlocks, drops onto the pallet and
// bounces, then the crutch taps the rod.
const PALLET = [
  [[0, .5], [2.2, .78], [5.1, 1], [8, .62], [11.6, .48], [15.4, .3]],
  [[0, .86], [1.9, .7], [4.6, 1], [8.9, .55], [12.5, .32]],
];
const CRUTCH = [[[25.2, .3], [28.6, .18]], [[30.8, .32], [34.7, .17]]];
const SLIDES = 7;
// Time constant of a contact at middle brightness.
const SOFT = .00005;

interface Contact { at: number; force: number; crutch: boolean }

// Leave ordinary beats alone and round off the rare tall ones.
function limit(x: number) {
  const over = Math.abs(x) - .45;
  return over <= 0 ? x : Math.sign(x) * (.45 + over / (1 + 2 * over));
}

export class ClockVoice {
  private readonly x = new Float64Array(MODES.length);
  private readonly y = new Float64Array(MODES.length);
  private readonly cos = new Float64Array(MODES.length);
  private readonly sin = new Float64Array(MODES.length);
  private readonly pallet = new Float64Array(MODES.length);
  private readonly crutch = new Float64Array(MODES.length);
  private contacts: Contact[] = [];
  private elapsed = 0;
  private ringing = 0;
  // Leave a short pause before the first beat.
  private phase = .72;
  private span = 1;
  private side = 1;
  private soften = 1;
  private a = 0;
  private b = 0;
  private c = 0;
  private d = 0;

  constructor(private readonly rate: number, private readonly random: () => number) {}

  private beat(pace: number, contrast: number, brightness: number) {
    const { rate, random } = this;
    const side = this.side = 1 - this.side;
    // A clock is never perfectly in beat. Lean a little towards one side.
    this.span = 1 + (side ? -.022 : .022) * contrast + .003 * (random() - .5);

    // Larger movements have more play between the parts. Between the main
    // contacts, the tooth slides along the pallet in tiny catches. The main
    // ones barely vary: a clock repeats itself far more exactly than a hand.
    const play = 2 ** (.7 * (.5 - pace));
    const swing = .97 + .06 * random();
    const contacts: Contact[] = [];
    const add = (ms: number, force: number, crutch: boolean) =>
      contacts.push({ at: Math.round(ms * play * .001 * rate), force: force * swing, crutch });
    for (const [ms, force] of PALLET[side]) add(ms + .05 * random(), force * (.96 + .08 * random()), false);
    for (const [ms, force] of CRUTCH[side]) add(ms + .2 * random(), force * (.9 + .2 * random()), true);
    for (let i = 0; i < SLIDES; i++) add(.8 + 17 * random(), .05 + .13 * random(), false);
    contacts.sort((p, q) => p.at - q.at);
    const drop = contacts.filter(contact => !contact.crutch);

    // A slow tick arrives out of silence, so its pallets are felted. A quick one
    // lands a little lighter, because there are so many more of them.
    const felt = Math.max(0, 1 - 2 * pace), quick = Math.max(0, 2 * pace - 1);
    // A harder contact is shorter, so it reaches further up the range.
    const soft = SOFT * 2 ** (1.5 - 3 * brightness + .32 + .64 * felt);
    this.soften = 1 - Math.exp(-1 / (soft * rate));
    const pitch = 2 ** (.9 * (brightness - .5));
    let power = 0;
    MODES.forEach(([hz, ring, tick, tock], m) => {
      const angle = 2 * Math.PI * hz * pitch / rate;
      const decay = Math.exp(-1 / (ring * rate));
      this.cos[m] = decay * Math.cos(angle);
      this.sin[m] = decay * Math.sin(angle);
      // Contrast moves each pallet away from the average of the two.
      const db = (tick + tock) / 2 + (side ? tock - tick : tick - tock) * contrast;
      // Undo the rolloff of a contact at middle brightness, which the
      // measured peaks already include. Alternate the sign so that the
      // modes don't all leap the same way at once.
      const level = 10 ** (db / 20) / ring * (1 + (2 * Math.PI * hz * SOFT) ** 2) * (m * 5 % 8 < 4 ? 1 : -1);
      const heard = level / (1 + (2 * Math.PI * hz * pitch * soft) ** 2);
      power += heard * heard * ring;
      // Contacts a fraction of a cycle apart reinforce or cancel each other,
      // and the measured peaks already include that. Follow this mode through
      // the beat to find its energy, and undo the difference. No beat then
      // jumps out, whatever its fine grain.
      let re = 0, im = 0, energy = 0, alone = 0;
      for (let i = 0; i < drop.length; i++) {
        re += drop[i].force;
        alone += drop[i].force ** 2;
        const gap = i + 1 < drop.length ? drop[i + 1].at - drop[i].at : Infinity;
        const kept = Math.exp(-gap / (ring * rate));
        energy += (re * re + im * im) * (1 - kept * kept);
        if (!kept) break;
        const cos = kept * Math.cos(angle * gap), sin = kept * Math.sin(angle * gap);
        [re, im] = [re * cos - im * sin, re * sin + im * cos];
      }
      this.pallet[m] = level * (.94 + .12 * random()) * Math.min(2, Math.sqrt(alone / energy));
      this.crutch[m] = level * (.9 + .4 * random()) * (hz < 2000 ? 1.5 : .6);
    });
    // What's left is how hard the clock really beats, which drifts by about a
    // decibel from one swing to the next.
    const weight = 10 ** (.05 * (random() + random() - 1));
    const touch = .74 * (1 - .38 * felt - .17 * quick);
    const gain = touch * weight * (side ? 1 - .4 * contrast : 1) / Math.sqrt(power);
    for (let m = 0; m < MODES.length; m++) {
      this.pallet[m] *= gain;
      this.crutch[m] *= gain;
    }

    this.contacts = contacts;
    this.elapsed = 0;
    this.ringing = .45 * rate;
  }

  render(left: Float32Array, right: Float32Array, pace: number, contrast: number, brightness: number) {
    const { x, y, cos, sin, pallet, crutch } = this;
    // From a two-second pendulum to a quick half-second beat.
    const step = 1 / (2 * 4 ** -pace * this.rate);
    for (let i = 0; i < left.length; i++) {
      this.phase += step;
      if (this.phase >= this.span) {
        this.phase -= this.span;
        this.beat(pace, contrast, brightness);
      }
      // True silence once the metal has stopped ringing.
      if (this.ringing <= 0) {
        left[i] = right[i] = 0;
        continue;
      }
      if (--this.ringing <= 0) {
        x.fill(0);
        y.fill(0);
        this.a = this.b = this.c = this.d = 0;
      }
      let hit = 0, tap = 0;
      while (this.contacts.length && this.contacts[0].at <= this.elapsed) {
        const contact = this.contacts.shift()!;
        if (contact.crutch) tap += contact.force;
        else hit += contact.force;
      }
      this.elapsed++;
      // Two poles round off the start of every contact.
      this.a += this.soften * (hit - this.a) + 1e-18;
      this.b += this.soften * (this.a - this.b);
      this.c += this.soften * (tap - this.c) + 1e-18;
      this.d += this.soften * (this.c - this.d);
      let sum = 0;
      for (let m = 0; m < MODES.length; m++) {
        const u = x[m] + pallet[m] * this.b + crutch[m] * this.d;
        const v = y[m];
        x[m] = cos[m] * u - sin[m] * v;
        y[m] = sin[m] * u + cos[m] * v;
        sum += y[m];
      }
      left[i] = right[i] = limit(.031 * sum);
    }
  }
}
