// Pages keeps the previous URL valid for clients opening a cached download
// guide. Neither installer goes into the app bundle or its offline cache.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

const current = JSON.parse(readFileSync('android/release.json', 'utf8'));
const previous = JSON.parse(readFileSync('android/previous-release.json', 'utf8'));
const page = readFileSync('dist/download/index.html', 'utf8');
if (!page.includes('/download/starlight-' + current.version + '.apk') || !page.includes(current.sha256))
  throw new Error('Rebuild the download page first');

async function fetchApk(filename) {
  const url = 'https://raw.githubusercontent.com/HamzaAnjum96/SleepSounds/android-releases/' + filename;
  const response = await fetch(url, { signal: AbortSignal.timeout(90000) });
  if (!response.ok) throw new Error('Release download returned ' + response.status);
  return Buffer.from(await response.arrayBuffer());
}

async function stage({ version, bytes, sha256 }, local) {
  if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error('Invalid APK version');
  const filename = `starlight-${version}.apk`;
  const apk = local ? readFileSync(local) : await fetchApk(filename);
  if (apk.length !== bytes || createHash('sha256').update(apk).digest('hex') !== sha256)
    throw new Error('Release mismatch, refusing to stage ' + filename);
  writeFileSync('dist/download/' + filename, apk);
  console.log('Verified and staged', filename, bytes, sha256);
}

await stage(current, process.argv[2]);
if (!process.argv[2] && previous.version !== current.version) await stage(previous);
