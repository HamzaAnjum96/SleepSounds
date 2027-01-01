import { devices, expect, test, type Page } from '@playwright/test';

test.use({ viewport: { width: 360, height: 800 }, contextOptions: { reducedMotion: 'reduce' } });

// Exercise the early listener in index.html without depending on Chrome's
// installability heuristics or opening a native dialog.
async function offerInstall(page: Page) {
  return page.evaluateHandle(() => {
    const event = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
      calls: 0,
      async prompt() { this.calls++; },
      userChoice: Promise.resolve({ outcome: 'accepted' }),
    });
    window.dispatchEvent(event);
    return event;
  });
}

test('install waits for playback and storage acknowledgement, then prompts once', async ({ page }) => {
  await page.goto('./');
  const offer = await offerInstall(page);
  const row = page.locator('.install-row');
  await expect(row).toBeHidden();
  await page.locator('.scene-card').first().click();
  await expect(page.locator('.cookie-notice')).toBeVisible();
  await expect(row).toBeHidden();
  await page.locator('.cookie-ok').click();

  await row.getByRole('button', { name: 'Install', exact: true }).click();
  await expect(row).toBeHidden();
  expect(await offer.evaluate(event => event.calls)).toBe(1);
});

test.describe('after storage acknowledgement', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('drift-cookie-ack', '1'));
    await page.goto('./');
    await offerInstall(page);
    await expect(page.locator('.install-row')).toBeHidden();
    await page.locator('.scene-card').first().click();
    await expect(page.locator('.install-row')).toBeVisible();
  });

  test('at 360px both tap targets fit to the right of the install text', async ({ page }) => {
    const row = (await page.locator('.install-row').boundingBox())!;
    const text = (await page.locator('.install-text').boundingBox())!;
    const install = (await page.locator('.install-action').boundingBox())!;
    const dismiss = (await page.locator('.install-dismiss').boundingBox())!;
    expect(row.x + row.width).toBeLessThanOrEqual(360);
    expect(text.x + text.width).toBeLessThanOrEqual(install.x);
    expect(install.x + install.width).toBeLessThanOrEqual(dismiss.x);
    expect(dismiss.x + dismiss.width).toBeLessThanOrEqual(row.x + row.width);
    for (const button of [install, dismiss]) {
      expect(button.height).toBeGreaterThanOrEqual(44);
      expect(Math.abs(button.y + button.height / 2 - (text.y + text.height / 2))).toBeLessThan(2);
    }
  });

  test('enlarged text leaves the title intact and the install button easy to reach', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.addStyleTag({ content: 'html { font-size: 200% }' });
    const title = page.locator('.install-text strong');
    expect(await title.evaluate(el => {
      const range = document.createRange();
      range.selectNodeContents(el);
      return range.getClientRects().length;
    })).toBe(1);
    const text = (await page.locator('.install-text').boundingBox())!;
    const button = (await page.locator('.install-action').boundingBox())!;
    expect(button.y).toBeGreaterThanOrEqual(text.y + text.height);
    expect(button.x + button.width).toBeLessThanOrEqual(320);
  });

  test('dismissal survives a fresh install offer and playback after reload', async ({ page }) => {
    await page.locator('.install-dismiss').click();
    await expect(page.locator('.install-row')).toBeHidden();
    await page.reload();
    await offerInstall(page);
    await page.locator('.scene-card').first().click();
    await expect(page.locator('.mp-play.playing')).toBeVisible();
    await expect(page.locator('.install-row')).toBeHidden();
  });
});

test.describe('iOS Safari', () => {
  test.use({ userAgent: devices['iPhone 13'].userAgent });

  test('offers manual installation without a native install button', async ({ page }) => {
    await page.goto('./');
    await page.locator('.scene-card').first().click();
    await page.locator('.cookie-ok').click();
    await expect(page.locator('.install-text')).toContainText('Add to Home Screen');
    await expect(page.locator('.install-action')).toBeHidden();
    await page.locator('.install-dismiss').click();
    await expect(page.locator('.install-row')).toBeHidden();
  });
});
