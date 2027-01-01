import { test, expect, type Page } from '@playwright/test';

type AudioTrace = Window & {
  processors: string[];
  jobs: { soundId: string; params: Record<string, number> }[];
  __driftMasterPeak?: () => number;
};
const peak = (page: Page) => page.evaluate(() => (window as AudioTrace).__driftMasterPeak?.() ?? 0);
test.use({ reducedMotion: 'reduce' });

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('drift-cookie-ack', '1');
    const trace = window as AudioTrace;
    trace.jobs = [];
    trace.processors = [];
    window.AudioWorkletNode = class extends AudioWorkletNode {
      constructor(context: BaseAudioContext, name: string, options?: AudioWorkletNodeOptions) {
        super(context, name, options);
        trace.processors.push(name);
      }
    };
    const post = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function (this: Worker, ...args: unknown[]) {
      trace.jobs.push(args[0] as AudioTrace['jobs'][number]);
      return Reflect.apply(post, this, args);
    };
  });
});

test('all three noise voices start from the offline cache without rendering WAV loops', async ({ page, context }) => {
  await page.goto('./');
  // ready resolves before clients.claim() has necessarily taken over this tab.
  await page.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated');
  await context.setOffline(true);
  await page.reload();
  for (const id of ['white-noise', 'pink-noise', 'brown-noise']) {
    const toggle = page.locator('[data-sound-id="' + id + '"] .sound-card-toggle');
    await toggle.click();
    await expect.poll(() => peak(page), { timeout: 8000 }).toBeGreaterThan(.002);
    expect(await page.evaluate(() => (window as AudioTrace).processors)).toContain(id);
    await toggle.click();
    await expect.poll(() => peak(page)).toBeLessThan(.0001);
  }
  expect(await page.evaluate(() => (window as AudioTrace).jobs)).toEqual([]);
});

test('an unavailable worklet keeps editor changes on the WAV path and respects pause', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(AudioContext.prototype, 'audioWorklet', { get: () => undefined });
  });
  await page.goto('./');
  const white = page.locator('[data-sound-id="white-noise"]');
  await white.locator('.sound-card-toggle').click();
  await expect.poll(() => peak(page), { timeout: 10000 }).toBeGreaterThan(.002);
  await white.locator('.card-editor-icon').click();
  await page.locator('.sb-variant', { hasText: 'Crisp' }).click();
  await page.keyboard.press('Escape');
  await page.locator('.mp-play').click();
  await expect.poll(() => page.evaluate(() => (window as AudioTrace).jobs.map(j => j.params.brightness)))
    .toEqual([.32, .88]);
  await expect.poll(() => peak(page)).toBeLessThan(.0001);
  await page.locator('.mp-play').click();
  await expect.poll(() => peak(page), { timeout: 10000 }).toBeGreaterThan(.002);
  expect(await page.evaluate(() => (window as AudioTrace).jobs.length)).toBe(2);
});
