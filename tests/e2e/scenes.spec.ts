import { test, expect } from '@playwright/test';

test.use({ contextOptions: { reducedMotion: 'reduce' } });

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('drift-cookie-ack', '1'));
  await page.goto('./');
});

test('all sixteen scenes, artwork and playback are available offline', async ({ page, context }) => {
  await page.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated');
  await context.setOffline(true);
  await page.reload();
  const expand = page.locator('.scene-expand');
  await expect(expand).toContainText('View all');
  await expand.click();
  await expect(expand).toHaveAttribute('aria-expanded', 'true');
  await expect(expand).toContainText('Show less');
  const cards = page.locator('.scene-card');
  await expect(cards).toHaveCount(16);
  await expect(cards.first()).toContainText('Starfall');
  await expect(cards.nth(1)).toContainText('Snowfall');
  await expect(cards.filter({ hasText: 'Northern Lights' })).toHaveCount(1);
  const covers = cards.locator('img');
  await expect(covers).toHaveCount(16);
  const sources = await covers.evaluateAll((images) => Promise.all(images.map(async node => {
    const image = node as HTMLImageElement;
    await image.decode();
    return image.currentSrc;
  })));
  expect(new Set(sources).size).toBe(16);
  await cards.last().click();
  await expect(page.locator('.mp-title')).toHaveText('Evening Porch');
  // A thumbnail can be precached even when the full-screen artwork is missing.
  await expect(page.locator('.backdrop img[data-art="builtin-evening-porch"]')).toBeAttached();
  const peak = () => page.evaluate(() =>
    (window as unknown as { __driftMasterPeak?: () => number }).__driftMasterPeak?.() ?? 0);
  await expect.poll(peak, { timeout: 12000 }).toBeGreaterThan(0.002);
  await expand.click();
  await expect(expand).toHaveAttribute('aria-expanded', 'false');
  await expect(expand).toContainText('View all');
  await expect(cards).toHaveCount(15);
  await expect(cards.filter({ hasText: 'Evening Porch' })).toHaveCount(0);
  await expect(cards.filter({ hasText: 'Northern Lights' })).toHaveCount(1);
});

test('a saved scene survives a reload and can be removed without starting it', async ({ page }) => {
  const heart = page.locator('.feature-like');
  await heart.click();
  await expect(heart).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await expect(heart).toHaveAttribute('aria-pressed', 'true');
  const openSaved = page.getByRole('navigation').getByRole('button', { name: 'Saved' });
  await openSaved.click();
  const saved = page.locator('#Saved');
  await expect(saved.locator('.scene-card')).toContainText('Northern Lights');
  await saved.getByRole('button', { name: 'Remove Northern Lights from saved' }).click();
  await expect(heart).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('.mini-player')).toHaveCount(0);
  await page.reload();
  await expect(heart).toHaveAttribute('aria-pressed', 'false');
  await openSaved.click();
  await expect(saved.locator('.scene-card')).toHaveCount(0);
  await expect(saved.locator('.empty-saved')).toBeVisible();
});

test('the desktop scene shelf scrolls in both directions without starting audio', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  const first = page.locator('.scene-card').first();
  await first.scrollIntoViewIfNeeded();
  await expect(first).toBeInViewport();
  const left = () => first.evaluate(el => el.getBoundingClientRect().left);
  const initial = await left();
  await page.locator('.scene-next').click();
  await expect.poll(left).toBeLessThan(initial - 50);
  await page.locator('.scene-prev').click();
  await expect.poll(left).toBeCloseTo(initial, 0);
  await expect(page.locator('.feature h2')).toHaveText('Northern Lights');
  await expect(page.locator('.sound-card.active')).toHaveCount(0);
});

test('the featured mixer can be inspected before starting playback', async ({ page }) => {
  await expect(page.locator('.feature h2')).toHaveText('Northern Lights');
  await page.locator('.feature-mix').click();
  await expect(page.locator('.sheet-title')).toHaveText('Northern Lights');
  await expect(page.locator('.sheet .layer-row')).toHaveCount(3);
  await expect(page.locator('.sheet-play')).toHaveAccessibleName('Play');
  await expect(page.locator('.sound-card.playing')).toHaveCount(0);
  await page.locator('.sheet-play').click();
  await expect(page.locator('.sheet-play')).toHaveAccessibleName('Pause', { timeout: 15_000 });
  await page.locator('.sheet-close').click();
  await expect(page.locator('.mp-title')).toHaveText('Northern Lights');
});

