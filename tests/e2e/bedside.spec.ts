import { test, expect } from '@playwright/test';

test.use({ reducedMotion: 'reduce', timezoneId: 'UTC' });

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date('2026-07-14T23:59:10Z') });
  await page.addInitScript(() => localStorage.setItem('drift-cookie-ack', '1'));
  await page.goto('./');
});

test('a tap over Stop wakes the bedside controls without ending the mix', async ({ page }) => {
  await page.locator('.feature-play').click();
  await page.locator('.expand-art').click();
  const mode = page.getByRole('dialog', { name: 'Drift mode' });
  const darkClock = mode.getByRole('button', { name: 'Dark clock' });
  await darkClock.click();
  await expect(darkClock).toHaveAttribute('aria-pressed', 'true');
  await expect(mode.locator('.drift-sky')).toHaveCSS('opacity', '0');
  const box = (await mode.getByRole('button', { name: 'Stop the mix' }).boundingBox())!;
  await page.clock.fastForward(6000);
  await expect(mode.locator('.drift-controls')).toHaveCSS('opacity', '0');
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
  await expect(mode.locator('.drift-controls')).toHaveCSS('opacity', '1');
  await mode.getByRole('button', { name: 'Stop the mix' }).focus();
  await page.clock.fastForward(6000);
  await page.keyboard.press('Enter');
  await expect(mode.getByRole('button', { name: 'Back to the mixer' })).toBeFocused();
  await expect(mode.locator('.drift-orb')).toHaveAccessibleName('Pause');
  await page.keyboard.press('Escape');
  await expect(mode).toBeHidden();
  await expect(page.locator('.expand-art')).toBeFocused();
});

test('the bedside clock rolls over at midnight and pausing freezes the timer', async ({ page }) => {
  await page.locator('.top-timer').click();
  await page.locator('.timer-dialog').getByRole('button', { name: 'Sleep timer, 15 minutes' }).click();
  await page.locator('.feature-play').click();
  await page.locator('.expand-art').click();
  const mode = page.getByRole('dialog', { name: 'Drift mode' });
  const timer = mode.getByRole('timer');
  await expect(timer).toContainText('left');
  await expect(mode.locator('.drift-clock')).toContainText('11:59');
  await page.clock.fastForward(60_000);
  await expect(mode.locator('.drift-clock')).toContainText('12:00');
  await expect(mode.locator('.drift-date')).toContainText('July 15');
  await expect(timer).toHaveText(/^(14:00|13:\d\d) left$/);
  await mode.getByRole('button', { name: 'Show controls' }).click();
  await mode.getByRole('button', { name: 'Pause' }).click();
  await expect(timer).toContainText('paused');
  const paused = await timer.innerText();
  await page.clock.fastForward(60_000);
  await expect(timer).toHaveText(paused);
});
