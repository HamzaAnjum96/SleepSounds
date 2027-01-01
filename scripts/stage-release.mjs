// Stage the verified public binary only when publishing Pages. It is never an
// app asset and must not be bundled into an APK or the web app's offline cache.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
const { version, bytes, sha256 } = JSON.parse(readFileSync('android/release.json', 'utf8'));
if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error('Invalid APK version');
const filename = `starlight-${version}.apk`;
const url = `https://raw.githubusercontent.com/HamzaAnjum96/SleepSounds/android-releases/${filename}`;
const page = readFileSync('dist/download/index.html', 'utf8');
if (!page.includes('/download/' + filename) || !page.includes(sha256)) throw new Error('Rebuild the download page first');
async function fetchApk() {
  const response = await fetch(url, { signal: AbortSignal.timeout(90000) });
  if (!response.ok) throw new Error('Release download returned ' + response.status);
  return Buffer.from(await response.arrayBuffer());
}
const apk = process.argv[2] ? readFileSync(process.argv[2]) : await fetchApk();
if (apk.length !== bytes || createHash('sha256').update(apk).digest('hex') !== sha256)
  throw new Error('Release mismatch, refusing to stage ' + filename);
writeFileSync('dist/download/' + filename, apk);
console.log('Verified and staged', filename, bytes, sha256);