test('the featured mix and open controls survive resizing across mobile and desktop', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await expect(page.locator('.feature-play')).toBeInViewport();
  await page.locator('.feature-play').click();
  await expect(page.locator('.mp-title')).toHaveText('Northern Lights');
  await page.locator('.mp-body').click();
  const master = page.locator('.sheet-master input');
  await master.press('ArrowLeft');
  await expect(master).toHaveValue('0.74');
  for (const width of [393, 1280]) {
    await page.setViewportSize({ width, height: 740 });
    await expect(page.locator('.sheet-title')).toHaveText('Northern Lights');
    await expect(page.locator('.sheet .layer-row')).toHaveCount(3);
    await expect(master).toHaveValue('0.74');
  }
  await page.keyboard.press('Escape');
  await expect(page.locator('.sheet')).toBeHidden();
  await expect(page.locator('.mp-play')).toHaveAccessibleName('Pause');
});

test('large type keeps the header usable on a small phone while scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const wordmark = page.locator('.wordmark');
  await wordmark.waitFor();
  await page.evaluate(async () => {
    document.documentElement.style.fontSize = '200%';
    await document.fonts.ready;
  });
  const app = page.locator('.app');
  expect(await app.evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0);
  expect(await wordmark.evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0);
  const moon = page.locator('header .moon');
  const timer = page.locator('header .top-timer');
  const top = (await moon.boundingBox())!.y;
  await app.evaluate(el => { el.scrollTop = 400; });
  await expect.poll(() => app.evaluate(el => el.scrollTop)).toBeGreaterThan(0);
  await expect(moon).toBeInViewport({ ratio: 1 });
  expect((await moon.boundingBox())!.y).toBeCloseTo(top, 0);
  await expect(timer).toBeInViewport({ ratio: 1 });
  await timer.click();
  await expect(page.locator('.timer-dialog')).toBeVisible();
});

test('mobile navigation stays at the bottom while changing sections', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const nav = page.locator('nav');
  for (const name of ['Sounds', 'Saved', 'Scenes']) {
    await nav.getByRole('button', { name }).click();
    await expect(nav.getByRole('button', { name })).toHaveAttribute('aria-current', 'location');
    expect((await nav.boundingBox())!.y).toBeGreaterThan(730);
    await expect(page.locator('.moon')).toBeInViewport();
    if (name === 'Sounds') await expect(page.locator('#sounds-title')).toBeInViewport();
  }
});

test('add sound from a scene keeps its layers playing in the library', async ({ page }) => {
  await page.locator('.feature-play').click();
  await page.locator('.feature-mix').click();
  await page.getByRole('button', { name: 'Add sound' }).click();
  await expect(page.locator('#sounds-title')).toBeInViewport();
  await expect(page.locator('.sound-card.active')).toHaveCount(3);
  await page.locator('[data-sound-id="rain"] .sound-card-toggle').click();
  await expect(page.locator('.sound-card.active')).toHaveCount(4);
  await expect(page.locator('.mp-play')).toHaveAccessibleName('Pause');
});

test('the banner swaps between versioned wide and portrait artwork offline', async ({ page, context }) => {
  await page.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated');
  const banner = page.locator('.backdrop img[data-art]');
  await page.setViewportSize({ width: 390, height: 844 });
  const source = () => banner.evaluate(async (img: HTMLImageElement) => {
    await img.decode();
    return new URL(img.currentSrc).pathname;
  });
  await expect.poll(source).toMatch(/^\/assets\/northern-lights-phone-[\w-]+\.webp$/);
  await context.setOffline(true);
  await page.setViewportSize({ width: 1366, height: 850 });
  await expect.poll(source).toMatch(/^\/assets\/northern-lights-(?!phone-)[\w-]+\.webp$/);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(source).toMatch(/^\/assets\/northern-lights-phone-[\w-]+\.webp$/);
});

