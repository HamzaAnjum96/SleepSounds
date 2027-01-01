import { expect, test, type Page } from '@playwright/test';

async function openTimer(page: Page) {
  await page.addInitScript(() => localStorage.setItem('drift-cookie-ack', '1'));
  await page.goto('./');
  await page.locator('.scene-card').first().click();
  await page.locator('.mp-body').click();
  await expect(page.locator('.sheet-timer')).toBeVisible();
}

test('a timer chosen before playback waits for the first sound', async ({ page }) => {
  await page.clock.install();
  await page.addInitScript(() => localStorage.setItem('drift-cookie-ack', '1'));
  await page.goto('./');
  const timer = page.locator('.top-timer');
  const dialog = page.locator('.timer-dialog');
  await timer.click();
  await dialog.getByRole('button', { name: 'Sleep timer, 15 minutes' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator('.mini-player')).toBeHidden();

  // An idle countdown stays at the full duration even across a long wait.
  await page.clock.fastForward(16 * 60_000);
  await timer.click();
  await expect(dialog.getByRole('timer')).toContainText('15:00');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await page.locator('.feature-play').click();
  await page.locator('.mp-body').click();
  const countdown = page.locator('.sheet').getByRole('timer');
  await expect(countdown).toContainText('ends');
  await page.clock.fastForward(16 * 60_000);
  await expect(page.locator('.mini-player')).toBeHidden();
  await expect(page.locator('.sheet')).toBeHidden();
});

test('custom minutes validate, cancel with Escape and leave a preset running', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await openTimer(page);
  const preset = page.getByRole('button', { name: 'Sleep timer, 15 minutes' });
  await preset.click();
  const custom = page.getByRole('button', { name: /custom sleep timer/i });
  await custom.click();
  const minutes = page.getByRole('textbox', { name: 'Sleep timer minutes' });
  await expect(minutes).toBeFocused();
  for (const value of ['0', '481', '2.5', '-1', '1e2', '1000']) {
    await minutes.fill(value);
    await expect(minutes).toHaveAttribute('aria-invalid', 'true');
    await expect(page.getByRole('button', { name: 'Set timer' })).toBeDisabled();
  }
  await minutes.press('Escape');
  await expect(custom).toBeFocused();
  await expect(preset).toHaveAttribute('aria-pressed', 'true');
  // A touch halo protruding beyond the last chip adds sideways scroll.
  expect(await page.locator('.sheet-timer').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await preset.click();
  await expect(page.getByRole('timer')).toBeHidden();
});

test('a short custom timer can be restarted, paused, resumed and expires', async ({ page }) => {
  await page.clock.install();
  await openTimer(page);
  const custom = page.getByRole('button', { name: /custom sleep timer/i });
  const minutes = page.getByRole('textbox', { name: 'Sleep timer minutes' });
  const countdown = page.getByRole('timer');
  await custom.click();
  await minutes.fill('1');
  await minutes.press('Enter');
  await expect(countdown).toContainText('ends');
  await page.clock.fastForward(35_000);
  await page.locator('.sheet-play').click();
  await expect(countdown).toContainText('paused');
  await custom.click();
  await minutes.fill('1');
  await page.getByRole('button', { name: 'Set timer' }).click();
  await page.clock.fastForward(65_000);
  await expect(countdown).toContainText('01:00');
  await expect(countdown).toContainText('paused');
  await page.locator('.sheet-play').click();
  await expect(countdown).toContainText('ends');
  await page.clock.fastForward(65_000);
  await expect(page.locator('.mini-player')).toBeHidden();
});

test('the desktop player accepts a full eight hours and supports extensions and off', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await openTimer(page);
  await page.getByRole('button', { name: /custom sleep timer/i }).click();
  await page.getByRole('textbox', { name: 'Sleep timer minutes' }).fill('480');
  await page.getByRole('button', { name: 'Set timer' }).click();
  await expect(page.getByRole('button', { name: 'Sleep timer, 8 hours' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Add 30 minutes to the sleep timer' }).click();
  await expect(page.getByRole('timer')).toContainText(/8:(29|30):/);
  await page.getByRole('button', { name: 'Turn the sleep timer off' }).click();
  await expect(page.getByRole('timer')).toBeHidden();
});

test('the phone timer previews end times and tracks the active countdown', async ({ page }) => {
  await page.clock.install();
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('./');
  const dialog = page.locator('.timer-dialog');
  const timer = page.locator('.top-timer');
  const preset = dialog.getByRole('button', { name: 'Sleep timer, 15 minutes' });
  await timer.click();
  await expect(preset).not.toHaveAttribute('aria-describedby');
  await page.keyboard.press('Escape');
  await page.locator('.feature-play').click();
  await timer.click();
  await expect(preset).toHaveAccessibleDescription(/Ends around/);
  const before = await preset.textContent();
  await page.clock.fastForward(60_000);
  await expect(preset).not.toHaveText(before!);
  await preset.click();
  await timer.click();
  const arc = dialog.locator('.timer-sky [stroke-dashoffset]');
  await expect(arc).toBeVisible();
  await page.clock.fastForward(450_000);
  const remaining = Number(await arc.getAttribute('stroke-dashoffset'));
  expect(remaining).toBeCloseTo(.5, 1);
  await expect(dialog.getByRole('button', { name: 'Done' })).toBeInViewport({ ratio: 1 });
});
