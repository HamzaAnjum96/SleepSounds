import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LayerFader } from '../src/audio/layerFader';

function track(playing = true) {
  const source = { paused: false, volume: 0, play: async () => {}, pause: vi.fn(), stop: vi.fn(), destroy: vi.fn() };
  const layer = new LayerFader(source);
  layer.setLevel(0.5);
  if (playing) {
    layer.fadeIn();
    vi.advanceTimersByTime(1600);
  }
  return { layer, source };
}

describe('scene changes', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('keeps the old bed through rendering and overlaps at equal power', () => {
    const old = track();
    const next = track(false);
    const release = old.layer.holdForScene()!;
    vi.advanceTimersByTime(1100);
    expect(old.source.volume).toBe(0.5);
    expect(next.source.volume).toBe(0);
    next.layer.fadeIn(true);
    release();
    for (let step = 0; step < 38; step++) {
      vi.advanceTimersByTime(25);
      expect(Math.hypot(next.source.volume, old.source.volume)).toBeCloseTo(0.5, 6);
    }
    expect(old.source.stop).toHaveBeenCalledOnce();
    expect(next.source.volume).toBe(0.5);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('does not rewind a shared layer or stop it when an old render finishes', () => {
    const { source, layer } = track();
    const late = layer.holdForScene()!;
    layer.fadeIn(true);
    late();
    vi.advanceTimersByTime(3000);
    expect(source.volume).toBe(0.5);
    expect(source.stop).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('reverses a partially completed exit at its current gain', () => {
    const { source, layer } = track();
    layer.fadeOut(true);
    vi.advanceTimersByTime(475);
    const halfway = source.volume;
    layer.fadeIn(true);
    expect(source.volume).toBe(halfway);
    vi.advanceTimersByTime(25);
    expect(source.volume).toBeGreaterThan(halfway);
    vi.advanceTimersByTime(1200);
    expect(source.stop).not.toHaveBeenCalled();
    expect(source.volume).toBe(0.5);
  });

  it('tails follow master reductions without inheriting new volume boosts', () => {
    const { layer, source } = track();
    layer.setMaster(0.6, true);
    const release = layer.holdForScene()!;
    layer.setMaster(1, false);
    expect(source.volume).toBeCloseTo(0.3);
    layer.setMaster(0.3, false);
    expect(source.volume).toBeCloseTo(0.15);
    release();
    vi.advanceTimersByTime(200);
    layer.setMaster(0, false);
    vi.advanceTimersByTime(200);
    layer.setMaster(1, false);
    expect(source.volume).toBe(0);
    vi.advanceTimersByTime(1000);
    expect(source.stop).toHaveBeenCalledOnce();
  });

  it('expires a stranded hold without reviving it when the decoder wakes', () => {
    const { layer, source } = track();
    const release = layer.holdForScene()!;
    vi.advanceTimersByTime(3000);
    release();
    expect(source.volume).toBe(0);
    expect(source.stop).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('respects immediate pause during loading and ignores stale releases', () => {
    const { layer, source } = track();
    const stale = layer.holdForScene()!;
    layer.silence();
    expect(source.volume).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
    layer.fadeIn();
    stale();
    vi.advanceTimersByTime(3600);
    expect(source.volume).toBe(0.5);
    expect(source.stop).not.toHaveBeenCalled();
  });
});