test('a gallery heart saves a second scene silently without changing playback', async ({ page }) => {
  const save = page.locator('#scenes .scene-item', { hasText: 'Rainfall' }).locator('.card-heart');
  await save.click();
  await expect(save).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#scenes .scene-name').first()).toHaveText('Rainfall');
  await expect(page.locator('.feature h2')).toHaveText('Northern Lights');
  await expect(page.locator('.mini-player')).toHaveCount(0);
  await page.locator('.feature-play').click();
  await page.getByRole('button', { name: 'Save Night Train', exact: true }).click();
  await page.getByRole('navigation').getByRole('button', { name: 'Saved' }).click();
  await expect(page.locator('#Saved .scene-name')).toHaveText(['Night Train', 'Rainfall']);
  await expect(page.locator('.mp-play')).toHaveAccessibleName('Pause');
  await expect(page.locator('.feature h2')).toHaveText('Northern Lights');
});

test('Explore puts recent hearts first and Saved never repeats the same shelf', async ({ page }) => {
  const nav = page.getByRole('navigation');
  const names = page.locator('.scene-card .scene-name');
  const explore = page.locator('#scenes .scene-name');
  await page.getByRole('button', { name: 'Save Rainfall', exact: true }).click();
  await page.getByRole('button', { name: 'Save Night Train', exact: true }).click();
  await expect(names).toHaveCount(15);
  expect(new Set(await names.allTextContents()).size).toBe(15);
  await expect(explore.filter({ hasText: 'Northern Lights' })).toHaveCount(0);
  await expect(explore.first()).toHaveText('Night Train');
  await expect(explore.nth(1)).toHaveText('Rainfall');

  await page.reload();
  await expect(explore.first()).toHaveText('Night Train');
  await expect(explore.nth(1)).toHaveText('Rainfall');
  await nav.getByRole('button', { name: 'Saved' }).click();
  await expect(names).toHaveCount(2);
  await page.getByRole('button', { name: 'Remove Night Train from saved' }).click();
  await expect(names).toHaveText(['Rainfall']);
  await nav.getByRole('button', { name: 'Scenes' }).click();
  await expect(names).toHaveCount(15);
  await expect(explore.first()).toHaveText('Rainfall');
  await expect(explore.nth(1)).toHaveText('Starfall');
  await expect(explore.filter({ hasText: 'Night Train' })).toHaveCount(1);
  await expect(page.locator('.mini-player')).toHaveCount(0);
});

test('the same transport docks below the library and returns to the banner', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('.feature-play').click();
  const player = page.locator('.mini-player');
  const position = () => player.evaluate(el => getComputedStyle(el).position);
  await expect.poll(position).toBe('static');
  await expect(player).toHaveCount(1);
  await page.getByRole('navigation').getByRole('button', { name: 'Sounds' }).click();
  await expect.poll(position).toBe('fixed');
  await expect(player).toBeInViewport({ ratio: 1 });
  await expect(player.locator('.mp-title')).toBeVisible();
  await player.locator('.mp-play').click();
  await page.getByRole('navigation').getByRole('button', { name: 'Scenes' }).click();
  await expect.poll(position).toBe('static');
  await expect(player.locator('.mp-play')).toHaveAccessibleName('Play');
});

