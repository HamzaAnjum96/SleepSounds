import guides from '../../guide/paths.json' with { type: 'json' };
import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

test('structured data describes the current player, Android download and guide hierarchy', async ({ page }) => {
  const site = 'https://starlight.rest/';
  const player = JSON.parse(readFileSync('package.json', 'utf8'));
  const apk = JSON.parse(readFileSync('android/release.json', 'utf8'));
  const schema = async (path: string) => {
    await page.goto('/' + path);
    const entry = JSON.parse(await page.locator('script[type="application/ld+json"]').innerText());
    expect(entry.url).toEqual(site + path);
    expect(entry.isAccessibleForFree).toBe(true);
    return entry;
  };

  const app = await schema('');
  expect(app['@type']).toEqual('WebApplication');
  expect(app.softwareVersion).toEqual(player.version);
  expect(app.softwareHelp.url).toEqual(site + 'guide/');
  const android = await schema('download/');
  expect(android['@type']).toEqual('MobileApplication');
  expect(android.softwareVersion).toEqual(apk.version);
  expect(android.fileSize).toEqual((apk.bytes / 1e6).toFixed(1) + ' MB');
  expect(android.downloadUrl).toEqual(site + 'download/starlight-' + apk.version + '.apk');
  for (const path of guides) {
    const guide = await schema(path);
    expect(guide.about['@id']).toEqual(app['@id']);
    expect(guide.breadcrumb.itemListElement.map((item: {item: string}) => item.item)).toEqual(
      [...new Set([site, app.softwareHelp.url, guide.url])]
    );
  }
});

test('a direct visit to the guide caches the rain page and paused player for offline use', async ({ page, context }) => {
  await page.goto('/guide/');
  await page.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated');
  await context.route('**/*', route => route.abort('internetdisconnected'));
  await context.setOffline(true);
  await page.getByRole('link', { name: /Rain sounds/ }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Rain sounds for sleep');
  await page.getByRole('link', { name: 'Rainfall', exact: true }).click();
  await expect(page.locator('#feature-title')).toHaveText('Rainfall');
  await expect(page.locator('.mp-play')).toHaveAccessibleName('Play');
  await page.locator('.mp-play').click();
  await expect(page.locator('.mp-play')).toHaveAccessibleName('Pause');
});
