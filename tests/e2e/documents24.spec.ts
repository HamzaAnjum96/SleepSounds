import { expect, test } from '@playwright/test';

test.describe('static documents without JavaScript', () => {
  test.use({ javaScriptEnabled: false, viewport: { width: 320, height: 640 } });

  for (const [path, name] of [
    ['/privacy.html', 'Privacy policy'],
    ['/terms.html', 'Terms of use'],
    ['/download/', 'Get Starlight'],
    ['/guide/', 'Sleep sounds guide'],
    ['/guide/drift/', 'Drift mode'],
    ['/guide/troubleshooting/', 'Troubleshooting'],
    ['/guide/waterfall/', 'Waterfall sounds for sleep'],
    ['/guide/ocean/', 'Ocean waves for sleep'],
    ['/guide/fire/', 'Fireplace sounds for sleep'],
    ['/guide/traffic/', 'Distant traffic sounds'],
    ['/guide/leaves/', 'Rustling leaves'],
    ['/guide/dryer/', 'Tumble dryer sounds'],
    ['/guide/vinyl/', 'Vinyl crackle'],
    ['/guide/boat/', 'Wooden boat sounds'],
    ['/guide/pencil/', 'Pencil writing sounds'],
    ['/guide/drive/', 'Night drive sounds'],
    ['/guide/typing/', 'Soft typing sounds'],
    ['/guide/rain/', 'Rain sounds for sleep'],
    ['/guide/noise/', 'White, pink and brown noise'],
  ]) {
    test(`${name} has a named main landmark, working keyboard shortcuts and links`, async ({ page }) => {
      await page.goto(path);
      const main = page.getByRole('main', { name });
      const title = main.getByRole('heading', { level: 1, name });
      await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
      await page.keyboard.press('Tab');
      await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(title).toBeFocused();
      const guide = page.getByRole('contentinfo').getByRole('link', { name: 'Guide' });
      await expect(guide).toBeVisible();
      await expect(guide).toHaveAttribute('href', '/guide/');
      expect(await page.locator('html').evaluate(el => el.scrollWidth)).toBeLessThanOrEqual(320);

      if (path === '/download/') {
        await expect(main.getByRole('link', { name: 'Download APK' })).toHaveAccessibleDescription(/v[\d.]+ · [\d.]+ MB/);
      } else {
        const contents = main.getByRole('navigation', { name: 'On this page' });
        await page.keyboard.press('Tab');
        await expect(contents.getByRole('link').first()).toBeFocused();
        await page.keyboard.press('Enter');
        await expect(main.getByRole('heading', { level: 2 }).first()).toBeFocused();
      }
    });
  }
});

test('the Android install and download controls keep keyboard focus when they disappear', async ({ page, context }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/download/');
  const install = page.locator('#android').getByRole('button', { name: 'Install web app' });
  await expect(install).toHaveCSS('transition-duration', '0s');
  await page.evaluate(() => {
    window.dispatchEvent(Object.assign(new Event('beforeinstallprompt'), {
      prompt: async () => ({ outcome: 'accepted' }),
    }));
  });
  await install.press('Enter');
  await expect(page.locator('#install-status')).toBeFocused();
  const apk = page.getByRole('link', { name: 'Download APK' });
  await apk.focus();
  await context.setOffline(true);
  await expect(page.locator('#offline')).toBeFocused();
  await context.setOffline(false);
  await expect(apk).toBeFocused();
});