test('preview by touch or keyboard, then play the chosen scene', async ({ page }) => {
  const banner = page.locator('.feature');
  const title = page.locator('#feature-title');
  await banner.dispatchEvent('touchstart', { touches: [{ identifier: 1, clientX: 270, clientY: 210 }] });
  await banner.dispatchEvent('touchend', { changedTouches: [{ identifier: 1, clientX: 210, clientY: 450 }] });
  await expect(title).toHaveText('Northern Lights');
  await banner.dispatchEvent('touchstart', { touches: [{ identifier: 2, clientX: 270, clientY: 210 }] });
  await banner.dispatchEvent('touchend', { changedTouches: [{ identifier: 2, clientX: 60, clientY: 220 }] });
  await expect(title).toHaveText('Starfall');
  await expect(page.locator('.backdrop img[data-art]')).toHaveAttribute('data-art', 'builtin-starfall');
  await page.getByRole('button', { name: 'Preview Desert Moon' }).press('Enter');
  await expect(title).toHaveText('Desert Moon');
  await page.locator('.feature-like').click();
  await expect(page.locator('#scenes .scene-name', { hasText: 'Desert Moon' })).toHaveCount(0);
  const nav = page.getByRole('navigation');
  await nav.getByRole('button', { name: 'Saved' }).click();
  await expect(page.locator('#Saved .scene-card')).toContainText('Desert Moon');
  await nav.getByRole('button', { name: 'Scenes' }).click();
  await expect(page.locator('.mini-player')).toHaveCount(0);
  await expect(page.locator('.sound-card.active')).toHaveCount(0);
  await page.locator('.feature-play').click();
  await expect(page.locator('.mp-title')).toHaveText('Desert Moon');
  await expect(page.locator('.scene-picker')).toHaveCount(0);
});

test('portrait play, favorite and mixer controls stay under the same finger', async ({ page }) => {
  await page.evaluate(() => document.fonts.ready);
  const centers = async (play: string) => {
    const items = [play, '.feature-like', '.feature-mix'];
    return Promise.all(items.map(async selector => {
      const box = (await page.locator(selector).boundingBox())!;
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
      return [Math.round(box.x + box.width / 2), Math.round(box.y + box.height / 2)];
    }));
  };
  for (const [width, height] of [[320, 568], [390, 844], [430, 932]]) {
    await page.setViewportSize({ width, height });
    await page.locator('.feature-play').waitFor();
    const before = await centers('.feature-play');
    await page.locator('.feature-play').tap();
    await expect(page.locator('.mp-play')).toHaveAccessibleName('Pause');
    expect(await centers('.mp-play')).toEqual(before);
    await page.locator('.mp-play').tap();
    await expect(page.locator('.mp-play')).toHaveAccessibleName('Play');
    expect(await centers('.mp-play')).toEqual(before);
    await page.locator('.mp-body').tap();
    await page.locator('.sheet-clear').tap();
    await expect(page.locator('.feature-play')).toBeVisible();
  }
});

test('scene filters change the gallery without disturbing a mix', async ({ page }) => {
  await page.locator('.feature-play').tap();
  await page.locator('.scene-expand').tap();
  const filters = page.getByRole('group', { name: 'Filter scenes' });
  const cards = page.locator('#scenes .scene-card');
  await filters.getByRole('button', { name: 'Rain' }).tap();
  await expect(cards.locator('.scene-name')).toHaveText(['Rainfall', 'Night Train', 'Distant Storm', 'Window Seat', 'Fan & Rain']);
  await filters.getByRole('button', { name: 'Water' }).tap();
  await expect(cards.locator('.scene-name')).toHaveText(['Snowfall', 'Hidden Falls', 'Ocean Night', 'Underwater', 'Northern Lights']);
  await expect(page.locator('.mp-title')).toHaveText('Northern Lights');
  await expect(page.locator('.mp-play')).toHaveAccessibleName('Pause');
  await page.locator('.scene-expand').tap();
  await expect(cards).toHaveCount(15);
  await expect(cards.filter({ hasText: 'Northern Lights' })).toHaveCount(0);
});

test('swiping to the next scene preserves volume, playback state and timer, and protects a tuned mix', async ({ page }) => {
  const banner = page.locator('.feature');
  const swipe = async () => {
    await banner.dispatchEvent('touchstart', { touches: [{ identifier: 1, clientX: 269, clientY: 194 }] });
    await banner.dispatchEvent('touchend', { changedTouches: [{ identifier: 1, clientX: 48, clientY: 201 }] });
  };
  await page.locator('.feature-play').tap();
  await page.locator('.mp-body').tap();
  const master = page.locator('.sheet-master input');
  await master.press('ArrowLeft');
  await page.locator('.timer-btn', { hasText: /^15m$/ }).tap();
  await page.locator('.sheet-close').tap();
  await swipe();
  await expect(page.locator('#feature-title')).toHaveText('Starfall');
  await expect(page.locator('.mp-play')).toHaveAccessibleName('Pause');
  await page.locator('.mp-play').tap();
  await page.getByRole('button', { name: 'Next soundscape' }).tap();
  await expect(page.locator('#feature-title')).toHaveText('Snowfall');
  await expect(page.locator('.mp-play')).toHaveAccessibleName('Play');
  await page.locator('.mp-body').tap();
  await expect(master).toHaveValue('0.74');
  await expect(page.locator('.sheet-value.warm')).toBeVisible();
  await page.locator('.layer-row input').first().press('ArrowLeft');
  await page.locator('.sheet-close').tap();
  await swipe();
  await expect(page.locator('#feature-title')).toHaveText('Snowfall');
  await expect(page.locator('.scene-skip')).toHaveCount(0);
});

