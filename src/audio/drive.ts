import { Filter, NoiseBand } from './voiceFilters';

// Update road position independently of the size of a render call.
const STEP = 128;

// The closed cabin damps the upper frequencies steeply. Passing the
// same noise through a second stage keeps each resonance local.
class Resonance {
  private readonly first: NoiseBand;
  private readonly second: NoiseBand;

  constructor(rate: number, hz: number, q: number) {
    this.first = new NoiseBand(rate, hz, q);
    this.second = new NoiseBand(rate, hz, q, 'band');
  }

  sample(x: number) {
    return this.second.sample(this.first.sample(x));
  }
}

class WindowWind {
  private readonly glass: Resonance;
  private readonly air: Resonance;

  constructor(rate: number) {
    this.glass = new Resonance(rate, 450, 1.32);
    this.air = new Resonance(rate, 842, 1.38);
  }

  sample(random: () => number) {
    return .063 * this.glass.sample(2 * random() - 1) + .057 * this.air.sample(2 * random() - 1);
  }
}

// A seam jolts the suspension. The panel flexes for a moment after
// the much shorter contact at the window trim.
class Trim {
  private readonly panel: NoiseBand;
  private readonly edge: NoiseBand;
  private readonly attack: number;
  private readonly release: number;
  private readonly decay: number;
  private fast = 0;
  private slow = 0;
  private body = 0;

  constructor(rate: number) {
    this.panel = new NoiseBand(rate, 396, 2.4);
    this.edge = new NoiseBand(rate, 2380, 3);
    // Padded trim spreads each jolt over several milliseconds without a sharp click.
    this.attack = Math.exp(-1 / (.002 * rate));
    this.release = Math.exp(-1 / (.008 * rate));
    this.decay = Math.exp(-1 / (.03 * rate));
  }

  strike(force: number) {
    this.fast += force;
    this.slow += force;
    this.body += force;
  }

  sample(noise: number) {
    if (this.body < 1e-9) return 0;
    this.fast *= this.attack;
    this.slow *= this.release;
    this.body *= this.decay;
    return .22 * (this.body - this.slow) * this.panel.sample(noise)
      + .041 * (this.slow - this.fast) * this.edge.sample(noise);
  }
}

export class DriveVoice {
  private readonly trim: Trim;
  private readonly floor: Resonance;
  private readonly wheels: Resonance;
  private readonly cabin: Resonance;
  private readonly roof: Resonance;
  private readonly tread: Resonance;
  private readonly lining: Filter;
  private readonly doors: Resonance;
  private readonly centre: WindowWind;
  private readonly side: WindowWind;
  private readonly ease: number;
  private remaining = 0;
  private speed = 0;
  private grade = 0;
  private breeze = 0;
  private surface = 0;
  private elapsed = 0;
  private gap = 0;
  private weight = 0;
  private rearDelay = 0;
  private x = 1;
  private y = 0;
  private cos = 1;
  private sin = 0;
  private hum = 0;
  private roll = 0;
  private wind = 0;
  private humTarget = 0;
  private rollTarget = 0;
  private windTarget = 0;

  constructor(private readonly rate: number, private readonly random: () => number) {
    this.trim = new Trim(rate);
    this.floor = new Resonance(rate, 48, 2.05);
    this.wheels = new Resonance(rate, 84, 3.35);
    this.cabin = new Resonance(rate, 115, 2.55);
    this.roof = new Resonance(rate, 132, 3.2);
    this.tread = new Resonance(rate, 310, 1.42);
    this.lining = new Filter(rate, 'low', 350, .72);
    this.doors = new Resonance(rate, 146, 1.95);
    this.centre = new WindowWind(rate);
    this.side = new WindowWind(rate);
    this.ease = 1 - Math.exp(-1 / (.072 * rate));
  }

