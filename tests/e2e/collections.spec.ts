import { expect, test } from '@playwright/test';

test.use({ reducedMotion: 'reduce' });

test('a named mix keeps its scene, playback and settings through an edit and reload', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('drift-cookie-ack', '1'));
  await page.goto('./');
  await page.locator('.feature-play').click();
  const featured = page.locator('.backdrop img[data-art]');
  const id = 'builtin-moonlit-lake'; // Northern Lights
  await expect(featured).toHaveAttribute('data-art', id);
  // Adding rain would select the sound's painting without an explicit scene.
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
  await expect(dialog.getByRole('button', { name: 'Northern Lights', exact: true })).toHaveAttribute('aria-pressed','true');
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

test('empty Saved leads to the sound library without starting playback', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('./');
  const nav = page.getByRole('navigation');
  await expect(nav.getByRole('button', { name: 'Mixes' })).toHaveCount(0);
  await nav.getByRole('button', { name: 'Saved' }).click();
  const collection = page.locator('#Saved');
  await expect(collection.locator('.empty-mixes')).toContainText(/sav(e|ing).*mix/i);
  await expect(collection.getByRole('button', { name: 'Explore scenes' })).toHaveCount(0);
  const mix = collection.getByRole('button', { name: 'Mix sounds' });
  await expect(mix).toBeInViewport({ ratio: 1 });
  await mix.click();
  await expect(page.locator('#sounds-title')).toBeInViewport();
  await nav.getByRole('button', { name: 'Scenes' }).click();
  await expect(page.locator('.feature-play')).toBeInViewport();
  await expect(page.locator('.mini-player')).toHaveCount(0);
});

test('Saved keeps every mix and favourite in one row, ahead of Explore', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => localStorage.setItem('drift-cookie-ack', '1'));
  await page.goto('./');
  const favourites = ['Rainfall', 'Night Train', 'Hidden Falls', 'Ocean Night', 'Desert Moon', 'Snowfall'];
  for (const name of favourites) {
    await page.getByRole('button', { name: `Favourite ${name}` }).tap();
  }
  await expect(page.locator('#Saved .card-heart[aria-pressed=true]')).toHaveCount(favourites.length);
  await page.locator('[data-sound-id="rain"] .sound-card-toggle').tap();
  await page.locator('.mp-save').tap();
  await expect(page.getByRole('button', { name: 'Rain (sound)', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.locator('.preset-input').fill('Quiet rain');
  await page.locator('.preset-save-btn').tap();
  await page.locator('.sheet-close').tap();
  await page.getByRole('navigation').getByRole('button', { name: 'Saved' }).tap();
  await expect(page.locator('#Saved .mix-name')).toHaveText(['Quiet rain']);
  await expect(page.locator('#Saved .mix-card-body img')).toHaveAttribute('src', /sound-rain-sm/);
  const items = page.locator('#Saved [role=listitem]');
  await expect(items).toHaveCount(favourites.length + 1);
  await expect(items.locator('.scene-name')).toHaveText(['Quiet rain', ...favourites.reverse()]);
  expect(await items.evaluateAll(cards => new Set(cards.map(card => card.getBoundingClientRect().top)).size)).toBe(1);
  await expect(page.locator('#scenes .scene-name').filter({ hasText: /Rainfall|Snowfall/ })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Mixes', exact: true })).toHaveCount(0);
  const player = page.locator('.mini-player');
  await expect(player).toHaveCSS('position', 'fixed');
  await expect(player.locator('img')).toHaveCount(0);
  await expect(player.locator('.mp-title')).toHaveText('Quiet rain');
  const card = page.getByRole('button', { name: 'Pause mix Quiet rain' });
  await expect(card).toBeInViewport({ ratio: 1 });
  await expect(page.locator('#scene-heading')).toBeInViewport({ ratio: 1 });
  expect((await page.locator('#scene-heading').boundingBox())!.y).toBeGreaterThan((await card.boundingBox())!.y);
  await card.tap();
  await expect(player.locator('.mp-play')).toHaveAccessibleName('Play');
  await expect(player).toHaveCSS('position', 'static');
  await expect(page.locator('#Saved .scene-name').nth(1)).toHaveText('Snowfall');
});

test('the player docks before its ring clips under a padded header', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => localStorage.setItem('drift-cookie-ack', '1'));
  await page.goto('./');
  await page.locator('.feature-play').tap();
  const player = page.locator('.mini-player');
  await expect(player).toHaveCSS('position', 'static');
  await page.addStyleTag({ content: 'header { padding-top: 28px }' });
  await page.evaluate(() => document.fonts.ready);
  const moveToGap = (gap: number) => page.locator('.app').evaluate((root, distance) => {
    const top = root.querySelector('.feature-controls')!.getBoundingClientRect().top;
    const edge = root.querySelector('header')!.getBoundingClientRect().bottom;
    root.scrollTop += top - edge - distance;
  }, gap);
  await moveToGap(2); // the ring extends five pixels above the play button
  await expect(player).toHaveCSS('position', 'fixed');
  await expect(player).toBeInViewport({ ratio: 1 });
  await moveToGap(40);
  await expect(player).toHaveCSS('position', 'static');
  await expect(player.locator('.mp-play')).toHaveAccessibleName('Pause');
});

