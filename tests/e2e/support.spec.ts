import { expect, test } from '@playwright/test';

test('the footer opens the Support us page offline in a new tab and leaves the player open', async ({ page, context }) => {
  await page.goto('./');
  const link = page.locator('footer').getByRole('link', { name: 'Support us' });
  await expect(link).toHaveAttribute('href', '/support-us/');
  await page.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated');
  await context.route('**/*', route => route.abort('internetdisconnected'));
  await context.setOffline(true);
  const opened = context.waitForEvent('page');
  await link.click();
  const reader = await opened;
  await expect(reader).toHaveURL('/support-us/');
  await expect(reader.getByRole('heading', { level: 1 })).toHaveText('Support us');
  await expect(reader.getByText('a free app, with nothing behind a paywall')).toBeVisible();
  await expect(reader.locator('body')).toHaveCSS('font-family', /Manrope/);
  await expect(page.locator('.sounds-grid')).toBeVisible();
});

test('an affiliate hears nothing until someone follows its link, then learns only which site they came from', async ({ page, context, baseURL }) => {
  const origin = new URL(baseURL!).origin;
  const outside: [string, string | null][] = [];
  await context.route(url => url.origin !== origin, async route => {
    outside.push([route.request().url(), await route.request().headerValue('referer')]);
    await route.fulfill({ contentType: 'text/html', body: '<h1>Affiliate</h1>' });
  });
  await page.goto('/support-us/', { waitUntil: 'networkidle' });
  const links = await page.locator('.visit').evaluateAll(all => all.map(el => (el as HTMLAnchorElement).href));
  expect(links.length).toBeGreaterThan(0);
  expect(outside).toEqual([]);
  for (const href of links) {
    await page.goto('/support-us/');
    await page.locator(`.visit[href="${href}"]`).click();
    await expect(page).toHaveURL(href);
    expect(outside.splice(0)).toEqual([[href, origin + '/']]);
  }
});

test('the five footer links stay apart and on screen at phone widths and with large text', async ({ page }) => {
  await page.goto('./');
  const footer = page.locator('.footer-meta');
  await expect(footer.getByRole('link')).toHaveText(['Download', 'Guide', 'Privacy', 'Terms', 'Support us']);
  for (const [width, size] of [
    [320, 100], [344, 100], [390, 100], [430, 100], [560, 100], [600, 100], [681, 100], [768, 100], [1280, 100],
    [320, 130], [390, 150], [390, 200], [1024, 200],
  ]) {
    await page.setViewportSize({ width, height: 844 });
    const problems = await footer.evaluate(async (el, percent) => {
      document.documentElement.style.fontSize = percent + '%';
      await document.fonts.ready;
      const items = [...el.querySelectorAll<HTMLElement>('a, .net-badge, .footer-version')]
        .map(item => ({ name: item.textContent, box: item.getBoundingClientRect() }));
      const found = items.filter(({ box }) => box.left < 0 || box.right > innerWidth).map(({ name }) => name + ' leaves the screen');
      items.forEach((a, i) => items.slice(i + 1).forEach(b => {
        if (a.box.left < b.box.right && b.box.left < a.box.right && a.box.top < b.box.bottom - 1 && b.box.top < a.box.bottom - 1) {
          found.push(a.name + ' overlaps ' + b.name);
        }
      }));
      return found;
    }, size);
    expect(problems, `${width}px at ${size}%`).toEqual([]);
  }
});
