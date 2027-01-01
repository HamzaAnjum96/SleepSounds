import { expect, test } from '@playwright/test';

test.use({ reducedMotion: 'reduce' });

test('a named mix keeps its scene, playback and settings through an edit and reload', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('drift-cookie-ack', '1'));
  await page.goto('./');
  await page.locator('.feature-play').click();
  const featured = page.locator('.backdrop img[data-art]');
  const id = 'builtin-moonlit-lake'; // Northern Lights
  await expect(featured).toHaveAttribute('data-art', id);
  // Adding rain would select Rainfall as the lead artwork without an explicit scene.
  await page.locator('[data-sound-id="rain"] .sound-card-toggle').click();
  await page.locator('[data-sound-id="rain"] input').press('ArrowLeft');
  await expect(featured).toHaveAttribute('data-art', id);
  await page.locator('.mp-save').click();
  await page.locator('.preset-input').fill('North');
  await page.locator('.preset-save-btn').click();
  await page.locator('.sheet-close').click();
  await expect(page.locator('.sheet')).toBeHidden();
  await page.getByRole('navigation').getByRole('button', { name: 'Saved' }).click();

  const readMix = () => page.evaluate(() => JSON.parse(localStorage.getItem('sleep-mixer-presets-v2')!)[0]);
  const before = await readMix();
  expect(before.artworkId).toBe(id);
  expect(before.state.rain.enabled).toBe(true);
  const rename = page.getByRole('button', { name: 'Edit mix North' });
  const dialog = page.getByRole('dialog', { name: 'Edit mix' });
  const input = dialog.getByRole('textbox', { name: 'Mix name' });
  await rename.focus();
  await rename.press('Enter');
  await expect(input).toBeFocused();
  await expect(input).toHaveValue('North');
  await input.fill('   ');
  await dialog.getByRole('button', { name: 'Night Train' }).click();
  await expect(dialog.getByRole('button', { name: 'Save changes' })).toBeDisabled();
  await input.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(rename).toBeFocused();
  expect(await readMix()).toEqual(before);

  await rename.click();
  await expect(input).toHaveValue('North');
  await input.fill('  Winter night  ');
  await input.press('Enter');
  await expect(dialog).toBeHidden();
  await expect(page.locator('.mix-name')).toHaveText('Winter night');
  await expect(page.locator('.mp-play')).toHaveAccessibleName('Pause');
  expect(await readMix()).toEqual({ ...before, name: 'Winter night' });
  await page.getByRole('button', { name: 'Edit mix Winter night' }).click();
  await expect(dialog.getByRole('button', { name: 'Northern Lights' })).toHaveAttribute('aria-pressed','true');
  await dialog.getByRole('button', { name: 'Desert Moon' }).click();
  await dialog.getByRole('button', { name: 'Save changes' }).click();
  const selectedCover = 'builtin-desert-moon';
  await expect(featured).toHaveAttribute('data-art', selectedCover);
  await expect(page.locator('.mp-play')).toHaveAccessibleName('Pause');
  expect(await readMix()).toEqual({ ...before, name: 'Winter night', artworkId: selectedCover });
  await page.reload();
  await expect(page.locator('.mix-name')).toHaveText('Winter night');
  await expect(page.locator('.mp-play')).toHaveAccessibleName('Play');
  await expect(featured).toHaveAttribute('data-art', selectedCover);
  await expect.poll(() => page.locator('.mix-card-body img').evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  await page.getByRole('button', { name: 'Play scene Rainfall' }).click();
  await expect(featured).toHaveAttribute('data-art', 'builtin-rainfall');
  await page.getByRole('button', { name: 'Play mix Winter night' }).click();
  await expect(featured).toHaveAttribute('data-art', selectedCover);
  await expect(page.locator('[data-sound-id="rain"] input')).toHaveValue(String(before.state.rain.volume));
});

test('empty Saved lets listeners browse scenes or mix sounds without starting playback', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('./');
  const saved = page.getByRole('navigation').getByRole('button', { name: 'Saved' });
  await saved.click();
  const collection = page.locator('#Saved');
  const explore = collection.getByRole('button', { name: 'Explore scenes' });
  const mix = collection.getByRole('button', { name: 'Mix sounds' });
  await expect(explore).toBeInViewport({ ratio: 1 });
  await expect(mix).toBeInViewport({ ratio: 1 });
  await mix.click();
  await expect(page.locator('#sounds-title')).toBeInViewport();
  await saved.click();
  await explore.click();
  await expect(page.locator('.feature-play')).toBeInViewport();
  await expect(page.locator('.mini-player')).toHaveCount(0);
});
