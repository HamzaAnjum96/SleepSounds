// Run node scripts/render-icons.mjs with Playwright Chromium installed.
// The in-app crescent and the two glints also define the launcher and tab.
import { readFileSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const root = new URL('../', import.meta.url);
const save = (name, content) => writeFileSync(new URL(name, root), content);
const source = readFileSync(new URL('src/components/BrandMark.tsx', root), 'utf8');
const paths = [...source.matchAll(/<path d="([^"]+)"/g)].map(m => m[1]);
if (paths.length !== 3) throw new Error('Expected three SVG paths in BrandMark.tsx');

const [moon, star, spark] = paths;
const navy = '#091322';
const sky = ['#285065', '#132b43', navy];
const pearl = ['#fffdf3', '#fff1cf', '#f5ca91'];
const mint = '#c1ffef';
const gold = '#ffe0a9';
const tile = 'M28 0C51 0 56 5 56 28S51 56 28 56S0 51 0 28S5 0 28 0Z';

function svg(tab = false, opaque = false) {
  // The tab gets larger, bolder glints and a heavier moon. App icons leave
  // the full mark inside the central 80% circle for launcher masks.
  const mark = tab ? 'translate(4 4) scale(1.2)' : 'translate(8 8)';
  const outline = tab ? 'stroke-linejoin="round" stroke-width="0.8"' : 'stroke="none"';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 56 56">
  <defs>
    <radialGradient id="sky" cx="61%" cy="33%" r="71%">
      <stop stop-color="${sky[0]}"/>
      <stop offset=".45" stop-color="${sky[1]}"/>
      <stop offset="1" stop-color="${sky[2]}"/>
    </radialGradient>
    <linearGradient id="pearl" x1="0" y1="0" x2=".42" y2="1">
      <stop stop-color="${pearl[0]}"/>
      <stop offset=".55" stop-color="${pearl[1]}"/>
      <stop offset="1" stop-color="${pearl[2]}"/>
    </linearGradient>
  </defs>
  ${opaque ? '<rect width="56" height="56" fill="url(#sky)"/>' : `<path d="${tile}" fill="url(#sky)"/>`}
  <g transform="${mark}" ${outline}>
    <path fill="url(#pearl)"${tab ? ' stroke="url(#pearl)"' : ''} d="${moon}"/>
    <path fill="${mint}"${tab ? ` stroke="${mint}"` : ''} d="${star}"/>
    <path fill="${gold}"${tab ? ` stroke="${gold}"` : ''} d="${spark}"/>
  </g>
</svg>
`;
}

save('public/icon.svg', svg());
save('public/favicon.svg', svg(true));

save('android/res/drawable/status.xml', `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="24dp" android:height="24dp"
    android:viewportWidth="40" android:viewportHeight="40">
${paths.map(d => `    <path android:fillColor="@color/ivory" android:pathData="${d}" />`).join('\n')}
</vector>
`);

// Android masks its own adaptive icon. Retain a separate monochrome layer
// for themed launcher icons and notification silhouettes.
save('android/res/drawable/launcher_foreground.xml', `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:aapt="http://schemas.android.com/aapt"
    android:width="108dp" android:height="108dp"
    android:viewportWidth="70" android:viewportHeight="70">
    <group android:translateX="15" android:translateY="15">
        <path android:pathData="${moon}">
            <aapt:attr name="android:fillColor">
                <gradient android:startX="2" android:startY="2" android:endX="17" android:endY="39"
                    android:startColor="${pearl[0]}" android:centerColor="${pearl[1]}" android:endColor="${pearl[2]}"/>
            </aapt:attr>
        </path>
        <path android:fillColor="${mint}" android:pathData="${star}"/>
        <path android:fillColor="${gold}" android:pathData="${spark}"/>
    </group>
</vector>
`);
save('android/res/drawable/launcher_sky.xml', `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <gradient android:type="radial" android:gradientRadius="58%p" android:centerX="0.59" android:centerY="0.36"
        android:startColor="${sky[0]}" android:centerColor="${sky[1]}" android:endColor="${sky[2]}"/>
</shape>
`);

// ICO supports PNG frames. Each entry points to its full native-size image.
function ico(frames) {
  const header = Buffer.alloc(6 + 16 * frames.length);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(frames.length, 4);
  let offset = header.length;
  frames.forEach(({ size, png }, i) => {
    const at = 6 + i * 16;
    header[at] = header[at + 1] = size;
    header.writeUInt16LE(1, at + 4);
    header.writeUInt16LE(32, at + 6);
    header.writeUInt32LE(png.length, at + 8);
    header.writeUInt32LE(offset, at + 12);
    offset += png.length;
  });
  return Buffer.concat([header, ...frames.map(f => f.png)]);
}

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1024, height: 1024 } });
  await page.setContent('<style>body{margin:0}</style>');
  const frames = [];
  for (const size of [16, 32, 48, 180, 192, 512, 1024]) {
    const tab = size <= 48;
    const src = tab ? svg(true) : svg(false, true);
    await page.evaluate(async ({ src, size, tab }) => {
      const image = new Image();
      image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(src);
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = size;
      // A high-precision surface avoids dithering before 8-bit PNG export.
      const ctx = canvas.getContext('2d', { alpha: tab, colorType: 'float16' });
      ctx.drawImage(image, 0, 0, size, size);
      document.body.replaceChildren(canvas);
    }, { src, size, tab });
    const png = await page.screenshot({ omitBackground: tab, clip: { x: 0, y: 0, width: size, height: size } });
    if (tab) {
      frames.push({ size, png });
      if (size === 32) save('public/favicon-32.png', png);
    } else {
      const name = size === 180 ? 'apple-touch-icon' : `icon-${size}`;
      save(`public/${name}.png`, png);
    }
  }
  save('public/favicon.ico', ico(frames));
} finally {
  await browser.close();
}
