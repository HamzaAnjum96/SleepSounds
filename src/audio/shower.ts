import { Filter, NoiseBand } from './voiceFilters';

// Short, damped reflections from an enclosed tile room. The four delays mix
// with an orthogonal matrix on each pass. Most of the return is diffuse, so
// neither channel is a tap of the other and the mono spray stays intact.
class TileRoom {
  private readonly a: Float32Array;
  private readonly b: Float32Array;
  private readonly c: Float32Array;
  private readonly d: Float32Array;
  private ia = 0; private ib = 0; private ic = 0; private id = 0;
  private one = 0; private two = 0; private three = 0; private four = 0;
  private readonly damping: number;
  left = 0; right = 0;

  constructor(sr: number) {
    this.a = new Float32Array(Math.round(sr * .0097));
    this.b = new Float32Array(Math.round(sr * .0133));
    this.c = new Float32Array(Math.round(sr * .0171));
    this.d = new Float32Array(Math.round(sr * .0239));
    this.damping = 1 - Math.exp(-2 * Math.PI * 4400 / sr);
  }

  reflect(left: number, right: number, feedback: number, steam: number) {
    const k = this.damping * (1 - .43 * steam);
    const a = this.one += k * (this.a[this.ia] - this.one);
    const b = this.two += k * (this.b[this.ib] - this.two);
    const c = this.three += k * (this.c[this.ic] - this.three);
    const d = this.four += k * (this.d[this.id] - this.four);
    this.a[this.ia] = left + feedback * (a + b + c + d);
    this.b[this.ib] = right + feedback * (a - b + c - d);
    this.c[this.ic] = left + feedback * (a + b - c - d);
    this.d[this.id] = right + feedback * (a - b - c + d);
    this.left = (a + b - c) * .5;
    this.right = (b + d - a) * .5;
    if (++this.ia === this.a.length) this.ia = 0;
    if (++this.ib === this.b.length) this.ib = 0;
    if (++this.ic === this.c.length) this.ic = 0;
    if (++this.id === this.d.length) this.id = 0;
  }
}

// One half of the spray footprint. Drops excite a little cloud of spray
// and a slower splash where they hit the tray. Many can ring out at once.
class Jets {
  private readonly spray: NoiseBand;
  private readonly edge: Filter;
  private readonly rolloff: Filter;
  private readonly scatterAir: NoiseBand;
  private readonly sprayMotion: number;
  private patch = 0;
  private hold = 0;
  private target = 0;
  private readonly tray: NoiseBand;
  private readonly base: NoiseBand;
  private readonly attack: number;
  private readonly scatter: number;
  private readonly drain: number;
  private next = 0;
  private burst = 0;
  private mist = 0;
  private splash = 0;
  diffuse = 0;
  high = 0;
  low = 0;
  basin = 0;

  constructor(private readonly sr: number) {
    this.spray = new NoiseBand(sr, 4500, .56);
    this.edge = new Filter(sr, 'high', 1850, .73);
    this.rolloff = new Filter(sr, 'low', 11900, .80);
    this.scatterAir = new NoiseBand(sr, 3430, .62);
    this.sprayMotion = 1 - Math.exp(-1 / (.040 * sr));
    this.tray = new NoiseBand(sr, 1740, 1.07);
    this.base = new NoiseBand(sr, 426, 1.55);
    this.attack = 1 - Math.exp(-1 / (.00048 * sr));
    this.scatter = Math.exp(-1 / (.0014 * sr));
    this.drain = 1 - Math.exp(-1 / (.004 * sr));
  }

  sample(random: () => number, rate: number, pressure: number) {
    if ((this.next -= rate) <= 0) {
      this.next += .06 - .94 * Math.log(1 - random());
      this.burst += (.27 + .86 * random() ** 2) / (.77 + .46 * pressure);
    }
    this.burst *= this.scatter;
    this.mist += this.attack * (this.burst - this.mist);
    this.splash += this.drain * (this.mist - this.splash);
    // Different parts of the cone split up into smaller drops. Let
    // only the fine spray follow these patches, keeping the tray steady.
    if (--this.hold <= 0) {
      this.hold = this.sr * (.041 + .13 * random());
      this.target = .16 * (random() - .5);
    }
    this.patch += this.sprayMotion * (this.target - this.patch);
    // Overlapping jets share the same patch of water. A dense burst
    // adds less fresh spray than the first drops on a quiet patch.
    const spray = .8 + .29 * this.mist / (1 + .22 * this.mist) + this.patch;
    const fresh = this.spray.sample(2 * random() - 1);
    this.high = this.rolloff.sample(this.edge.sample(fresh)) * spray;
    this.diffuse = this.scatterAir.sample(2 * random() - 1) * spray;
    this.low = this.tray.sample(2 * random() - 1) * (.67 + .43 * this.splash);
    this.basin = this.base.sample(2 * random() - 1) * (.7 + .39 * this.splash);
  }
}

export class ShowerVoice {
  private readonly room: TileRoom;
  private readonly a: Jets;
  private readonly b: Jets;
  private readonly ease: number;
  private pressure = -1;
  private steam = 0;
  private space = 0;

  constructor(private readonly sr: number, private readonly random: () => number) {
    this.room = new TileRoom(sr);
    this.a = new Jets(sr);
    this.b = new Jets(sr);
    this.ease = 1 - Math.exp(-1 / (.018 * sr));
  }

  render(left: Float32Array, right: Float32Array, pressure: number, steam: number, room: number) {
    const { a, b, random, ease, sr } = this;
    if (this.pressure < 0) {
      this.pressure = pressure;
      this.steam = steam;
      this.space = room;
    }
    for (let i = 0; i < left.length; i++) {
      this.pressure += ease * (pressure - this.pressure);
      this.steam += ease * (steam - this.steam);
      this.space += ease * (room - this.space);
      const p = this.pressure, s = this.steam, size = this.space;
      const rate = (385 + 1020 * p) / sr;
      a.sample(random, rate, p);
      b.sample(random, rate, p);

      // Fine mist spreads around the listener. The tray sounds closer
      // to the middle and the deeper basin is shared by both ears.
      const mist = (1.04 + .51 * p) * (1 - .7 * s);
      const wet = .075 + .79 * size;
      const tray = .335 + .21 * s;
      const low = (.113 + .11 * s) * (a.basin + b.basin);
      const l = low + mist * (.91 * a.high + .44 * b.high) + tray * (.83 * a.low + .56 * b.low);
      const r = low + mist * (.91 * b.high + .44 * a.high) + tray * (.83 * b.low + .56 * a.low);
      // The many reflected jets follow the direct spray’s envelopes
      // with fresh fine detail. Only a faint direct tap reaches the tile
      // network, avoiding strong comb filtering on a single speaker.
      this.room.reflect(.13 * l + a.diffuse * mist, .13 * r + b.diffuse * mist, .16 + .21 * size, s);
      const gain = .0418 * (1 + .23 * p + .36 * s) / (1 + .15 * wet);
      left[i] = gain * (l + this.room.left * wet);
      right[i] = gain * (r + this.room.right * wet);
    }
  }
}
