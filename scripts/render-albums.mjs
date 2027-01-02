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
  'sound-fire': [56, 49, 98],
  'sound-fan': [57, 44, 88],
  'sound-thunder': [55, 42, 84],
  'sound-forest': [52, 48, 96],
  'sound-ocean': [51, 48, 96],
  'sound-wind': [57, 45, 90],
  'sound-underwater': [48, 42, 84],
  'sound-stream': [48, 48, 96],
  'sound-white-noise': [61, 39, 78],
  'sound-pink-noise': [53, 50, 100],
  'sound-brown-noise': [55, 43, 86],
  'sound-airplane': [57, 44, 88],
  'sound-train': [60, 45, 90],
  'sound-chimes': [62, 42, 84],
  'sound-clock': [62, 39, 78],
  'sound-shower': [53, 36, 72],
  'sound-rain': [49, 40, 80],
  'sound-waterfall': [52, 50, 100],
  'sound-traffic': [50, 48, 96],
  'sound-leaves': [53, 43, 86],
  'sound-dryer': [46, 50, 100],
  'sound-vinyl': [47, 50, 100],
  'sound-tent': [50, 46, 92],
  'sound-drive': [49, 47, 94],
  'sound-typing': [45, 50, 100],
  'sound-boat': [44, 48, 96],
  'sound-pencil': [38, 50, 100],
  'alt-northern-lights': [66, 47, 94],
  'alt-ocean-night': [62, 36, 72],
  'alt-rainfall': [69, 42, 84],
  'alt-snowfall': [68, 43, 86],
  'alt-starfall': [50, 32, 64, 'phone'],
  'cover-courtyard': [63, 40, 80],
  'cover-greenhouse': [68, 47, 94],
  'cover-ice': [63, 45, 90],
  'cover-lagoon': [64, 46, 92],
  'cover-library': [59, 42, 84],
  'cover-viaduct': [57, 39, 78],
  'cover-watermill': [58, 43, 86],
  'cover-windmill': [50, 36, 72, 'phone'],
  'curled-up': [63, 42, 84],
  'deep-rest': [50, 31, 62, 'phone'],
  'desert-moon': [59, 34, 68],
  'distant-storm': [60, 48, 96],
  'evening-porch': [63, 36, 72],
  'fan-rain': [63, 45, 90],
  'fireside': [60, 46, 92],
  'hidden-falls': [58, 47, 94],
  'night-train': [56, 37, 74],
  'northern-lights': [65, 39, 78],
  'ocean-night': [50, 33, 66, 'phone'],
  'rainfall': [62, 39, 78],
  'snowfall': [66, 42, 84],
  'starfall': [63, 33, 66],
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
