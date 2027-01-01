import { readFileSync } from 'node:fs';
import { devices, expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

// Native offers are single-use. Simulate the browser's choice without opening
// a system dialog or depending on Chromium's installability heuristics.
async function offerInstall(page: Page, outcome: 'accepted' | 'dismissed') {
  return page.evaluateHandle(result => {
    const event = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
      calls: 0,
      async prompt() { this.calls++; return this.userChoice; },
      userChoice: Promise.resolve({ outcome: result }),
    });
    window.dispatchEvent(event);
    return event;
  }, outcome);
}

function manualSteps(page: Page, label: string) {
  return page.locator('details').filter({ has: page.getByText(label, { exact: true }) });
}

test('the footer opens offline instructions in a new tab and keeps the player available', async ({ page, context }) => {
  await page.goto('./');
  const link = page.locator('footer').getByRole('link', { name: 'Download', exact: true });
  await expect(link).toHaveAttribute('href', '/download/');
  await page.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated');
  await context.route('**/*', route => route.abort('internetdisconnected'));
  await context.setOffline(true);
  const opened = context.waitForEvent('page');
  await link.click();
  const reader = await opened;
  await expect(reader).toHaveURL('/download/');
  await expect(reader.getByRole('heading', { level: 1 })).toHaveText('Get Starlight');
  for (const name of ['Web app', 'Android APK']) {
    await expect(reader.getByRole('heading', { name, exact: true })).toBeVisible();
  }
  await expect(reader.locator('link[rel="manifest"]')).toHaveAttribute('href', /^\/manifest\.json(?:\?|$)/);
  await expect(reader.locator('#download-apk')).toBeHidden();
  await expect(reader.getByText(/Reconnect to download/)).toBeVisible();
  const player = reader.getByRole('link', { name: 'Open player' });
  await expect(player).toHaveAttribute('href', '/');
  await player.click();
  await expect(reader.locator('.sounds-grid')).toBeVisible();
});

for (const [device, label] of [['Pixel 5', 'Android'], ['iPhone 13', 'iPhone or iPad']]) {
  test.describe(device, () => {
    test.use({ userAgent: devices[device].userAgent });

    test('opens the matching manual steps without an install offer', async ({ page }) => {
      await page.goto('/download/');
      await expect(page.locator('#install-app')).toBeHidden();
      const steps = manualSteps(page, label);
      await expect(steps).toHaveJSProperty('open', true);
      await expect(steps.getByText(/Add to Home Screen/i)).toBeVisible();
    });
  });
}

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('manual steps and the APK remain available', async ({ page }) => {
    await page.goto('/download/');
    for (const name of ['Android', 'iPhone or iPad']) {
      const steps = manualSteps(page, name);
      if (await steps.getAttribute('open') === null) await steps.locator('summary').press('Enter');
      await expect(steps.getByText(/Add to Home Screen/i)).toBeVisible();
    }
    await expect(page.getByRole('link', { name: 'Download APK' })).toBeVisible();
  });
});

test('a dismissed install offer needs a fresh browser event before retrying', async ({ page }) => {
  await page.goto('/download/');
  const install = page.locator('#install-app');
  await expect(install).toBeHidden();
  const steps = manualSteps(page, 'Android');
  await steps.locator('summary').click();
  await expect(steps).toHaveJSProperty('open', false);
  for (const outcome of ['dismissed', 'accepted'] as const) {
    const event = await offerInstall(page, outcome);
    expect(await event.evaluate(e => e.defaultPrevented)).toBe(true);
    await expect(install).toHaveAccessibleName('Install web app');
    await install.click();
    await expect(install).toBeHidden();
    expect(await event.evaluate(e => e.calls)).toBe(1);
    if (outcome === 'dismissed') await expect(steps).toHaveJSProperty('open', true);
    else await expect(page.locator('#install-status')).toContainText('installing');
  }
});

test('installing through the browser clears a pending offer', async ({ page }) => {
  await page.goto('/download/');
  const install = page.locator('#install-app');
  const pending = await offerInstall(page, 'accepted');
  await expect(install).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event('appinstalled')));
  await expect(install).toBeHidden();
  await expect(page.locator('#install-status')).toContainText('is installed');
  expect(await pending.evaluate(e => e.calls)).toBe(0);
});

test('the APK link, file size and checksum identify the published release', async ({ page }) => {
  const { version, bytes, sha256 } = JSON.parse(readFileSync(new URL('../../android/release.json', import.meta.url), 'utf8'));
  await page.goto('/download/');
  const apk = page.locator('#download-apk');
  await expect(apk).toHaveAccessibleName('Download APK');
  const filename = `starlight-${version}.apk`;
  await expect(apk).toHaveAttribute('download', filename);
  expect([
    `/download/${filename}`,
    `https://github.com/HamzaAnjum96/SleepSounds/releases/download/v${version}/${filename}`,
  ]).toContain(await apk.getAttribute('href'));
  await expect(page.getByText(`v${version} · ${(bytes / 1_000_000).toFixed(1)} MB`)).toBeVisible();
  await page.locator('summary').filter({ hasText: /SHA-256/i }).click();
  await expect(page.getByText(sha256)).toBeVisible();
});

test('expanded instructions, checksum and actions are accessible at 320px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/download/');
  await offerInstall(page, 'accepted');
  await expect(page.locator('#install-app')).toBeVisible();
  for (const details of await page.locator('details').all()) {
    if (await details.getAttribute('open') === null) await details.locator('summary').click();
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.filter(v => v.impact === 'serious' || v.impact === 'critical')).toEqual([]);
});

test('a direct visit installs the service worker without caching or intercepting APKs', async ({ page, context }) => {
  await page.goto('/download/');
  await page.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated');
  // Exercise the Pages URL pattern without contacting GitHub or transferring an APK.
  const path = '/download/starlight-test.apk';
  await context.route(path, route => route.fulfill({ body: 'test APK' }));
  const response = page.waitForResponse(path);
  expect(await page.evaluate(url => fetch(url).then(r => r.text()), path)).toBe('test APK');
  expect((await response).fromServiceWorker()).toBe(false);
  const cached = await page.evaluate(async () => {
    const lists = await Promise.all((await caches.keys()).map(async name => (await caches.open(name)).keys()));
    return lists.flat().map(req => new URL(req.url).pathname).filter(path => path.endsWith('.apk'));
  });
  expect(cached).toEqual([]);
});
