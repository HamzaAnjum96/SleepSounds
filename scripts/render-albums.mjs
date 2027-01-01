// Run node scripts/render-albums.mjs with Playwright Chromium installed after
// changing a painting. System players may fit a landscape inside a square
// before masking it to a circle. Supply the entire square, down to the edges.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const art = new URL('../src/art/', import.meta.url);
const originals = readdirSync(art).filter(name =>
  name.endsWith('.webp') && !/-(sm|phone|bedside|album)\.webp$/.test(name));

// [centre x, centre y, side] as percentages of width, height and height.
// Keep each landmark near the centre so it survives a small circular mask.
const frames = {
  'alt-northern-lights': [70, 42, 84],
  'alt-ocean-night': [81, 36, 72],
  'alt-rainfall': [74, 46, 76],
  'alt-snowfall': [73, 45, 80],
  'alt-starfall': [74, 38, 76],
  'cover-courtyard': [71, 41, 82],
  'cover-greenhouse': [74, 43, 78],
  'cover-ice': [70, 41, 82],
  'cover-lagoon': [72, 39, 78],
  'cover-library': [68, 45, 86],
  'cover-viaduct': [67, 43, 86],
  'cover-watermill': [67, 44, 88],
  'cover-windmill': [72, 41, 82],
  'curled-up': [74, 51, 76],
  'deep-rest': [74, 39, 78],
  'desert-moon': [66, 37, 72],
  'distant-storm': [67, 46, 92],
  'evening-porch': [71, 40, 80],
  'fan-rain': [72, 41, 82],
  'fireside': [70, 45, 76],
  'hidden-falls': [68, 46, 86],
  'night-train': [63, 46, 82],
  'northern-lights': [73, 41, 80],
  'ocean-night': [72, 41, 82],
  'rainfall': [75, 46, 74],
  'snowfall': [72, 45, 82],
  'starfall': [73, 39, 78],
  'underwater': [67, 46, 92],
  'windy-forest': [71, 46, 84],
};

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  for (const name of originals) {
    const id = name.slice(0, -5);
    const frame = frames[id];
    if (!frame) throw new Error('Choose a media cover frame for ' + id);
    const src = 'data:image/webp;base64,' + readFileSync(new URL(name, art)).toString('base64');
    const data = await page.evaluate(async ({ src, frame: [x, y, size] }) => {
      const image = new Image();
      image.src = src;
      await image.decode();
      const side = Math.round(image.height * size / 100);
      const start = (length, centre) =>
        Math.max(0, Math.min(length - side, Math.round(length * centre / 100 - side / 2)));
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 512;
      const ctx = canvas.getContext('2d', { alpha: false });
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(image, start(image.width, x), start(image.height, y), side, side, 0, 0, 512, 512);
      return canvas.toDataURL('image/webp', .87).split(',')[1];
    }, { src, frame });
    writeFileSync(new URL(id + '-album.webp', art), Buffer.from(data, 'base64'));
  }
} finally {
  await browser.close();
}