test('all paintings work offline when saving and editing a mix on a small phone', async ({ page, context }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.addInitScript(() => localStorage.setItem('drift-cookie-ack', '1'));
  await page.goto('./');
  await page.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated');
  await context.setOffline(true);
  await page.reload();
  await page.locator('.feature-play').click();
  await page.locator('.mp-save').click();
  const picker = page.getByRole('group', { name: 'Cover artwork' });
  const featured = page.locator('.backdrop img[data-art]');
  await expect(picker.getByRole('button')).toHaveCount(56);
  const covers = picker.getByRole('group', { name: 'Mix covers' }).getByRole('button');
  await expect(covers).toHaveCount(9);
  const soundCovers = picker.getByRole('group', { name: 'Sound covers' }).getByRole('button');
  await expect(soundCovers).toHaveCount(26);
  const images = picker.locator('img');
  await expect(images).toHaveCount(56);
  const uniqueCovers = await images.evaluateAll(async elements => {
    await Promise.all(elements.map(img => img.decode()));
    return new Set(elements.map(img => img.currentSrc)).size;
  });
  expect(uniqueCovers).toBe(56);
  const windmill = picker.getByRole('button', { name: 'Windmill' });
  const glasshouse = picker.getByRole('button', { name: 'Glasshouse' });
  await page.locator('.preset-input').fill('After midnight');
  await windmill.click();
  await expect(windmill).toHaveAttribute('aria-pressed', 'true');
  await windmill.press('ArrowRight');
  await expect(glasshouse).toBeFocused();
  await expect(glasshouse).toHaveAttribute('aria-pressed', 'true');
  await glasshouse.press('ArrowDown');
  const mill = picker.getByRole('button', { name: 'Autumn Mill' });
  await expect(mill).toBeFocused();
  await mill.press('End');
  await expect(picker.getByRole('button', { name: 'Ocean Night (alternate)' })).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(soundCovers.last()).toBeFocused();
  await expect(page.locator('.sheet-art')).toHaveAttribute('src', /sound-pencil-phone/);
  await page.keyboard.press('ArrowUp');
  await expect(picker.getByRole('button', { name: 'Tumble Dryer (sound)' })).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(picker.getByRole('button', { name: 'Pencil Writing (sound)' })).toBeFocused();
  await expect(picker.locator('button[tabindex="0"]')).toHaveCount(1);
  await page.keyboard.press('Home');
  await expect(windmill).toBeFocused();
  await windmill.press('ArrowDown');
  await expect(picker.getByRole('button', { name: 'Lamplight' })).toBeFocused();
  await expect(page.locator('.sheet-art')).toHaveAttribute('src', /cover-library-phone/);
  await expect(featured).toHaveAttribute('data-art', 'builtin-moonlit-lake');
  await expect(page.locator('.preset-save-btn')).toBeInViewport();
  await page.locator('.preset-save-btn').click();
  await page.locator('.sheet-close').click();
  await expect(featured).toHaveAttribute('data-art', 'cover-library');

  await page.getByRole('navigation').getByRole('button', { name: 'Saved' }).click();
  await page.getByRole('button', { name: 'Edit mix After midnight' }).click();
  await expect(picker.getByRole('button', { name: 'Lamplight' })).toHaveAttribute('aria-pressed', 'true');
  await picker.getByRole('button', { name: 'Stone Arches' }).click();
  await picker.getByRole('button', { name: 'Blue Lagoon' }).click();
  await picker.getByRole('button', { name: 'Ice Cavern' }).click();
  await expect(page.locator('.mix-edit h3 img')).toHaveAttribute('src', /cover-ice/);
  await picker.getByRole('button', { name: 'Courtyard' }).click();
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(featured).toHaveAttribute('data-art', 'cover-courtyard');
  await expect(page.locator('.mp-play')).toHaveAccessibleName('Pause');
  await page.reload();
  await expect(featured).toHaveAttribute('data-art', 'cover-courtyard');
  await expect(page.locator('.mix-name')).toHaveText('After midnight');
  await expect(page.locator('.mp-play')).toHaveAccessibleName('Play');
});

test('scene artwork preferences survive a reload and stay independent of saved covers', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('drift-cookie-ack', '1'));
  await page.goto('./');
  await page.locator('.feature-play').click();
  const featured = page.locator('.backdrop img[data-art]');
  const switchArt = page.getByRole('button', { name: 'Change artwork for Northern Lights' });
  const close = page.locator('.sheet-close');
  await page.locator('.mp-body').click();
  const layers = page.locator('.sheet .layer-row input');
  // The mixer loads on demand. Capture all three Northern Lights levels
  // before switching the painting, even on a cold first open.
  await expect(layers).toHaveCount(3);
  const before = await layers.evaluateAll(nodes => nodes.map(input => input.value));
  await switchArt.click();
  await expect(featured).toHaveAttribute('data-art', 'alt-northern-lights');
  expect(await layers.evaluateAll(nodes => nodes.map(input => input.value))).toEqual(before);
  await expect(page.locator('.sheet-play')).toHaveAccessibleName('Pause');
  await close.click();
  await page.reload();
  await expect(featured).toHaveAttribute('data-art', 'alt-northern-lights');
  await page.locator('.mp-save').click();
  const alternate = page.getByRole('button', { name: 'Northern Lights (alternate)' });
  await expect(alternate).toHaveAttribute('aria-pressed', 'true');
  await page.locator('.preset-input').fill('Aurora');
  await page.locator('.preset-save-btn').click();
  await close.click();
  await page.getByRole('button', { name: 'Play scene Northern Lights' }).click();
  await page.locator('.mp-body').click();
  await switchArt.click();
  await expect(featured).toHaveAttribute('data-art', 'builtin-moonlit-lake');
  await close.click();
  await page.getByRole('button', { name: 'Play mix Aurora' }).click();
  await expect(featured).toHaveAttribute('data-art', 'alt-northern-lights');
});
