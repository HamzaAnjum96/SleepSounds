// Regenerate the 1200×630 Open Graph preview from the opening scene and local fonts.
import { chromium } from '@playwright/test';
import { existsSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

function localChromium() {
  const root = '/opt/pw-browsers';
  if (!existsSync(root)) return undefined;
  for (const dir of readdirSync(root).filter((d) => d.startsWith('chromium-')).sort().reverse()) {
    // Older Chromium builds unpack to chrome-linux/, newer ones to chrome-linux64/.
    for (const sub of ['chrome-linux64', 'chrome-linux']) {
      const bin = `${root}/${dir}/${sub}/chrome`;
      if (existsSync(bin)) return bin;
    }
  }
  return undefined;
}

const here = dirname(fileURLToPath(import.meta.url));
const browser = await chromium.launch({ executablePath: localChromium() });
const page = await (await browser.newContext({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 })).newPage();
await page.goto(`file://${join(here, 'og-card.html')}`);
await page.evaluate(async () => {
  await document.fonts.ready;
  await document.querySelector('.cover').decode();
});
const bytes = await page.screenshot({
  path: join(here, '../../public/og-starlight-13.jpg'), type: 'jpeg', quality: 91,
});
await browser.close();
if (bytes.length > 300000) throw new Error('Keep the share image under 300 KB for small previews.');
