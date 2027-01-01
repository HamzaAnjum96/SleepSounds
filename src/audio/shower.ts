// Short, damped reflections from an enclosed tile room. The four delays mix
// with an orthogonal matrix on each pass. Only diffuse energy returns, so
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

  reflect(left: number, right: number, feedback: number) {
    const k = this.damping;
    const a = this.one += k * (this.a[this.ia] - this.one);
    const b = this.two += k * (this.b[this.ib] - this.two);
    const c = this.three += k * (this.c[this.ic] - this.three);
    const d = this.four += k * (this.d[this.id] - this.four);
    this.a[this.ia] = left + feedback * (a + b + c + d);
    this.b[this.ib] = right + feedback * (a - b + c - d);
    this.c[this.ic] = -right + feedback * (a + b - c - d);
    this.d[this.id] = left + feedback * (a - b - c + d);
    this.left = (a + c - d) * .5;
    this.right = (b + d - a) * .5;
    if (++this.ia === this.a.length) this.ia = 0;
    if (++this.ib === this.b.length) this.ib = 0;
    if (++this.ic === this.c.length) this.ic = 0;
    if (++this.id === this.d.length) this.id = 0;
  }
}

export class ShowerVoice {
  private readonly sr: number;
  private readonly random: () => number;
  private readonly room: TileRoom;
  private readonly rateGain: number;
  private readonly low: number;
  private readonly body: number;
  private readonly patterDecay: number;
  private readonly impactDecay: number;
  private pipe = 0; private floor = 0;
  private mist = 0; private veil = 0;
  private spray = 0; private air = 0;
  private airBass = 0;
  private hitsLeft = 0; private hitsRight = 0;
  private nextHit = 0; private nextSplash = 0;
  private y1 = 0; private y2 = 0;
  private ring = 0; private pan = 0;
  private drift = 0; private target = 0; private hold = 0;

  constructor(sr: number, random: () => number) {
    this.sr = sr;
    this.random = random;
    this.room = new TileRoom(sr);
    this.rateGain = Math.sqrt(sr / 44100);
    this.low = 1 - Math.exp(-2 * Math.PI * 190 / sr);
    this.body = 1 - Math.exp(-2 * Math.PI * 1320 / sr);
    this.patterDecay = Math.exp(-1 / (.0022 * sr));
    this.impactDecay = Math.exp(-1 / (.0054 * sr));
  }

  render(left: Float32Array, right: Float32Array, pressure: number, steam: number, room: number) {
    const sr = this.sr, random = this.random;
    const top = 1 - Math.exp(-2 * Math.PI * (3850 + pressure * 2050 - steam * 2450) / sr);
    const driftStep = 1 / (sr * .33);
    const spacing = sr / (82 + pressure * 225);
    const feedback = .5 * (.36 + room * .42);
    const wet = .15 + room * .54;
    const gain = (.335 + pressure * .128) / (1 + .28 * wet);
    for (let i = 0; i < left.length; i++) {
      if (--this.hold <= 0) {
        this.target = random() - .5;
        this.hold = sr * (.32 + random() * 1.35);
      }
      this.drift += driftStep * (this.target - this.drift);
      const flow = 1 + this.drift * .20;
      const center = (random() * 2 - 1) * this.rateGain;
      const side = (random() * 2 - 1) * this.rateGain;
      this.pipe += this.low * (center - this.pipe);
      this.floor += this.body * (center - this.pipe - this.floor);
      this.mist += top * (center - this.pipe - this.mist);
      this.veil += top * (this.mist - this.veil);
      this.airBass += this.body * (side - this.airBass);
      this.spray += top * (side - this.airBass - this.spray);
      this.air += top * (this.spray - this.air);
      // Clusters of jets hitting the tray excite very short patches of
      // broad spray. The two ears share the impact but hear different spray.
      if (--this.nextHit <= 0) {
        const position = random();
        const force = .10 + .34 * random();
        this.hitsLeft += force * (1 - position);
        this.hitsRight += force * position;
        this.nextHit = spacing * (.09 - .91 * Math.log(1 - random())) / flow;
      }
      this.hitsLeft *= this.patterDecay;
      this.hitsRight *= this.patterDecay;

      // A larger drop occasionally excites a muted basin resonance. Use
      // a damped recurrence between events, with a zero first sample.
      if (--this.nextSplash <= 0) {
        const phase = 2 * Math.PI * (310 + random() * 1150) / sr;
        this.ring = 2 * this.impactDecay * Math.cos(phase);
        this.y1 = 0;
        this.y2 = -Math.sin(phase) * (.125 + random() * .27);
        this.pan = random() - .5;
        this.nextSplash = sr * (.031 + random() * .056) / (.75 + pressure);
      }
      const ring = this.ring * this.y1 - this.impactDecay ** 2 * this.y2;
      this.y2 = this.y1;
      this.y1 = ring;
      const hit = ring * Math.min(1, this.nextSplash * (800 / sr));
      const jet = this.veil * (.15 + pressure * .145) + this.floor * .59;
      const detail = this.air * (.14 + .04 * pressure);
      const l = jet + detail + (this.veil + this.air) * this.hitsLeft + hit * (.8 - this.pan);
      const r = jet - detail + (this.veil - this.air) * this.hitsRight + hit * (.8 + this.pan);
      this.room.reflect(l, r, feedback);
      left[i] = Math.tanh(gain * flow * (l + this.room.left * wet));
      right[i] = Math.tanh(gain * flow * (r + this.room.right * wet));
    }
  }
}