test('scene effects follow playback and reduced motion', async ({ page }) => {
  const effect = page.locator('.atmosphere[data-visible]');
  await page.getByRole('button', { name: 'Preview Snowfall' }).tap();
  await expect(effect).toHaveCount(0);
  await page.locator('.feature-play').tap();
  await expect(page.locator('.backdrop [data-effect="snow"]')).toBeHidden();
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect(effect).toHaveAttribute('data-effect', 'snow');
  await page.locator('.expand-art').tap();
  await expect(page.locator('.drift-sky .atmosphere[data-visible]')).toBeVisible();
  await expect(effect).toHaveCount(1);
  await page.getByRole('button', { name: 'Dark clock' }).tap();
  await expect(effect).toHaveCount(0);
  await page.keyboard.press('Escape');
  await page.locator('.mp-play').tap();
  await expect(effect).toHaveCount(0);
});

test('scene names stay upright and window rain stays in the painting', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const title = page.locator('#feature-title');
  await expect(title).toHaveText('Northern Lights');
  await expect(title).toHaveCSS('font-style', 'normal');
  await expect(title.locator('em, i')).toHaveCount(0);
  for (const name of ['Window Seat', 'Fan & Rain']) {
    await page.getByRole('button', { name: 'Play scene ' + name, exact: true }).click();
    await expect(title).toHaveText(name);
    await expect(page.locator('.backdrop img[data-art]')).toHaveAttribute('src', /curled-up|fan-rain/);
    await expect(page.locator('.mp-play')).toHaveAccessibleName('Pause');
    await expect(page.locator('.backdrop .atmosphere')).toHaveCount(0);
    await page.locator('.expand-art').click();
    await expect(page.locator('.drift-sky')).toBeVisible();
    await expect(page.locator('.drift-sky .atmosphere')).toHaveCount(0);
    await page.keyboard.press('Escape');
  }
});

test('the beacon follows the chosen painting through rotation, Drift and reduced motion', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Play scene Ocean Night', exact: true }).click();
  const glow = page.locator('.painted-light .beacon');
  await expect(glow).toBeHidden();
  await page.emulateMedia({ reducedMotion: 'no-preference' });

  async function aligned(art: RegExp) {
    await expect(glow).toBeVisible();
    await expect(glow).toHaveCSS('background-image', art);
    await expect.poll(() => glow.evaluate(el => {
      const image = el.closest('.backdrop, .drift-sky')!.querySelector('picture img') as HTMLImageElement;
      const paint = getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      return paint.backgroundImage.includes(image.currentSrc)
        && rect.left > 0 && rect.right <= window.innerWidth + 1;
    })).toBe(true);
  }
  await aligned(/ocean-night-phone/);
  await page.locator('.mp-body').click();
  await page.getByRole('button', { name: 'Change artwork for Ocean Night' }).click();
  await page.locator('.sheet-close').click();
  await aligned(/alt-ocean-night-phone/);
  await page.setViewportSize({ width: 1366, height: 850 });
  await aligned(/alt-ocean-night-(?!phone)/);
  await page.locator('.expand-art').click();
  await expect(page.locator('.drift-sky .painted-light .beacon')).toBeVisible();
  await page.getByRole('button', { name: 'Dark clock' }).click();
  await expect(glow).toHaveCount(0);
  await page.keyboard.press('Escape');
  await page.locator('.mp-play').click();
  await expect(glow).toHaveCount(0);
});
