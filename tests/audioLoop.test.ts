import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SR, gen } from '../src/audio/dsp';
import { makeSource } from '../src/audio/sources';
import { LayerFader } from '../src/audio/layerFader';

// A slow sine has a strictly bounded sample-to-sample change. Splicing the
// head over the tail and vice versa used to put two abrupt cuts *inside*
// every generated loop, well away from its faded edges.
it('conditioning a WAV does not cut the signal inside the loop', async () => {
  const wave = Float32Array.from({ length: 4 * SR }, (_, i) => Math.sin(2 * Math.PI * 13 * i / SR));
  const url = gen(wave);
  const data = await (await fetch(url)).arrayBuffer();
  URL.revokeObjectURL(url);
  const samples = new Int16Array(data, 44);
  let worstStep = 0;
  for (let i = 1; i < samples.length; i++) {
    worstStep = Math.max(worstStep, Math.abs(samples[i] - samples[i - 1]) / 32768);
  }
  expect(worstStep).toBeLessThan(0.01);
});

const elements: FakeAudio[] = [];
class FakeAudio extends EventTarget {
  paused = true;
  volume = 1;
  currentTime = 0;
  duration = 32;
  constructor(public src: string) { super(); elements.push(this); }
  async play() { this.paused = false; }
  pause() { this.paused = true; }
}

const sourceForTest = (make = async () => 'blob:default') => makeSource({
  id: 'fan', name: 'Fan', category: 'Air', quality: 'good', tags: [], source: { mode: 'wav', make },
});

