// Run node scripts/render-albums.mjs with Playwright Chromium installed after
// changing a painting. System players may fit a landscape inside a square
// before masking it to a circle. Supply the entire square, down to the edges.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const art = new URL('../src/art/', import.meta.url);
const originals = readdirSync(art).filter(name =>
  name.endsWith('.webp') && !/-(sm|phone|bedside|album)\.webp$/.test(name));

// [centre x, centre y, side] as percentages of width, height and height.
// Android can centre-crop a square into a 360 × 128dp media card. Keep
// the focal point in the middle third vertically, usually just right of
// centre, clear of the title and still inside a small round lock icon.
// Use a portrait source when the landscape leaves too little sky above it.
const frames = {
  'alt-northern-lights': [66, 47, 94],
  'alt-ocean-night': [50, 27, 54, 'phone'],
  'alt-rainfall': [69, 42, 84],
  'alt-snowfall': [68, 43, 86],
  'alt-starfall': [50, 32, 64, 'phone'],
  'cover-courtyard': [63, 42, 84],
  'cover-greenhouse': [68, 47, 94],
  'cover-ice': [63, 45, 90],
  'cover-lagoon': [64, 46, 92],
  'cover-library': [52, 44, 84, 'phone'],
  'cover-viaduct': [57, 39, 78],
  'cover-watermill': [59, 45, 90],
  'cover-windmill': [50, 36, 72, 'phone'],
  'curled-up': [53, 31, 61, 'phone'],
  'deep-rest': [50, 31, 62, 'phone'],
  'desert-moon': [59, 34, 68],
  'distant-storm': [60, 48, 96],
  'evening-porch': [50, 37, 73, 'phone'],
  'fan-rain': [52, 28, 55, 'phone'],
  'fireside': [60, 46, 92],
  'hidden-falls': [58, 47, 94],
  'night-train': [53, 42, 84],
  'northern-lights': [65, 39, 78],
  'ocean-night': [50, 33, 66, 'phone'],
  'rainfall': [70, 44, 88],
  'snowfall': [66, 42, 84],
  'starfall': [50, 30, 60, 'phone'],
  'underwater': [62, 41, 82],
  'windy-forest': [62, 48, 96],
};

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  for (const name of originals) {
    const id = name.slice(0, -5);
    const frame = frames[id];
    if (!frame) throw new Error('Choose a media cover frame for ' + id);
    const source = frame[3] === 'phone' ? id + '-phone.webp' : name;
    const src = 'data:image/webp;base64,' + readFileSync(new URL(source, art)).toString('base64');
    const data = await page.evaluate(async ({ src, frame: [x, y, size] }) => {
      const image = new Image();
      image.src = src;
      await image.decode();
      const side = Math.min(image.width, Math.round(image.height * size / 100));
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
