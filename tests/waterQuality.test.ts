import { expect, it } from 'vitest';
import { regenerateSound } from '../src/audio/generators';
import { editorDefaults } from '../src/data';

// Check the actual editor defaults and the encoded stereo samples before
// the shared master EQ. First differences emphasise the spray and ripples.
async function render(id: string) {
  const url = regenerateSound(id, editorDefaults(id))!;
  try {
    const wav = await (await fetch(url)).arrayBuffer();
    const header = new DataView(wav);
    expect(header.getUint16(22, true)).toBe(2);
    const sr = header.getUint32(24, true);
    const pcm = new Int16Array(wav, 44);
    const mono = new Float32Array(pcm.length / 2);
    let stereoEnergy = 0, monoEnergy = 0, l2 = 0, r2 = 0, lr = 0;
    for (let i = 0; i < mono.length; i++) {
      const l = pcm[2 * i], r = pcm[2 * i + 1];
      mono[i] = (l + r) / 2;
      monoEnergy += mono[i] ** 2;
      stereoEnergy += (l * l + r * r) / 2;
      if (!i) continue;
      const dl = l - pcm[2 * i - 2], dr = r - pcm[2 * i - 1];
      l2 += dl * dl;
      r2 += dr * dr;
      lr += dl * dr;
    }
    return { mono, sr, foldDown: Math.sqrt(monoEnergy / stereoEnergy), detailCorrelation: lr / Math.sqrt(l2 * r2) };
  } finally {
    URL.revokeObjectURL(url);
  }
}

it('the ocean has wide spray, a centred body and breathing room between waves', async () => {
  const { mono, sr, foldDown, detailCorrelation } = await render('ocean');
  expect(detailCorrelation).toBeLessThan(0.7);
  expect(foldDown).toBeGreaterThan(0.90);
  const windows: number[] = [];
  const step = Math.round(sr / 5);
  for (let i = 0; i + step <= mono.length; i += step) {
    let power = 0;
    for (let j = i; j < i + step; j++) power += mono[j] * mono[j];
    windows.push(power);
  }
  windows.sort((a, b) => a - b);
  const rangeDb = 10 * Math.log10(windows[Math.floor(windows.length * .95)] / windows[Math.floor(windows.length * .05)]);
  expect(rangeDb).toBeGreaterThan(4);
  expect(rangeDb).toBeLessThan(10);
});

it('the stream survives phone playback without delayed copies of the ripples', async () => {
  const { mono, sr, foldDown } = await render('stream');
  expect(foldDown).toBeGreaterThan(0.88);
  // The former ±9 and ±15 ms stereo delays created echoes at twice
  // those offsets when the channels were summed by a mono speaker.
  for (const seconds of [0.018, 0.030]) {
    const lag = Math.round(sr * seconds);
    let delayed = 0, energy = 0;
    for (let i = lag + 1; i < mono.length; i++) {
      const d = mono[i] - mono[i - 1];
      delayed += d * (mono[i - lag] - mono[i - lag - 1]);
      energy += d * d;
    }
    expect(Math.abs(delayed / energy)).toBeLessThan(0.025);
  }
});
