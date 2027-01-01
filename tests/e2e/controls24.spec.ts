import { test, expect } from '@playwright/test';

test.use({ reducedMotion: 'reduce' });

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('drift-cookie-ack', '1'));
  await page.goto('./');
});

test('keyboard reordering exposes the position and keeps the grip on screen', async ({ page }) => {
  const grip = page.getByRole('spinbutton', { name: 'Reorder Rain', exact: true });
  const cards = page.locator('.sound-card');
  await expect(grip).toBeAttached();
  const count = await cards.count();
  await grip.press('End');
  await expect(grip).toBeFocused();
  await expect(grip).toHaveAttribute('aria-valuetext', `Position ${count} of ${count}`);
  await expect(grip).toBeInViewport({ ratio: 1 });
  await page.keyboard.press('Home');
  await expect(grip).toHaveAttribute('aria-valuenow', '1');
  await expect(grip).toBeInViewport({ ratio: 1 });
  await expect(grip).toHaveCSS('opacity', '1');
  await page.keyboard.press('ArrowUp');
  await expect(grip).toHaveAttribute('aria-valuenow', '2');
});

test('playing from the editor keeps focus in the presets, and Escape returns to Edit', async ({ page }) => {
  const edit = page.getByRole('button', { name: 'Edit Rain', exact: true });
  await edit.press('Enter');
  const editor = page.getByRole('group', { name: 'Rain editor' });
  await expect(editor).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(editor.getByRole('button', { name: /Play rain/ })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(editor.getByRole('button', { name: 'Steady' })).toBeFocused();
  await editor.getByRole('button', { name: 'Fine-tune' }).press('Enter');
  const intensity = editor.getByRole('slider', { name: 'intensity' });
  await intensity.press('End');
  await expect(intensity).toHaveAttribute('aria-valuetext', '100%');
  await page.keyboard.press('Escape');
  await expect(edit).toBeFocused();
  await expect(edit).toHaveAttribute('aria-expanded', 'false');
});

test('removing layers by keyboard lands on a remaining volume or Undo', async ({ page }) => {
  await page.locator('[data-sound-id="rain"] .sound-card-toggle').press('Enter');
  await page.locator('[data-sound-id="fire"] .sound-card-toggle').press('Enter');
  await page.locator('.mp-body').press('Enter');
  const sheet = page.getByRole('dialog', { name: 'Now playing' });
  await sheet.getByRole('button', { name: 'Remove Rain' }).press('Enter');
  const fire = sheet.getByRole('slider', { name: 'Fire volume' });
  await expect(fire).toBeFocused();
  await fire.press('Home');
  await expect(fire).toHaveAttribute('aria-valuetext', '0%');
  await sheet.getByRole('button', { name: 'Remove Fire' }).press('Enter');
  await expect(sheet).toBeHidden();
  await expect(page.locator('.toast-action')).toBeFocused();
});

test('turning off a timer in the mixer preserves the keyboard path', async ({ page }) => {
  // Adjust mix is replaced with a player as soon as the sheet opens.
  await page.getByRole('button', { name: 'Adjust mix' }).press('Enter');
  const sheet = page.getByRole('dialog', { name: 'Now playing' });
  await sheet.getByRole('button', { name: 'Sleep timer, 15 minutes' }).press('Enter');
  await sheet.getByRole('button', { name: 'Turn the sleep timer off' }).press('Enter');
  await expect(sheet.getByRole('button', { name: 'Custom sleep timer' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.locator('.mp-body')).toBeFocused();
});
