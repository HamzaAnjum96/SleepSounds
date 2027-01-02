// Run after npm run build with: node scripts/measure-noise.mjs
// Use --ambient for water, wind, trees, fan and travel, --rain for rain or
// --fire for the hearth.
// The legacy 32-second WAV has a 1.4 s overlap, so test the 30.6 s lag as well.
// Measure the production worklet before mixer gain. The processor draws
// fresh noise, so individual values will differ slightly between runs.
import { existsSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const family = ['ambient', 'fire', 'rain'].find(name => process.argv.includes('--' + name)) ?? 'noise';
const processors = {
  ambient: ['ocean', 'stream', 'wind', 'shower', 'underwater', 'forest', 'fan', 'airplane', 'train'],
  fire: ['fire-synth'],
  rain: ['rain-gen'],
  noise: ['white-noise', 'pink-noise', 'brown-noise'],
}[family];
const seconds = family === 'noise' ? 64 : 96;
const assets = new URL('../dist/assets/', import.meta.url);
const bundles = (existsSync(assets) ? readdirSync(assets) : [])
  .filter(name => name.startsWith(family + '.worklet-') && name.endsWith('.js'));
if (bundles.length !== 1) throw new Error('Expected one ' + family + ' worklet in dist/assets. Run npm run build first.');

const origin = 'https://localhost/';
const url = origin + 'assets/' + bundles[0];
const bundle = fileURLToPath(new URL(bundles[0], assets));
// Managed environments may pre-install a browser instead of the pinned build.
const local = '/opt/pw-browsers/chromium';
const browser = await chromium.launch(existsSync(local) ? { executablePath: local } : {});
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  // AudioWorklet requires a secure origin. Keep the entire check local.
  await page.route('**/*', route => {
    const request = route.request().url();
    if (request === origin) return route.fulfill({ contentType: 'text/html', body: '<!doctype html>' });
    if (request === url) return route.fulfill({ contentType: 'text/javascript', path: bundle });
    return route.abort();
  });
  await page.goto(origin);
  // AudioWorklet module requests bypass Playwright routing in Chromium.
  // Fetch the exact bundle through the page, then import its bytes locally.
  const moduleUrl = await page.evaluate(async url => {
    const response = await fetch(url);
    if (!response.ok) throw new Error('Could not read ' + url);
    return URL.createObjectURL(await response.blob());
  }, url);
  console.log(bundles[0], '· Chromium', browser.version(), '·', seconds, 'seconds at 44,100 Hz per voice');
  for (const id of processors) {
    const metrics = await page.evaluate(async ({ moduleUrl, id, seconds }) => {
      const rate = 44100;
      const context = new OfflineAudioContext(2, seconds * rate, rate);
      await context.audioWorklet.addModule(moduleUrl);
      const node = new AudioWorkletNode(context, id, {
        numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [2],
        parameterData: { running: 1 },
      });
      let failed = false;
      node.onprocessorerror = () => { failed = true; };
      node.connect(context.destination);
      const audio = await context.startRendering();
      if (failed) throw new Error(id + ' processor failed');

      const mono = new Float32Array(audio.length);
      let energy = 0, peak = 0;
      for (let channel = 0; channel < 2; channel++) {
        const samples = audio.getChannelData(channel);
        let windowEnergy = 0;
        for (let i = 0; i < samples.length; i++) {
          const sample = samples[i];
          mono[i] += sample * .5;
          peak = Math.max(peak, Math.abs(sample));
          windowEnergy += sample * sample;
          if ((i + 1) % rate === 0) {
            // Require each second of each channel to exceed -80 dBFS RMS.
            if (!Number.isFinite(windowEnergy) || windowEnergy <= rate * 1e-8) {
              throw new Error(`${id} channel ${channel} silent or invalid at ${(i + 1) / rate}s`);
            }
            energy += windowEnergy;
            windowEnergy = 0;
          }
        }
      }
      if (peak >= 1) throw new Error(`${id} reached full scale (peak ${peak})`);

      // Pearson correlation between overlapping parts of the mono fold-down.
      // A repeated buffer would give +1 at the length of its loop.
      function correlation(seconds) {
        const lag = Math.round(rate * seconds), count = mono.length - lag;
        let x = 0, y = 0, xx = 0, yy = 0, xy = 0;
        for (let i = 0; i < count; i++) {
          const a = mono[i], b = mono[i + lag];
          x += a; y += b; xx += a * a; yy += b * b; xy += a * b;
        }
        const r = (xy - x * y / count) / Math.sqrt((xx - x * x / count) * (yy - y * y / count));
        if (!Number.isFinite(r) || Math.abs(r) > .25) {
          throw new Error(`${id} failed the ${seconds}s repeat check (r = ${r})`);
        }
        return r;
      }

      return {
        rmsDbfs: 10 * Math.log10(energy / (2 * audio.length)),
        peakDbfs: 20 * Math.log10(peak),
        r5: correlation(5), r306: correlation(30.6), r32: correlation(32),
      };
    }, { moduleUrl, id, seconds });
    if (errors.length) throw new Error(errors.join('\n'));
    const { rmsDbfs, peakDbfs, r5, r306, r32 } = metrics;
    console.log(`${id}  RMS ${rmsDbfs.toFixed(2)} dBFS  peak ${peakDbfs.toFixed(2)} dBFS  r(5s) ${r5.toFixed(5)}  r(30.6s) ${r306.toFixed(5)}  r(32s) ${r32.toFixed(5)}`);
  }
} finally {
  await browser.close();
}