describe('WAV overlap, including direct playback without Web Audio', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('Audio', FakeAudio);
    elements.length = 0;
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('honours mute from the middle of the seam through the next loop', async () => {
    const source = sourceForTest();
    source.volume = 0.4;
    await source.play();
    elements[0].currentTime = 30.65;
    elements[0].dispatchEvent(new Event('timeupdate'));
    await vi.advanceTimersByTimeAsync(650);
    expect(elements.filter(el => !el.paused && el.volume > 0)).toHaveLength(2);
    source.volume = 0;
    await vi.advanceTimersByTimeAsync(50);
    expect(elements.every(el => el.volume === 0)).toBe(true);
    await vi.advanceTimersByTimeAsync(900);
    expect(elements.filter(el => !el.paused).map(el => el.volume)).toEqual([0]);
    source.destroy();
  });

  it('uses a new volume while tuning without a jump at the handoff', async () => {
    const source = sourceForTest();
    source.volume = 0.6;
    await source.play();
    source.swapUrl!('blob:tuned');
    await vi.advanceTimersByTimeAsync(180);
    source.volume = 0.2;
    await vi.advanceTimersByTimeAsync(20);
    const audible = elements.filter(el => !el.paused);
    expect(audible).toHaveLength(2);
    expect(Math.hypot(...audible.map(el => el.volume))).toBeCloseTo(0.2);
    await vi.advanceTimersByTimeAsync(300);
    expect(elements.filter(el => !el.paused).map(el => el.volume)).toEqual([0.2]);
    source.destroy();
  });

  it('pausing during a retune resumes the new sound and keeps both decks in sync', async () => {
    const source = sourceForTest();
    await source.play();
    source.swapUrl!('blob:tuned');
    await vi.advanceTimersByTimeAsync(100);
    source.pause();
    await source.play();
    expect(elements.filter(el => !el.paused).map(el => el.src)).toEqual(['blob:tuned']);
    source.destroy();
  });

  it('keeps the audible player when a browser refuses overlapping playback', async () => {
    const source = sourceForTest();
    source.volume = 0.5;
    await source.play();
    vi.spyOn(elements[1], 'play').mockRejectedValueOnce(new Error('second element refused'));
    elements[0].currentTime = 30.7;
    elements[0].dispatchEvent(new Event('timeupdate'));
    await vi.advanceTimersByTimeAsync(1600);
    expect(elements.filter(el => !el.paused).map(el => el.volume)).toEqual([0.5]);
    expect(elements[0].currentTime).toBe(0);
    source.destroy();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('coalesces rapid retunes and releases superseded URLs after the handoff', async () => {
    const revoke = vi.spyOn(URL, 'revokeObjectURL');
    try {
      const source = sourceForTest();
      await source.play();
      source.swapUrl!('blob:first');
      source.swapUrl!('blob:skipped');
      source.swapUrl!('blob:last');
      expect(revoke).toHaveBeenCalledWith('blob:skipped');
      expect(revoke).not.toHaveBeenCalledWith('blob:first');
      await vi.advanceTimersByTimeAsync(900);
      expect(elements.filter(el => !el.paused).map(el => el.src)).toEqual(['blob:last']);
      expect(revoke).toHaveBeenCalledWith('blob:first');
      expect(revoke).not.toHaveBeenCalledWith('blob:last');
      source.destroy();
      expect(revoke).toHaveBeenCalledWith('blob:last');
      expect(revoke).not.toHaveBeenCalledWith('blob:default');
    } finally { revoke.mockRestore(); }
  });

  it('uses the selected tuning even when the first render finishes after it', async () => {
    let finish!: (url: string) => void;
    const source = sourceForTest(() => new Promise(resolve => { finish = resolve; }));
    const pending = source.play();
    await vi.advanceTimersByTimeAsync(0);
    source.swapUrl!('blob:tuned');
    finish('blob:default');
    await pending;
    expect(elements.filter(el => !el.paused).map(el => el.src)).toEqual(['blob:tuned']);
    source.destroy();
  });
});

describe('layer fades', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('starts from silence and never restores a stale slider or timer value', () => {
    const source = sourceForTest();
    const layer = new LayerFader(source);
    layer.silence();
    layer.setLevel(0.8);
    expect(source.volume, 'still loading').toBe(0);
    layer.fadeIn();
    vi.advanceTimersByTime(800);
    expect(source.volume).toBeCloseTo(0.2);
    layer.setLevel(0.1);
    expect(source.volume).toBeCloseTo(0.025);
    vi.advanceTimersByTime(500);
    expect(source.volume).toBeLessThan(0.1);
    layer.setLevel(0);
    vi.advanceTimersByTime(1000);
    expect(source.volume).toBe(0);
    layer.setLevel(0.1);
    expect(source.volume).toBe(0.1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('cancels a pending play immediately when removed during loading', () => {
    const source = sourceForTest();
    const stop = vi.spyOn(source, 'stop');
    const layer = new LayerFader(source);
    layer.setLevel(0.8);
    layer.fadeOut();
    expect(stop).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('live sound startup', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it('unlocks audio inside the tap and never starts a fallback after teardown', async () => {
    const resume = vi.fn(async () => {});
    let rejectLoad!: () => void;
    class MockAudioContext extends EventTarget {
      resume = resume;
      audioWorklet = {
        addModule: () => new Promise<void>((_, reject) => { rejectLoad = () => reject(new Error('offline')); }),
      };
    }
    vi.stubGlobal('AudioContext', MockAudioContext);
    vi.stubGlobal('Audio', FakeAudio);
    const fallback = vi.fn(async () => 'blob:fallback');
    const { makeSource } = await import('../src/audio/sources');
    const source = makeSource({
      id: 'rain', name: 'Rain', category: 'Water', quality: 'good', tags: [],
      source: { mode: 'worklet', processor: 'rain-gen', module: 'rain.js', params: {}, fallback },
    });
    const pending = source.play();
    const unlockedInsideTap = resume.mock.calls.length;
    source.destroy();
    rejectLoad();
    await pending;
    source.destroy();
    expect.soft(unlockedInsideTap).toBe(1);
    expect(fallback).not.toHaveBeenCalled();
  });
});
