import { expect, test } from '@playwright/test';

test.use({ contextOptions: { reducedMotion: 'reduce' } });

test('a slow scene load keeps the current audio until paused, and cannot then restart it', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('drift-cookie-ack', '1'));
  await page.goto('./');
  const peak = () => page.evaluate(() =>
    (window as unknown as { __driftMasterPeak?: () => number }).__driftMasterPeak?.() ?? 0);
  await page.locator('#scenes .scene-card', { hasText: 'Rainfall' }).click();
  await expect.poll(peak, { timeout: 10000 }).toBeGreaterThan(0.006);

  // Simulate the ambient module failing to load on a slow device.
  // Rain is already active and the incoming waves and wind use their
  // fallback renders.
  await page.evaluate(() => {
    Object.defineProperty(AudioContext.prototype, 'audioWorklet', { get: () => undefined });
  });
  // Hold the WAV requests themselves so no incoming sound can mask a gap.
  // Sample from the click in one browser task, independent of driver latency.
  const transition = await page.evaluate(async () => {
    const calls: (() => void)[] = [];
    const post = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function (this: Worker, ...args: unknown[]) {
      calls.push(() => Reflect.apply(post, this, args));
    };
    window.addEventListener('release-render', () => {
      Worker.prototype.postMessage = post;
      calls.forEach(send => send());
    }, { once: true });
    const next = [...document.querySelectorAll<HTMLButtonElement>('#scenes .scene-card')]
      .find(card => card.textContent?.includes('Ocean Night'));
    next!.click();
    await new Promise(resolve => setTimeout(resolve, 400));
    const w = window as unknown as { __driftMasterPeak: () => number };
    return { jobs: calls.length, peak: w.__driftMasterPeak() };
  });
  expect(transition.jobs).toBeGreaterThan(0);
  expect(transition.peak).toBeGreaterThan(0.0005);

  await page.locator('.mp-play').click();
  await expect(page.locator('.mp-play')).toHaveAccessibleName('Play');
  await page.evaluate(() => window.dispatchEvent(new Event('release-render')));
  await expect.poll(peak).toBeLessThan(0.0001);
  await page.waitForTimeout(1800);
  expect(await peak()).toBeLessThan(0.0001);
  await page.locator('.mp-play').click();
  await expect.poll(peak, { timeout: 10000 }).toBeGreaterThan(0.004);
});
