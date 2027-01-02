import { test, expect } from '@playwright/test';

test.use({ reducedMotion: 'reduce' });
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('drift-cookie-ack', '1'));
  await page.goto('./');
});

// Sounds play live where they can and from a loop where they can't. Starting,
// pausing and fading take a different route in each, so these run on both.
for (const playback of ['live', 'fallback']) test.describe(playback, () => {
  test.beforeEach(async ({ page }) => {
    if (playback === 'live') return;
    await page.evaluate(() => Object.defineProperty(AudioContext.prototype, 'audioWorklet', { get: () => undefined }));
  });

  test('adding to a paused mix actually resumes the original layer', async ({ page }) => {
    // Remove the added sound and listen to the bus. The original card
    // animated as playing even when the element itself was still paused.
    const peak = () => page.evaluate(() =>
      (window as unknown as { __driftMasterPeak?: () => number }).__driftMasterPeak?.() ?? 0);
    await page.locator('[data-sound-id="fan"] .sound-card-toggle').click();
    await expect.poll(peak, { timeout: 8000 }).toBeGreaterThan(0.002);
    await page.locator('.mp-play').click();
    await expect(page.locator('.mp-play')).toHaveAccessibleName('Play');
    const rain = page.locator('[data-sound-id="rain"] .sound-card-toggle');
    await rain.click();
    await expect(page.locator('.mp-play')).toHaveAccessibleName('Pause');
    await rain.click();
    await page.waitForTimeout(1400);
    await expect.poll(peak).toBeGreaterThan(0.002);
  });

  test('zeroing a layer during startup keeps it silent through its fade', async ({ page }) => {
    const fan = page.locator('[data-sound-id="fan"]');
    const peak = () => page.evaluate(() =>
      (window as unknown as { __driftMasterPeak?: () => number }).__driftMasterPeak?.() ?? 0);
    await fan.locator('.sound-card-toggle').click();
    const slider = fan.locator('input');
    await slider.press('Home');
    await expect(slider).toHaveValue('0');
    await expect(fan).toHaveClass(/playing/);
    await page.waitForTimeout(1800);
    expect(await peak()).toBeLessThan(0.002);
    await slider.press('End');
    await expect.poll(peak).toBeGreaterThan(0.01);
  });
});

test('a last-second change survives leaving the app before the debounce', async ({ page }) => {
  await page.getByRole('button', { name: 'Play scene Rainfall' }).click();
  await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('drift-last-session') ?? '{}').state?.rain.enabled)).toBe(true);
});

test('turning down a scene and retuning it is reflected in a saved mix', async ({ page }) => {
  await page.getByRole('button', { name: 'Play scene Rainfall' }).click();
  const rain = page.locator('[data-sound-id="rain"]');
  await rain.locator('.card-editor-icon').click();
  await page.locator('.sb-variant', { hasText: 'Downpour' }).click();
  await rain.locator('input').press('ArrowLeft');
  await page.locator('.mp-save').click();
  await page.locator('.preset-input').fill('storm');
  await page.locator('.preset-save-btn').click();
  await page.reload();
  await page.locator('.mix-card-body').click();
  await rain.locator('.card-editor-icon').click();
  await expect(page.locator('.sb-variant.active')).toHaveText(/Downpour/);
  await expect(rain.locator('input')).toHaveValue('0.61');
});

test('inactive sliders stay out of the keyboard path', async ({ page }) => {
  const rain = page.locator('[data-sound-id="rain"]');
  await rain.locator('.sound-card-toggle').focus();
  await page.keyboard.press('Tab');
  await expect(rain.locator('.card-editor-icon')).toBeFocused();
});

test('undoing a stopped paused mix leaves it paused', async ({ page }) => {
  await page.locator('.scene-card').first().click();
  await page.locator('.mp-play').click();
  await page.locator('.mp-body').click();
  await page.locator('.sheet-clear').click();
  await page.locator('.toast-action').click();
  await expect(page.locator('.mp-play')).toHaveAccessibleName('Play');
  await expect(page.locator('.sound-card.playing')).toHaveCount(0);
});

test('a scene, a resumed night and an older saved mix use the same gentle starting levels', async ({ page }) => {
  const volume = (id: string) => page.locator(`[data-sound-id="${id}"] input`);
  const fan = page.locator('[data-sound-id="fan"] .sound-card-toggle');
  await expect(volume('fan')).toHaveValue('0.06');
  await page.getByRole('button', { name: 'Play scene Rainfall' }).click();
  await expect(volume('rain')).toHaveValue('0.62');
  await fan.click();
  await expect(volume('fan')).toHaveValue('0.06');
  await volume('fan').press('ArrowRight');
  await page.evaluate(() => {
    localStorage.setItem('sleep-mixer-presets-v2', JSON.stringify([{
      id: 'first', name: 'First night', state: {
        fan: { enabled: false, volume: .5 },
        airplane: { enabled: true, volume: .22 },
      },
    }]));
  });
  await page.reload();
  await expect(volume('fan')).toHaveValue('0.07');
  await expect(volume('airplane')).toHaveValue('0.06');
  await page.locator('.mix-card-body').click();
  await expect(volume('airplane')).toHaveValue('0.22');
  await fan.click();
  await expect(volume('fan')).toHaveValue('0.06');
});
