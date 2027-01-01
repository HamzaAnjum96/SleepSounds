import { expect, test, type Page } from '@playwright/test';

type Remote = Window & {
  mediaAction: (action: MediaSessionAction) => void;
};

test.use({ reducedMotion: 'reduce' });

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('drift-cookie-ack', '1');
    // Record the real browser handlers so the test can press a headset key.
    const session = navigator.mediaSession;
    const handlers = new Map<MediaSessionAction, MediaSessionActionHandler>();
    const register = session.setActionHandler.bind(session);
    session.setActionHandler = (name, handler) => {
      register(name, handler);
      if (handler) handlers.set(name, handler);
      else handlers.delete(name);
    };
    (window as Remote).mediaAction = action => handlers.get(action)?.({ action });
  });
});

function remote(page: Page, action: MediaSessionAction) {
  return page.evaluate(action => (window as Remote).mediaAction(action), action);
}

function playing(page: Page) {
  return page.evaluate(() => {
    const { metadata, playbackState } = navigator.mediaSession;
    return [metadata?.title ?? '', playbackState, metadata?.artwork[0]?.src ?? ''];
  });
}

function subtitle(page: Page) {
  return page.evaluate(() => navigator.mediaSession.metadata?.artist);
}

test('media controls show the painting, retain level and timer, and release on stop', async ({ page }) => {
  await page.goto('./');
  await expect.poll(() => playing(page)).toEqual(['', 'none', '']);
  await page.locator('.feature-play').click();
  await expect.poll(() => playing(page)).toEqual([
    'Northern Lights', 'playing', expect.stringMatching(/\/northern-lights-album-[\w-]{8}\.webp$/),
  ]);
  expect(await subtitle(page)).toBe('Soft waves · Pines · Night breeze');
  await page.locator('.mp-body').click();
  const master = page.locator('.sheet-master input');
  await master.press('ArrowLeft');
  await page.locator('.timer-btn', { hasText: /^15m$/ }).click();
  await page.locator('.sheet-close').click();
  await remote(page, 'nexttrack');
  await expect.poll(() => playing(page)).toEqual(['Starfall', 'playing', expect.stringMatching(/\/starfall-album-[\w-]{8}\.webp$/)]);
  await remote(page, 'pause');
  await expect(page.locator('.mp-play')).toHaveAccessibleName('Play');
  await remote(page, 'previoustrack');
  await expect.poll(() => playing(page)).toEqual(['Northern Lights', 'paused', expect.any(String)]);
  await page.locator('.mp-body').click();
  await expect(master).toHaveValue('0.74');
  await expect(page.locator('.sheet-value.warm')).toBeVisible();
  await page.locator('.sheet-close').click();
  await remote(page, 'play');
  await expect(page.locator('.mp-play')).toHaveAccessibleName('Pause');
  await remote(page, 'stop');
  await expect.poll(() => playing(page)).toEqual(['', 'none', '']);
  await remote(page, 'nexttrack');
  await expect(page.locator('.mini-player')).toBeHidden();
});

test('an unsaved layer returns intact and a saved mix uses its own name and cover', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('sleep-mixer-presets-v2', JSON.stringify([
      { name: 'Evening', id: 'evening', artworkId: 'cover-library', state: { rain: { enabled: true, volume: .38 } } },
    ]));
  });
  await page.goto('./');
  const rain = page.locator('[data-sound-id="rain"]');
  await rain.locator('.sound-card-toggle').click();
  await rain.locator('input').press('ArrowLeft');
  const volume = await rain.locator('input').inputValue();
  await expect.poll(() => playing(page)).toEqual(['Rain', 'playing', expect.stringMatching(/\/sound-rain-album-[\w-]{8}\.webp$/)]);
  await remote(page, 'previoustrack');
  await expect.poll(() => playing(page)).toEqual(['Evening', 'playing', expect.stringMatching(/\/cover-library-album-[\w-]{8}\.webp$/)]);
  expect(await subtitle(page)).toBe('Rain');
  await expect(rain.locator('input')).toHaveValue('0.38');
  await remote(page, 'nexttrack');
  await expect.poll(() => playing(page)).toEqual(['Rain', 'playing', expect.stringMatching(/\/sound-rain-album-[\w-]{8}\.webp$/)]);
  await expect(rain.locator('input')).toHaveValue(volume);
  expect(await subtitle(page)).toBe('Starlight');
});

test('Snowfall fills compact media artwork without white or transparent bands', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Play scene Snowfall', exact: true }).click();
  await expect.poll(async () => (await playing(page))[0]).toBe('Snowfall');
  const cover = await page.evaluate(async () => {
    const { src, sizes } = navigator.mediaSession.metadata!.artwork[0];
    const image = new Image();
    image.src = src;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 48;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(image, 0, 0, 48, 48);
    // Sample the poles of a round icon where letterboxing is most visible.
    const painted = [0, 47].every(y => {
      const [r, g, b, a] = ctx.getImageData(24, y, 1, 1).data;
      return a === 255 && Math.min(r, g, b) < 245;
    });
    return { sizes, width: image.naturalWidth, height: image.naturalHeight, painted };
  });
  expect(cover).toEqual({ sizes: '512x512', width: 512, height: 512, painted: true });
});
