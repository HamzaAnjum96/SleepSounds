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

test('Starfall keeps the stars off the observatory and fixed to the sky through rotation', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.getByRole('button', { name: 'Play scene Starfall' }).click();
  await page.locator('.expand-art').click();
  const sky = page.locator('.drift-sky .atmosphere[data-effect="stars"][data-visible]');
  // Project the rendered centres back into the 1536 × 1024 painting.
  // The 839 px portrait image starts 564 pixels into the original landscape.
  const positions = () => sky.evaluate(el => {
    const img = el.closest('.drift-sky')!.querySelector('img')!;
    const rect = img.getBoundingClientRect();
    const [x, y] = getComputedStyle(img).objectPosition.split(' ').map(parseFloat);
    const scale = Math.max(rect.width / img.naturalWidth, rect.height / img.naturalHeight);
    const left = rect.left + (rect.width - img.naturalWidth * scale) * x / 100;
    const top = rect.top + (rect.height - img.naturalHeight * scale) * y / 100;
    const crop = img.naturalWidth === 839 ? 564 : 0;
    const project = (x: number, y: number) => [crop + (x - left) / scale, (y - top) / scale];
    const stars = Array.from(el.querySelectorAll('i'), star => {
      const box = star.getBoundingClientRect();
      return project(box.left + box.width / 2, box.top + box.height / 2);
    });
    const path = el.querySelector<SVGPathElement>('.meteor path');
    const tip = path?.getPointAtLength(path.getTotalLength()).matrixTransform(path.getScreenCTM()!);
    return tip ? [project(tip.x, tip.y), ...stars] : stars;
  });
  await expect(sky.locator('i').first()).toBeVisible();
  const portrait = await positions();
  expect(portrait.filter(([x, y]) => x > 940 && x < 1240 && y > 220)).toEqual([]);
  // The bright tip of the meteor in the painting is at (955, 190).
  expect(Math.hypot(portrait[0][0] - 955, portrait[0][1] - 190)).toBeLessThan(3);
  // At the brightest point, the head should be partway along the stroke.
  // Mixing unitless and calculated offsets made the meteor jump to the end.
  const offset = await sky.locator('.meteor path:last-child').evaluate(head => {
    const animation = head.getAnimations()[0];
    const { duration, delay } = animation.effect!.getComputedTiming();
    animation.pause();
    animation.currentTime = delay + Number(duration) * .014;
    return parseFloat(getComputedStyle(head).strokeDashoffset);
  });
  expect(offset).toBeCloseTo(-.24, 2);

  await page.setViewportSize({ width: 844, height: 390 });
  await expect.poll(() => page.locator('.drift-art').evaluate(img => (img as HTMLImageElement).naturalWidth)).toBe(1536);
  await expect.poll(async () => {
    const wide = await positions();
    if (wide.length !== portrait.length) return Infinity;
    return Math.max(...wide.map(([x, y], i) => Math.hypot(x - portrait[i][0], y - portrait[i][1])));
  }).toBeLessThan(2);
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

test('rain follows the painted streaks when switching covers and opening Drift', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.getByRole('button', { name: 'Play scene Rainfall', exact: true }).click();
  const streak = page.locator('.atmosphere[data-effect="rain"][data-visible] i').first();
  const travel = async (scene: string) => {
    await expect(page.locator('.atmosphere[data-visible]')).toHaveAttribute('data-scene', scene);
    await expect(streak).toBeVisible();
    return streak.evaluate(el => {
      // Sample the actual transforms at two points, independent of frame rate.
      const animation = el.getAnimations()[0];
      animation.pause();
      const timing = animation.effect!.getTiming();
      const at = (progress: number) => {
        animation.currentTime = Number(timing.delay) + progress * Number(timing.duration);
        return new DOMMatrix(getComputedStyle(el).transform);
      };
      const start = at(.2), end = at(.8);
      return { x: end.e - start.e, y: end.f - start.f, tilt: start.b };
    });
  };

  const pavilion = await travel('builtin-rainfall');
  expect(pavilion.x).toBe(0);
  expect(pavilion.y).toBeGreaterThan(0);
  expect(pavilion.tilt).toBe(0);
  await page.locator('.expand-art').click();
  expect(await travel('builtin-rainfall')).toEqual(pavilion);
  await page.keyboard.press('Escape');
  await page.locator('.mp-body').click();
  await page.getByRole('button', { name: 'Change artwork for Rainfall' }).click();
  await page.locator('.sheet-close').click();
  const maple = await travel('alt-rainfall');
  expect(maple.x).toBeLessThan(0);
  expect(maple.y).toBeGreaterThan(0);
  expect(maple.tilt).toBeGreaterThan(0);
});

test('sound tiles have distinct still paintings and the lead sound supplies its cover', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const cards = page.locator('.sound-card');
  await expect(cards.first()).toBeVisible();
  const images = cards.locator('img.card-landscape[alt=""]');
  const sources = await images.evaluateAll(nodes => nodes.map(img => img.getAttribute('src')));
  expect(new Set(sources).size).toBe(await cards.count());
  const ids = await cards.evaluateAll(nodes => nodes.map(card => card.getAttribute('data-sound-id')));
  for (const [index, id] of ids.entries()) expect(sources[index]).toContain(`/sound-${id}-sm-`);

  const white = page.locator('[data-sound-id="white-noise"]');
  await white.locator('.sound-card-toggle').click();
  await expect(white).toHaveClass(/playing/);
  await expect(white.locator('.card-loader')).toHaveCount(0);
  const backdrop = page.locator('.backdrop img[data-art]');
  await expect(backdrop).toHaveAttribute('data-art', 'cover-sound-white-noise');
  await expect.poll(() => backdrop.evaluate((img: HTMLImageElement) => img.currentSrc)).toContain('/sound-white-noise-phone-');
  await expect(white.getByRole('slider')).toBeVisible();
  expect(await white.evaluate(tile => tile.getAnimations({ subtree: true }).some(
    a => a.effect?.getTiming().iterations === Infinity,
  ))).toBe(false);
});