  private advance(engine: number, road: number, wind: number) {
    const { rate, random } = this;
    const dt = STEP / rate;
    const first = !this.gap;
    const noise = Math.sqrt(dt);
    this.grade += noise * (2 * random() - 1) - .46 * dt * this.grade;
    this.breeze += noise * (2 * random() - 1) - .82 * dt * this.breeze;
    this.surface += noise * (2 * random() - 1) - 3.4 * dt * this.surface;

    // The engine follows gentle changes in load. Keep the oscillator
    // phase through edits and derive all the partials from one rotation.
    const load = Math.tanh(this.grade);
    const hz = 46 + 14 * engine + 2.25 * load;
    this.speed += (first ? 1 : 2.7 * dt) * (hz - this.speed);
    const angle = 2 * Math.PI * this.speed / rate;
    this.cos = Math.cos(angle);
    this.sin = Math.sin(angle);
    const scale = 1 / Math.sqrt(this.x * this.x + this.y * this.y);
    this.x *= scale;
    this.y *= scale;

    // Irregular patches of rougher tarmac reach the front wheels and
    // then the rear pair. Each patch changes the rumble without a click.
    this.elapsed += dt;
    if (this.elapsed >= this.gap) {
      this.elapsed -= this.gap;
      this.gap = 1.1 + 4.7 * random();
      this.weight = .18 + .48 * random();
      this.rearDelay = 7 / this.speed;
    }
    // Let the road settle before the next seam, even on first play.
    const age = this.elapsed - .38 * this.gap;
    const front = age / .108;
    // About 135 ms between axles at the default cruising speed.
    const rear = (age - this.rearDelay) / .12;
    const force = (.2 + 1.4 * road) * this.weight;
    if (age >= 0 && age < dt) this.trim.strike(force);
    if (age >= this.rearDelay && age < this.rearDelay + dt) this.trim.strike((.18 + .11 * this.gap) * force);
    const patch = this.weight * (Math.exp(-front * front) + .84 * Math.exp(-rear * rear));
    this.humTarget = (.05 + .57 * engine) * (1 + .36 * load);
    const grain = Math.tanh(this.surface);
    this.rollTarget = (.4 + 1.06 * road) * (1 + (.12 + .7 * road) * grain + 1.06 * road * patch);
    this.windTarget = (.21 + 1.34 * wind) * (1 + .32 * Math.tanh(this.breeze) + .24 * grain + .24 * patch);
    if (first) {
      this.hum = this.humTarget;
      this.roll = this.rollTarget;
      this.wind = this.windTarget;
    }
  }

  render(left: Float32Array, right: Float32Array, engine: number, road: number, wind: number) {
    const random = this.random;
    for (let i = 0; i < left.length; i++) {
      if (!this.remaining) {
        this.advance(engine, road, wind);
        this.remaining = STEP;
      }
      this.remaining--;
      this.hum += this.ease * (this.humTarget - this.hum);
      this.roll += this.ease * (this.rollTarget - this.roll);
      this.wind += this.ease * (this.windTarget - this.wind);
      const { x, y } = this;
      this.x = this.cos * x - this.sin * y;
      this.y = this.sin * x + this.cos * y;
      const second = 2 * x * y;
      const third = y * (3 - 4 * y * y);
      const fourth = 1 - 2 * second * second;
      const motor = this.hum * (y + .39 * second + .12 * third + .09 * fourth);
      const rumble = .5 * this.floor.sample(2 * random() - 1)
        + .285 * this.wheels.sample(2 * random() - 1);
      // The floor takes most of the movement. The cabin resonates
      // more steadily, even over the smoothest stretches of road.
      const body = .515 * this.cabin.sample(2 * random() - 1) + .34 * this.roof.sample(2 * random() - 1);
      const tyre = 2 * random() - 1;
      // Let the tread carry through the cabin as the floor rumble subsides.
      // The lining damps the upper edge of the road noise.
      const tread = (.132 + .143 * this.roll) * this.lining.sample(this.tread.sample(tyre));
      const trim = this.trim.sample(tyre);
      // Keep the engine and the lowest floor vibrations in the centre.
      const mid = motor + trim + this.roll * rumble + tread + (.65 + .32 * this.roll) * body
        + this.wind * this.centre.sample(random);
      const side = .26 * (.42 + .58 * this.roll) * this.doors.sample(2 * random() - 1)
        + .7 * this.wind * this.side.sample(random);
      left[i] = .06 * (mid + side);
      right[i] = .06 * (mid - side);
    }
  }
}
