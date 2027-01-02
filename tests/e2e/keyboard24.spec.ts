import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('drift-cookie-ack', '1'));
  await page.goto('./');
  await expect(page.locator('.feature-play')).toBeVisible();
});

test('skip to the featured player and keep keyboard focus when Play becomes Pause', async ({ page }) => {
  await expect(page.getByRole('heading', { level: 1 })).toHaveAccessibleName(/Starlight.*sleep sounds/);
  await page.keyboard.press('Tab');
  const link = page.getByRole('link', { name: 'Skip to player' });
  await expect(link).toBeFocused();
  await expect(link).toBeInViewport({ ratio: 1 });
  await page.keyboard.press('Enter');
  await expect(page.locator('#feature-title')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Play scene', exact: true })).toBeFocused();
  await page.keyboard.press('Enter');
  const player = page.getByRole('region', { name: 'Playback controls' });
  await expect(player.getByRole('button', { name: 'Pause', exact: true })).toBeFocused();
  await page.keyboard.press('Space');
  await expect(player.getByRole('button', { name: 'Play', exact: true })).toBeFocused();
});

test('skip straight to the library, then use navigation to reach mixes and scenes', async ({ page }) => {
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Skip to sound library' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#sounds-title')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('group', { name: 'Filter sounds' }).getByRole('button', { name: 'All' })).toBeFocused();
  const nav = page.getByRole('navigation', { name: 'Main' });
  await nav.getByRole('button', { name: 'Saved' }).press('Enter');
  await expect(page.locator('#saved-title')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Mix sounds' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#sounds-title')).toBeFocused();
  await nav.getByRole('button', { name: 'Scenes' }).press('Space');
  await expect(page.locator('#feature-title')).toBeFocused();
});

for (const [width, height, dir] of [[360, 640, 'rtl'], [1280, 720, 'ltr']] as const) {
  test(`keyboard focus clears the sticky header and docked player at ${width}px (${dir})`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width, height });
    await page.evaluate(direction => { document.documentElement.dir = direction; }, dir);
    await page.locator('.scene-card').first().press('Enter');
    await expect(page.locator('.mp-play')).toBeFocused();
    await page.getByRole('navigation').getByRole('button', { name: 'Sounds' }).press('Enter');
    await expect(page.locator('#sounds-title')).toBeFocused();
    await expect(page.locator('.app:not(.in-scene) .mini-player')).toBeVisible();
    // Start close to the dock going forward and close to the header going
    // backwards. A control can be in the viewport but under either overlay.
    const toggle = page.locator('.sound-card-toggle').nth(7);
    for (const key of ['Tab', 'Shift+Tab']) {
      await toggle.focus();
      await toggle.evaluate((el, forward) => {
        const edge = document.querySelector(forward ? '.mini-player' : 'header')!.getBoundingClientRect();
        const offset = forward ? edge.top + 2 : edge.bottom - 16;
        el.closest('.app')!.scrollTop += el.getBoundingClientRect().top - offset;
      }, key === 'Tab');
      await page.keyboard.press(key);
      const gaps = await page.evaluate(() => {
        const rect = document.activeElement!.getBoundingClientRect();
        return [
          rect.top - document.querySelector('header')!.getBoundingClientRect().bottom,
          document.querySelector('.mini-player')!.getBoundingClientRect().top - rect.bottom,
        ];
      });
      expect(Math.min(...gaps), key).toBeGreaterThanOrEqual(4);
    }
  });
}
