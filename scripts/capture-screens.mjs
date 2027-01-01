// Capture the install prompt previews from a running production build.
import { chromium } from '@playwright/test';
import { resolve } from 'node:path';

const browser = await chromium.launch();
try {
  for (const [name, width, height, scale] of [['desktop', 1366, 850, 1], ['home', 390, 844, 3]]) {
    const page = await browser.newPage({
      viewport: { width, height }, deviceScaleFactor: scale, isMobile: name !== "desktop", hasTouch: name !== "desktop", reducedMotion: 'reduce',
    });
    await page.goto(process.argv[2] || 'http://localhost:4173/');
    await page.locator('.feature-play').waitFor();
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all([...document.images].map(i => i.decode()));
    });
    const capture = async label => {
      const path = resolve('public/screenshots/', 'starlight-10-' + label + '.jpg');
      await page.screenshot({ path, type: 'jpeg', quality: 91 });
      console.log(path);
    };
    await capture(name);
    if (name === 'home') {
      await page.locator('.feature-mix').click();
      await page.locator('.sheet-play').click();
      await page.locator('.sheet-play[aria-label=Pause]').waitFor();
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(400);
      await capture('sheet');
    }
    await page.close();
  }
} finally { await browser.close(); }
