import { test, expect } from '@playwright/test';

test.use({ viewport: { width: 390, height: 844 } });

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('drift-cookie-ack', '1'));
  await page.goto('./');
});

test('a scene drag follows the finger, keeps controls fixed and settles after interruption', async ({ page }) => {
  const hero = page.locator('.feature');
  const control = page.locator('.feature-play');
  const origin = await control.boundingBox();
  const finger = { identifier: 1, clientX: 302, clientY: 174 };
  const end = { ...finger, clientX: 70 };
  await hero.dispatchEvent('touchstart', { touches: [finger] });
  await hero.dispatchEvent('touchmove', { touches: [end] });
  const shift = await page.locator('#feature-title').evaluate(el => new DOMMatrix(getComputedStyle(el).transform).m41);
  expect(shift).toBeLessThan(-4);
  expect(await control.boundingBox()).toEqual(origin);
  await hero.dispatchEvent('touchend', { changedTouches: [end] });
  await expect(page.locator('#feature-title')).toHaveText('Starfall');
  await page.getByRole('button', { name: 'Preview Snowfall' }).click();
  await expect(page.locator('.backdrop img[data-art]')).toHaveAttribute('data-art', 'builtin-snowfall');
  await expect(page.locator('.backdrop')).toHaveCount(1);
  await expect(hero).not.toHaveAttribute('data-sliding');
});

test('reduced motion keeps a swipe functional without tracking the finger', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const hero = page.locator('.feature');
  const start = { identifier: 2, clientX: 270, clientY: 168 };
  const end = { ...start, clientX: 115 };
  await hero.dispatchEvent('touchstart', { touches: [start] });
  await hero.dispatchEvent('touchmove', { touches: [end] });
  await expect(hero).not.toHaveAttribute('data-sliding');
  await hero.dispatchEvent('touchend', { changedTouches: [end] });
  await expect(page.locator('.backdrop img[data-art]')).toHaveAttribute('data-art', 'builtin-starfall');
  await expect(page.locator('.backdrop')).toHaveCount(1);
  expect(await hero.evaluate(el => el.getAnimations({ subtree: true }).some(animation =>
    Number(animation.effect?.getTiming().duration) > 10))).toBe(false);
});

test('the active navigation marker follows the section in both directions', async ({ page }) => {
  const nav = page.locator('nav');
  await expect(nav.getByRole('button')).toHaveText(['Scenes', 'Saved', 'Sounds']);
  for (const rtl of [false, true]) {
    await page.evaluate(rtl => { document.documentElement.dir = rtl ? 'rtl' : 'ltr'; }, rtl);
    await nav.getByRole('button', { name: rtl ? 'Sounds' : 'Saved' }).click();
    await expect.poll(() => nav.evaluate(node => {
      const css = getComputedStyle(node, '::before');
      const x = parseFloat(css.left) + parseFloat(css.width) / 2 + new DOMMatrix(css.transform).m41;
      const tab = node.querySelector('[aria-current]')!.getBoundingClientRect();
      return Math.abs(x - (tab.left + tab.width / 2));
    })).toBeLessThan(2);
  }
});
