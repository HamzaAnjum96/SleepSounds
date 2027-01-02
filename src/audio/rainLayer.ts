import { RainVoice, rainDefaults } from './rain';
import { TentVoice } from './tent';

export const rainLayerDefaults = {
  ...rainDefaults, canopy: 0, outside: .46, fabric: .48, patter: .38,
};

// The exposed and sheltered sides of Rain share a single worklet, volume
// control and fallback. Both sides run only while blending between surfaces
// or when restoring an old mix that had both sounds.
export class RainLayer {
  private readonly open: RainVoice;
  private readonly tent: TentVoice;
  private left = new Float32Array(128);
  private right = new Float32Array(128);
  private blend = -1;
  private readonly ease: number;

  constructor(rate: number, random: () => number) {
    this.open = new RainVoice(rate, random);
    this.tent = new TentVoice(rate, random);
    this.ease = 1 - Math.exp(-1 / (.014 * rate));
  }

  render(left: Float32Array, right: Float32Array, p: Record<string, number>) {
    const target = Math.max(0, Math.min(1, p.canopy ?? 0));
    if (this.blend < 0) this.blend = target;
    if (target < 1 || this.blend < 1) this.open.render(left, right, p);
    if (this.blend === 0 && target === 0) return;
    if (this.left.length !== left.length) {
      this.left = new Float32Array(left.length);
      this.right = new Float32Array(left.length);
    }
    this.tent.render(this.left, this.right, p.outside, p.fabric, p.patter);
    for (let i = 0; i < left.length; i++) {
      this.blend += this.ease * (target - this.blend);
      // The standalone tent was about 13 dB louder than Steady. Match
      // the two sources before the equal-power crossfade.
      const a = Math.sqrt(1 - this.blend);
      const b = .225 * Math.sqrt(this.blend);
      left[i] = a * left[i] + b * this.left[i];
      right[i] = a * right[i] + b * this.right[i];
    }
    if (Math.abs(this.blend - target) < 1e-7) this.blend = target;
  }
}
