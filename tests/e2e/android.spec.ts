import { test, expect } from '@playwright/test';

// Simulate the APK's two JavascriptInterface methods on its real HTTPS origin.
// WebView may have no navigator.mediaSession. Lock-screen transport still works.
test('Android syncs playback, drift and stop without a browser session or SW', async ({ page, baseURL }) => {
  const origin = 'https://appassets.androidplatform.net';
  await page.route(origin + '/**', async route => {
    const path = new URL(route.request().url()).pathname;
    await route.fulfill({ response: await page.request.get(new URL(path, baseURL).href) });
  });
  const states: [string, boolean, boolean][] = [];
  const covers: string[] = [];
  const details: [string, number][] = [];
  const wake: boolean[] = [];
  await page.exposeFunction('emitState', (title: string, playing: boolean, active: boolean, artwork: string, subtitle: string, color: number) => {
    covers.push(artwork);
    details.push([subtitle, color]);
    states.push([title, playing, active]);
  });
  await page.exposeFunction('emitWake', (on: boolean) => { wake.push(on); });
  await page.addInitScript(() => {
    localStorage.setItem('drift-cookie-ack', '1');
    delete (Navigator.prototype as Partial<Navigator>).mediaSession;
    const host = window as Window & { emitState?: unknown; emitWake?: unknown };
    Object.assign(window, {
      StarlightAndroid: { playback: host.emitState, keepScreenOn: host.emitWake },
    });
  });

  await page.goto(origin + '/');
  // The APK sends this link to the browser. A local address would do nothing.
  await expect(page.locator('.footer-support')).toHaveAttribute('href', 'https://starlight.rest/support-us/');
  await page.getByRole('button', { name: 'Play scene Rainfall' }).click();
  await expect.poll(() => states.at(-1)).toEqual(['Rainfall', true, true]);
  expect(details.at(-1)).toEqual(['Steady rain on a garden roof', 0x102a32]);
  expect(covers.at(-1)).toMatch(/\/assets\/rainfall-album-[\w-]{8}\.webp$/);
  const transport = (detail: string) => page.evaluate(action => {
    window.dispatchEvent(new CustomEvent('starlight-media', { detail: action }));
  }, detail);
  await transport('pause');
  await expect.poll(() => states.at(-1)?.slice(1)).toEqual([false, true]);
  await transport('next');
  await expect.poll(() => states.at(-1)).toEqual(['Night Train', false, true]);
  expect(details.at(-1)).toEqual(['Rhythmic rails · Rain on glass', 0x021d3e]);
  expect(covers.at(-1)).toMatch(/\/assets\/night-train-album-[\w-]{8}\.webp$/);
  await transport('previous');
  await expect.poll(() => states.at(-1)).toEqual(['Rainfall', false, true]);
  await transport('play');
  await expect.poll(() => states.at(-1)?.slice(1)).toEqual([true, true]);

  await page.locator('.mp-body').click();
  await page.getByRole('button', { name: 'Change artwork for Rainfall' }).click();
  await expect.poll(() => covers.at(-1)).toMatch(/\/assets\/alt-rainfall-album-[\w-]{8}\.webp$/);
  expect(details.at(-1)).toEqual(['Steady rain on a garden roof', 0x141d31]);
  await page.locator('.sheet-action.accent').click();
  await expect.poll(() => wake.at(-1)).toBe(true);
  await page.keyboard.press('Escape');
  await expect.poll(() => wake.at(-1)).toBe(false);
  await transport('stop');
  await expect.poll(() => states.at(-1)?.slice(1)).toEqual([false, false]);
  await expect(page.locator('.mini-player')).toBeHidden();
  expect(covers.at(-1)).toBe('');
  // Stop restores the home painting. Wait for the emulated asset loader to
  // finish handing it back before tearing down the browser context.
  await expect(page.locator('.backdrop img[data-art="builtin-moonlit-lake"]')).toBeAttached();
  await page.evaluate(() => {
    // On a slow phone the next frame can arrive before the player renders.
    const nextFrame = window.requestAnimationFrame;
    window.requestAnimationFrame = callback => {
      window.requestAnimationFrame = nextFrame;
      callback(performance.now());
      return 0;
    };
    window.dispatchEvent(new CustomEvent('starlight-guide', { detail: 'builtin-rainfall' }));
    window.requestAnimationFrame = nextFrame;
  });
  await expect.poll(() => states.at(-1)).toEqual(['Rainfall', false, true]);
  await expect(page.locator('.mp-play')).toBeFocused();
  await page.unrouteAll({ behavior: 'wait' });
  expect(await page.evaluate(() => navigator.serviceWorker.getRegistrations().then(r => r.length))).toBe(0);
});
