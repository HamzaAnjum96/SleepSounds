import { RainLayer, rainLayerDefaults } from './rainLayer';

declare const sampleRate: number;
declare class AudioWorkletProcessor {}
declare function registerProcessor(name: string, processor: typeof AudioWorkletProcessor): void;

const keys = Object.keys(rainLayerDefaults);
class RainProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return Object.entries({ ...rainLayerDefaults, running: 0 }).map(([name, defaultValue]) =>
      ({ name, defaultValue, minValue: 0, maxValue: 1, automationRate: 'k-rate' }));
  }

  private readonly voice = new RainLayer(sampleRate, Math.random);
  private readonly settings: Record<string, number> = {};
  private readonly fade = 1 / (.025 * sampleRate);
  private level = 0;

  process(_: Float32Array[][], outputs: Float32Array[][], params: Record<string, Float32Array>) {
    const running = params.running[0] > .5;
    if (!running && this.level === 0) return true;
    for (const key of keys) this.settings[key] = params[key][0];
    const [left, right] = outputs[0];
    this.voice.render(left, right, this.settings);
    if (!running || this.level < 1) {
      for (let i = 0; i < left.length; i++) {
        this.level = Math.max(0, Math.min(1, this.level + (running ? this.fade : -this.fade)));
        left[i] *= this.level;
        right[i] *= this.level;
      }
    }
    return true;
  }
}

registerProcessor('rain-gen', RainProcessor);
