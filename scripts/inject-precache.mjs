// Post-build: fill the service worker's precache list with the real, content
// hashed files Vite emitted, and stamp the cache name with a build id so each
// deploy installs fresh. Runs after `vite build` (see package.json).
import { copyFileSync, readdirSync, statSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';

const DIST = 'dist';
const SW = join(DIST, 'sw.js');

// Older posts can retain the original image URL even after a new release.
copyFileSync(join(DIST, 'og-starlight-13.jpg'), join(DIST, 'og-starlight.jpg'));

/** Recursively list files under a dist subdir as scope-relative './…' urls. */
function listDir(rel) {
  const abs = join(DIST, rel);
  let entries;
  try { entries = readdirSync(abs); } catch { return []; }
  const out = [];
  for (const name of entries) {
    const childRel = `${rel}/${name}`;
    if (statSync(join(DIST, childRel)).isDirectory()) out.push(...listDir(childRel));
    else out.push(`./${childRel}`);
  }
  return out;
}

// Include both bare icon URLs (media controls and browser defaults) and
// versioned ones, so previously installed clients update their artwork.
const icons = ['favicon.ico', 'favicon.svg', 'apple-touch-icon.png', 'icon.svg',
  'icon-192.png', 'icon-512.png', 'manifest.json'];
const guides = JSON.parse(readFileSync('guide/paths.json', 'utf8')).map(path => './' + path);
const assets = [
  './', './privacy.html', './terms.html', './legal.css', './fonts-v4.css',
  './support-us/', ...guides, './guide/tent/',
  './favicon-32.png', './lucide-LICENSE.txt', './react-LICENSE.txt',
  ...icons.flatMap(name => [`./${name}`, `./${name}?v=10`]),
  ...listDir('assets'),
  ...listDir('fonts'),
  ...listDir('worklets'),
];

// Use the actual deployment origin in preview metadata. Public builds
// retain the canonical domain. Do this before fingerprinting the shell.
if (process.env.SITE_ORIGIN) {
  const { origin, protocol } = new URL(process.env.SITE_ORIGIN);
  if (protocol !== 'https:') throw new Error('SITE_ORIGIN must use HTTPS');
  for (const name of ['index.html', 'privacy.html', 'terms.html', 'download/index.html',
    'support-us/index.html', ...guides.map(path => path + 'index.html'), 'sitemap.xml', 'llms.txt', 'robots.txt']) {
    const file = join(DIST, name);
    const html = readFileSync(file, 'utf8').replaceAll('https://starlight.rest/', origin + '/');
    writeFileSync(file, html);
  }
}

// Build id: a hash over every precached file's name AND bytes. Hashing names
// alone (the original scheme) meant an asset edited *in place* — a re-subset
// icon font, a retuned audio worklet — didn't change the cache version, so
// installed clients kept serving the old bytes (the 8.3.0 missing-icons bug).
// Content in the hash makes every byte-level change a new cache.
const hash = createHash('sha256');
// Release size and checksum are filled after signing. Exclude those two
// details from the build ID so a packaged worker cannot hash its own APK.
const download = readFileSync(join(DIST, 'download/index.html'), 'utf8');
hash.update(download.replace(/[0-9a-f]{64}/g, '').replace(/\d+\.\d MB/g, ''));
for (const rel of assets.slice().sort()) {
  hash.update(rel);
  hash.update('\0');
  const file = rel.slice(2).split('?')[0] + (rel.endsWith('/') ? 'index.html' : '');
  hash.update(readFileSync(join(DIST, file)));
}
const version = hash.digest('hex').slice(0, 10);

const literal = assets.map((p) => `  '${p}',`).join('\n');
const appVersion = JSON.parse(readFileSync('package.json', 'utf8')).version;

let sw = readFileSync(SW, 'utf8');
sw = sw.replace('__CACHE_VERSION__', version);
sw = sw.replace('__APP_VERSION__', appVersion);
sw = sw.replace('  /*__INJECT_ASSETS__*/', literal);
writeFileSync(SW, sw);

console.log(`[sw] precached ${assets.length} assets, cache starlight-${version}, app v${appVersion}`);
