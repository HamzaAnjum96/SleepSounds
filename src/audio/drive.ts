import { NoiseBand } from './voiceFilters';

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
    return .057 * this.glass.sample(2 * random() - 1) + .051 * this.air.sample(2 * random() - 1);
  }
}

export class DriveVoice {
  private readonly floor: Resonance;
  private readonly wheels: Resonance;
  private readonly cabin: Resonance;
  private readonly roof: Resonance;
  private readonly tread: Resonance;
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
    this.floor = new Resonance(rate, 48, 2.45);
    this.wheels = new Resonance(rate, 84, 3.8);
    this.cabin = new Resonance(rate, 115, 2.7);
    this.roof = new Resonance(rate, 132, 3.4);
    this.tread = new Resonance(rate, 246, 1.84);
    this.doors = new Resonance(rate, 146, 1.95);
    this.centre = new WindowWind(rate);
    this.side = new WindowWind(rate);
    this.ease = 1 - Math.exp(-1 / (.047 * rate));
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
    const hz = 46 + 14 * engine + 3 * load;
    this.speed += (first ? 1 : 4 * dt) * (hz - this.speed);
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
    }
    const front = (this.elapsed - .25) / .088;
    // About 135 ms between axles at the default cruising speed.
    const rear = (this.elapsed - .25 - 7 / this.speed) / .095;
    const patch = this.weight * (Math.exp(-front * front) + .84 * Math.exp(-rear * rear));
    this.humTarget = (.05 + .57 * engine) * (1 + .49 * load);
    this.rollTarget = (.4 + 1.06 * road) * (1 + .47 * Math.tanh(this.surface) + 1.45 * road * patch);
    this.windTarget = (.23 + 1.52 * wind) * (1 + .32 * Math.tanh(this.breeze) + .18 * patch);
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
      const tread = .165 * this.tread.sample(2 * random() - 1);
      // Keep the engine and the lowest floor vibrations in the centre.
      const mid = motor + this.roll * (rumble + tread) + (.65 + .32 * this.roll) * body
        + this.wind * this.centre.sample(random);
      const side = .26 * (.42 + .58 * this.roll) * this.doors.sample(2 * random() - 1)
        + .7 * this.wind * this.side.sample(random);
      left[i] = .06 * (mid + side);
      right[i] = .06 * (mid - side);
    }
  }
}
