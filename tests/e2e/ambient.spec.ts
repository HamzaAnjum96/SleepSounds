import { expect, test, type Page } from '@playwright/test';

test.use({ reducedMotion: 'reduce' });
type Traced = Window & {
  nodes: Record<string, AudioWorkletNode[]>;
  __driftMasterPeak?: () => number;
  jobs: string[];
};

const signal = (page: Page) => page.evaluate(() => (window as Traced).__driftMasterPeak?.() ?? 0);

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('drift-cookie-ack', '1');
    const trace = window as Traced;
    trace.nodes = {};
    trace.jobs = [];
    window.AudioWorkletNode = class extends AudioWorkletNode {
      constructor(ctx: BaseAudioContext, id: string, options?: AudioWorkletNodeOptions) {
        super(ctx, id, options);
        (trace.nodes[id] ??= []).push(this);
      }
    };
    const post = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function (this: Worker, ...args: unknown[]) {
      trace.jobs.push((args[0] as { soundId: string }).soundId);
      return Reflect.apply(post, this, args);
    };
  });
  await page.goto('./');
});

test('water, wind and fire play from a cold offline reload without a WAV render', async ({ page, context }) => {
  await page.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated');
  // Block the worker's own network requests too. Otherwise a Vary: Origin
  // cache miss can sometimes load a module over the network during this test.
  await context.route('**/*', route => route.abort('internetdisconnected'));
  await context.setOffline(true);
  await page.reload();
  for (const id of ['ocean', 'stream', 'wind', 'shower', 'underwater', 'fire']) {
    const toggle = page.locator('[data-sound-id="' + id + '"] .sound-card-toggle');
    await toggle.click();
    await expect.poll(() => signal(page)).toBeGreaterThan(.002);
    expect(await page.evaluate(id => (window as Traced).nodes[id === 'fire' ? 'fire-synth' : id]?.length, id)).toBe(1);
    await toggle.click();
    await expect.poll(() => signal(page)).toBeLessThan(.0001);
  }
  expect(await page.evaluate(() => (window as Traced).jobs)).toEqual([]);
});

test('one live ocean voice follows edits, resumes with them and returns to scene defaults', async ({ page }) => {
  const params = () => page.evaluate(() => {
    const nodes = (window as Traced).nodes.ocean;
    return nodes?.length === 1 ? ['waveSize', 'foam', 'depth'].map(key =>
      Math.round(nodes[0].parameters.get(key)!.value * 100)) : [];
  });
  const ocean = page.locator('[data-sound-id="ocean"]');
  await ocean.locator('.sound-card-toggle').click();
  await expect.poll(params).toEqual([40, 28, 58]);
  await ocean.locator('.card-editor-icon').click();
  await page.locator('.sb-variant', { hasText: 'Storm Surf' }).click();
  await expect.poll(params).toEqual([88, 75, 70]);
  await page.keyboard.press('Escape');
  await expect.poll(() => signal(page)).toBeGreaterThan(.002);
  await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
  await page.reload();
  await page.locator('.mp-play').click();
  await expect.poll(params).toEqual([88, 75, 70]);
  await page.locator('#scenes .scene-card', { hasText: 'Ocean Night' }).click();
  await expect.poll(params).toEqual([40, 28, 58]);
  await expect.poll(() => signal(page)).toBeGreaterThan(.002);
  expect(await page.evaluate(() => (window as Traced).jobs)).toEqual([]);
});
