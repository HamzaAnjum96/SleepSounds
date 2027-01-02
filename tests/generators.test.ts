import { describe, it, expect, beforeAll, afterEach } from 'vitest';
import { SOUND_LIBRARY } from '../src/data';
import { regenerateSound } from '../src/audio/generators';
import { SOUND_EDITOR_MODELS } from '../src/components/soundEditorDefs';

// The WAV generators call Blob + URL.createObjectURL; stub them for Node so we
// can read the bytes back and check each sound actually produces valid audio.
const store = new Map<string, Uint8Array>();

beforeAll(() => {
  let n = 0;
  class FakeBlob {
    bytes: Uint8Array;
    constructor(parts: unknown[]) {
      const p = parts[0] as ArrayBuffer | { buffer?: ArrayBuffer };
      const ab = p instanceof ArrayBuffer ? p : (p.buffer as ArrayBuffer);
      this.bytes = new Uint8Array(ab);
    }
  }
  (globalThis as unknown as { Blob: unknown }).Blob = FakeBlob;
  (globalThis as unknown as { URL: unknown }).URL = {
    createObjectURL: (b: FakeBlob) => { const k = `blob:${n++}`; store.set(k, b.bytes); return k; },
    revokeObjectURL: () => {},
  };
});

/** Decode the mono 16-bit PCM samples from a generated WAV blob url. */
function samples(url: string): Float32Array {
  const bytes = store.get(url)!;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const n = (bytes.byteLength - 44) / 2;
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = view.getInt16(44 + i * 2, true) / 32768;
  return out;
}

/** Order-sensitive checksum over the samples, to catch any non-determinism. */
function checksum(url: string): number {
  const s = samples(url);
  let acc = 0;
  for (let i = 0; i < s.length; i++) acc += s[i] * ((i % 101) + 1);
  return acc;
}

/** Decode a WAV blob into separate channels (mono → both channels equal). */
function decodeStereo(url: string): { left: Float32Array; right: Float32Array } {
  const bytes = store.get(url)!;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const channels = view.getUint16(22, true);
  const frames = Math.floor((bytes.byteLength - 44) / 2 / channels);
  const left = new Float32Array(frames);
  const right = new Float32Array(frames);
  for (let i = 0; i < frames; i++) {
    left[i] = view.getInt16(44 + i * channels * 2, true) / 32768;
    right[i] = channels > 1 ? view.getInt16(44 + (i * channels + 1) * 2, true) / 32768 : left[i];
  }
  return { left, right };
}

/** Normalised cross-correlation of two channels (1 = identical/mono). */
function corr(a: Float32Array, b: Float32Array): number {
  let num = 0, aa = 0, bb = 0;
  for (let i = 0; i < a.length; i++) { num += a[i] * b[i]; aa += a[i] * a[i]; bb += b[i] * b[i]; }
  return aa && bb ? num / Math.sqrt(aa * bb) : 1;
}

// Don't render WAVs while discovering tests. Each entry is rendered and
// checked for coverage below, after the Blob mocks are installed.
afterEach(() => store.clear());

describe('WAV generators', () => {
  it('returns null for a missing generator', () => {
    expect(regenerateSound('unknown', {})).toBeNull();
  });

  // Determinism is a property of the seeded PRNG, so a representative sample
  // (event-driven + noise-bed + worklet-fallback sounds) is enough.
  it.each(['rain', 'fire', 'ocean', 'night', 'white-noise', 'dryer', 'vinyl', 'leaves', 'boat', 'pencil', 'drive', 'typing', 'thunder', 'forest', 'clock', 'train', 'fan', 'airplane', 'chimes'])(
    '%s renders identical audio for the same inputs',
    (id) => {
      expect(checksum(regenerateSound(id, {})!)).toBe(checksum(regenerateSound(id, {})!));
    },
  );

  for (const sound of SOUND_LIBRARY) {
    it(`${sound.id} produces valid, audible, non-clipping audio`, () => {
      const url = regenerateSound(sound.id, {});
      expect(url, 'library sound has a WAV generator').not.toBeNull();
      const s = samples(url!);
      expect(s.length, 'has samples').toBeGreaterThan(1000);

      let peak = 0;
      let sumSq = 0;
      let nan = false;
      for (let i = 0; i < s.length; i++) {
        const v = s[i];
        if (Number.isNaN(v)) { nan = true; break; }
        const a = Math.abs(v);
        if (a > peak) peak = a;
        sumSq += v * v;
      }
      const rms = Math.sqrt(sumSq / s.length);

      expect(nan, 'no NaN samples').toBe(false);
      expect(peak, 'not silent').toBeGreaterThan(0.05);
      expect(peak, 'not hard-clipped').toBeLessThanOrEqual(1.0);
      expect(rms, 'has real energy').toBeGreaterThan(0.01);
    });
  }
});

// A sound's WAV fallback must respond to its editor tuning — otherwise the
// variants/sliders do nothing when the live worklet can't load. (genFire and
// genBirdsong previously ignored their params entirely; this guards that.)
describe('fallback honors editor tuning', () => {
  // Resolve a variant to full params the way the editor does: overrides on top
  // of the group defaults.
  const editableWav = SOUND_LIBRARY.filter(s => SOUND_EDITOR_MODELS[s.id]?.variants);

  for (const sound of editableWav) {
    const model = SOUND_EDITOR_MODELS[sound.id];
    const defaults = Object.fromEntries(
      model.groups.flatMap((g) => g.params).map((p) => [p.key, p.def]),
    );
    const variants = model.variants!;
    // A single assertion compares several complete 32-second renders.
    // Scale its budget with the number of variants on slower CI runners.
    const timeout = Math.max(5000, variants.length * 2500);
    it(`${sound.id}: each variant renders distinct audio`, { timeout }, () => {
      const sums = variants.map((v) =>
        checksum(regenerateSound(sound.id, { ...defaults, ...v.values })!),
      );
      // Every variant's checksum should be unique (none collapses to another).
      expect(new Set(sums.map((n) => n.toFixed(2))).size).toBe(variants.length);
    });
  }
});

describe('stereo rendering', () => {
  it('ocean renders a two-channel loop', () => {
    const { left, right } = decodeStereo(regenerateSound('ocean', {})!);
    expect(left.length, 'frames').toBeGreaterThan(1000);
    expect(right.length).toBe(left.length);
  });

  // Broad layers that should fill the image. (Brown noise, fan, underwater body
  // and heartbeat are intentionally centred, so they're not asserted here.)
  it.each([
    'ocean', 'stream', 'wind', 'shower', 'waterfall', 'traffic', 'white-noise', 'pink-noise',
    'train', 'airplane', 'night', 'chimes', 'leaves', 'dryer', 'vinyl', 'boat', 'pencil', 'drive', 'typing', 'thunder', 'forest',
  ])(
    '%s is not effectively mono',
    (id) => {
      const { left, right } = decodeStereo(regenerateSound(id, {})!);
      expect(Math.abs(corr(left, right)), `${id} L/R correlation`).toBeLessThan(0.985);
    },
  );

  // Compact / non-directional sources must stay centred — guards against
  // accidentally widening them (and the comb artefacts that invites). The fan's
  // airflow-widening experiment (0.0.9) was reverted for sounding worse by ear.
  it.each(['brown-noise', 'heartbeat', 'fan', 'purr', 'clock'])(
    '%s stays centred (mono)',
    (id) => {
      const { left, right } = decodeStereo(regenerateSound(id, {})!);
      expect(corr(left, right), `${id} L/R correlation`).toBeGreaterThan(0.99);
    },
  );
});
