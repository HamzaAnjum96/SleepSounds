import guides from '../../guide/paths.json' with { type: 'json' };
import { expect, test } from '@playwright/test';

test('a link scraper can read the cover, canonical address and icons without JavaScript', async ({ browser, baseURL }) => {
  const ctx = await browser.newContext({ javaScriptEnabled: false, baseURL, userAgent: 'WhatsApp/2.24' });
  try {
    const page = await ctx.newPage();
    const titles = new Set<string>();
    const descriptions = new Set<string>();
    const urls = ['', 'privacy.html', 'terms.html', 'download/', 'support-us/', ...guides];
    for (const path of urls) {
      await page.goto('./' + path);
      await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
      await expect(page.getByRole('main')).toBeVisible();
      const description = await page.locator('meta[name="description"]').getAttribute('content');
      expect(description).toBeTruthy();
      titles.add(await page.title());
      descriptions.add(description!);
      if (!path) {
        const content = await page.locator('body').innerText();
        expect(content).not.toMatch(/Impact-Site-Verification/i);
        expect(content).toContain('bedside clock');
        expect(content).toContain('26 sounds');
        await expect(page.locator('meta[name="impact-site-verification"]')).toHaveAttribute('value', /\S/);
        for (const guide of guides) await expect(page.locator('main a[href="/' + guide + '"]')).toHaveCount(1);
      }
      const canonical = 'https://starlight.rest/' + path;
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', canonical);
      const meta = (property: string) => page.locator('meta[property="' + property + '"]');
      await expect(meta('og:url')).toHaveAttribute('content', canonical);
      await expect(meta('og:title')).toHaveAttribute('content', /Starlight/);
      await expect(meta('og:description')).toHaveAttribute('content', /\S/);
      const cover = await meta('og:image').getAttribute('content');
      expect(cover).toMatch(/^https:\/\/starlight\.rest\/og-starlight-\d+\.jpg$/);
      await expect(page.locator('meta[name="twitter:image"]')).toHaveAttribute('content', cover!);
      const jpg = await ctx.request.get(new URL(cover!).pathname);
      expect(jpg.headers()['content-type']).toContain('image/jpeg');
      expect((await jpg.body()).length).toBeLessThan(300000);
      for (const href of await page.locator('link[rel="icon"], link[rel="apple-touch-icon"]').evaluateAll(links =>
        links.map(el => (el as HTMLLinkElement).href))) {
        const image = await ctx.request.get(href);
        expect(image.ok()).toBe(true);
        expect(image.headers()['content-type']).toMatch(/^image\//);
      }
    }
    expect(titles.size).toBe(urls.length);
    expect(descriptions.size).toBe(urls.length);
  } finally {
    await ctx.close();
  }
});

test('the browser colour follows the preview and dims in drift mode', async ({ page }) => {
  await page.goto('./');
  const theme = page.locator('meta[name="theme-color"]');
  await expect(theme).toHaveAttribute('content', '#091322');
  await page.getByRole('button', { name: 'Preview Desert Moon' }).click();
  await expect(theme).toHaveAttribute('content', '#27192b');
  await page.getByRole('button', { name: 'Open drift mode' }).click();
  await expect(theme).toHaveAttribute('content', '#03060b');
  await page.keyboard.press('Escape');
  await expect(theme).toHaveAttribute('content', '#27192b');
});

test('legal pages, local notices and the return to the mixer work offline', async ({ page, context }) => {
  await page.goto('./');
  await page.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated');
  await context.route('**/*', route => route.abort('internetdisconnected'));
  await context.setOffline(true);
  const terms = page.locator('.footer-terms');
  const opened = context.waitForEvent('page');
  await terms.click();
  const reader = await opened;
  await expect(reader.locator('h1')).toHaveText('Terms of use');
  const notices = reader.locator('a[href$="-LICENSE.txt"]');
  await expect(notices).toHaveCount(4);
  const ok = await notices.evaluateAll(async elements => Promise.all(elements.map(async el => {
    const response = await fetch((el as HTMLAnchorElement).href);
    return response.ok && (await response.text()).includes('Copyright');
  })));
  expect(ok).toEqual([true, true, true, true]);
  await reader.locator('header a[href$="privacy.html"]').click();
  await expect(reader.locator('h1')).toHaveText('Privacy policy');
  await expect(reader.locator('body')).toHaveCSS('font-family', /Manrope/);
  await reader.locator('footer a[href="./"]').click();
  await expect(reader.locator('.sounds-grid')).toBeVisible();
});
