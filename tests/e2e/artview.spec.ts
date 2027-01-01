import { expect, test } from '@playwright/test';

test.use({ reducedMotion: 'reduce', viewport: { width: 320, height: 568 } });

test.beforeEach(async ({ page }) => {
  await page.clock.install();
  await page.addInitScript(() => localStorage.setItem('drift-cookie-ack', '1'));
  await page.goto('./');
});

test('a painting fills Drift mode and the first tap only reveals the controls', async ({ page }) => {
  await page.locator('.feature-play').click();
  await page.locator('.expand-art').click();
  const mode = page.getByRole('dialog', { name: 'Drift mode' });
  const hide = mode.getByRole('button', { name: 'Hide clock' });
  const wake = mode.getByRole('button', { name: 'Show controls' });
  await hide.tap();
  await expect(wake).toBeFocused();
  await expect(mode.locator('.drift-clock')).toBeHidden();
  await expect(mode.locator('.drift-meta')).toBeHidden();
  await expect(mode.locator('.drift-controls')).toBeHidden();
  await expect(mode.locator('.drift-sky')).toHaveCSS('opacity', '1');
  await expect(mode.locator('.drift-art')).toHaveCSS('height', '568px');

  await wake.tap();
  const show = mode.getByRole('button', { name: 'Show clock' });
  await expect(show).toBeFocused();
  await page.setViewportSize({ width: 568, height: 320 });
  const stop = (await mode.getByRole('button', { name: 'Stop the mix' }).boundingBox())!;
  await page.clock.fastForward(6000);
  await expect(wake).toBeFocused();
  await page.touchscreen.tap(stop.x + stop.width / 2, stop.y + stop.height / 2);
  await expect(mode.getByRole('button', { name: 'Pause' })).toBeVisible();
  await show.tap();
  await expect(mode.locator('.drift-clock')).toBeVisible();
  await expect(mode.locator('.drift-meta')).toBeVisible();
});

test('a hidden clock respects brightness and can be restored with the keyboard', async ({ page }) => {
  await page.evaluate(() => { document.documentElement.dir = 'rtl'; });
  const trigger = page.locator('.expand-art');
  await trigger.click();
  const mode = page.getByRole('dialog', { name: 'Drift mode' });
  const hide = mode.getByRole('button', { name: 'Hide clock' });
  await mode.getByRole('button', { name: 'Dim artwork' }).click();
  await hide.press('Enter');
  await expect(mode.locator('.drift-sky')).toHaveCSS('opacity', '0.17');
  await page.keyboard.press('Space');
  await expect(mode.getByRole('button', { name: 'Show clock' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(hide).toBeFocused();
  await hide.click();
  await page.keyboard.press('Tab');
  await mode.getByRole('button', { name: 'Dark clock' }).click();
  await expect(mode.locator('.drift-clock')).toBeVisible();
  await expect(mode.locator('.drift-sky')).toHaveCSS('opacity', '0');
  await mode.getByRole('button', { name: 'Full artwork' }).click();
  await hide.click();
  await page.keyboard.press('Escape');
  await expect(trigger).toBeFocused();
  await trigger.click();
  await expect(mode.locator('.drift-clock')).toBeVisible();
});

test('aurora light follows the different crops and stops when the painting is hidden', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const sky = page.locator('.painted-light .ribbon').nth(1);
  await page.locator('.feature-play').click();
  await expect(sky).toHaveCSS('background-image', /northern-lights-phone/);
  await expect(sky).toHaveCSS('animation-name', 'aurora-light');
  await expect(page.locator('.atmosphere[data-effect="stars"] i')).toHaveCount(12);
  await page.locator('.expand-art').click();
  await expect(sky).toHaveCSS('background-image', /northern-lights-bedside/);

  // The clock leaves extra room above the picture. The art-only view
  // removes that space, so each light patch must follow the image itself.
  const registrationError = () => sky.evaluate(el => {
    const image = document.querySelector('.drift-sky img') as HTMLImageElement;
    const { top, height } = image.getBoundingClientRect();
    const [dx, dy] = getComputedStyle(el).backgroundPosition.split(' ').map(parseFloat);
    const rect = el.getBoundingClientRect();
    const x = image.getBoundingClientRect().left + (image.width - height)
      * parseFloat(getComputedStyle(image).objectPosition) / 100;
    return Math.max(Math.abs(rect.top + dy - top), Math.abs(rect.left + dx - x));
  });
  await expect.poll(registrationError).toBeLessThan(1);
  await page.getByRole('button', { name: 'Hide clock' }).click();
  await expect.poll(registrationError).toBeLessThan(1);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(sky).toBeHidden();
  await page.keyboard.press('Escape');
  await page.locator('.mp-play').click();
  await expect(page.locator('.painted-light')).toHaveCount(0);
});

test('the train, waterfall, fire and underwater use painted light without particle overlays', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  for (const [scene, accent] of [
    ['Night Train', 'steam'], ['Hidden Falls', 'foam'], ['Fireside', 'flame'], ['Underwater', 'shaft'],
  ]) {
    await page.getByRole('button', { name: 'Play scene ' + scene, exact: true }).click();
    await expect(page.locator('.backdrop img[data-art]')).toHaveCount(1);
    const patch = page.locator('.painted-light .' + accent).first();
    await expect(patch).toBeVisible();
    await expect.poll(() => patch.evaluate(el => {
      const image = document.querySelector('.backdrop img[data-art]') as HTMLImageElement;
      return getComputedStyle(el).backgroundImage.includes(image.currentSrc);
    })).toBe(true);
    await expect(page.locator('.atmosphere .particles')).toHaveCount(0);
  }
});

test('the fire and reflected light brighten slowly', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.getByRole('button', { name: 'Play scene Fireside' }).click();
  const patches = page.locator('.painted-light :is(.flame, .firelight)');
  await expect(patches.first()).toBeVisible();
  // Several pulses can occur inside a long animation. Measure the time
  // between changes of direction, including the shortest rise or fall.
  const steps = await patches.evaluateAll(nodes => nodes.flatMap(node => {
    const effect = node.getAnimations().find(a => a instanceof CSSAnimation
      && a.animationName === 'hearth-light')!.effect as KeyframeEffect;
    const keys = effect.getKeyframes();
    const duration = Number(effect.getTiming().duration);
    return keys.slice(1).map((key, i) => (key.computedOffset - keys[i].computedOffset) * duration);
  }));
  expect(Math.min(...steps)).toBeGreaterThan(800);
});
