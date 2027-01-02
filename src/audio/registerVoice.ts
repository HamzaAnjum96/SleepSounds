// AudioWorkletGlobalScope is separate from the DOM Window type.
declare const sampleRate: number;
declare class AudioWorkletProcessor {}
declare function registerProcessor(name: string, processor: typeof AudioWorkletProcessor): void;

interface Voice {
  render(left: Float32Array, right: Float32Array, a: number, b: number, c: number, d: number): void;
}

/** Retain a voice across quanta and pauses. When a layer is silent the
 * browser supplies zeroed buffers and we skip all synthesis. */
export function registerVoice(
  id: string,
  keys: readonly [string, string, string, string?],
  defaults: readonly [number, number, number, number?],
  create: (sampleRate: number, random: () => number) => Voice,
) {
  const [a, b, c, d] = keys;
  class VoiceProcessor extends AudioWorkletProcessor {
    static get parameterDescriptors() {
      return [...keys, 'running'].map((name, i) => ({
        name, minValue: 0, maxValue: 1, defaultValue: defaults[i] ?? 0, automationRate: 'k-rate',
      }));
    }

    private readonly voice = create(sampleRate, Math.random);
    private readonly fade = 1 / (.025 * sampleRate);
    private level = 0;

    process(_: Float32Array[][], outputs: Float32Array[][], params: Record<string, Float32Array>) {
      const running = params.running[0] > .5;
      if (!running && this.level === 0) return true; // outputs arrive zeroed
      const [left, right] = outputs[0];
      this.voice.render(left, right, params[a][0], params[b][0], params[c][0], d ? params[d][0] : 0);
      if (!running || this.level < 1) {
        for (let i = 0; i < left.length; i++) {
          this.level = running ? Math.min(1, this.level + this.fade) : Math.max(0, this.level - this.fade);
          left[i] *= this.level;
          right[i] *= this.level;
        }
      }
      return true;
    }
  }
  registerProcessor(id, VoiceProcessor);
}
