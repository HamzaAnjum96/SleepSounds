import { expect, test, type Page } from '@playwright/test';
import { SOUND_EDITOR_MODELS } from '../../src/components/soundEditorDefs';
import { BUILTIN_PRESETS } from '../../src/data';

test.use({ contextOptions: { reducedMotion: 'reduce' } });

type Traced = typeof window & {
  __driftMasterPeak?: () => number;
  initialRain: Record<string, number>;
  rainNodes: AudioWorkletNode[];
  rainMeter: AnalyserNode;
  rainRenders: number;
  rainStops: number;
};

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('drift-cookie-ack', '1');
    const trace = window as Traced;
    trace.rainRenders = 0;
    const post = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function (this: Worker, ...args: unknown[]) {
      if ((args[0] as { soundId: string }).soundId === 'rain') trace.rainRenders++;
      return Reflect.apply(post, this, args);
    };
  });
});

async function openOffline(page: Page) {
  const context = page.context();
  await page.goto('./');
  await page.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated');
  await context.route('**/*', route => route.abort('internetdisconnected'));
  await context.setOffline(true);
  await page.reload();
}

test('one live rain generator follows roof and fan scenes and fine-tuning offline without a WAV', async ({ page }) => {
  await page.addInitScript(() => {
    const trace = window as Traced;
    trace.rainNodes = [];
    trace.rainStops = 0;
    window.AudioWorkletNode = class extends AudioWorkletNode {
      constructor(ctx: BaseAudioContext, id: string, options?: AudioWorkletNodeOptions) {
        super(ctx, id, options);
        if (id !== 'rain-gen') return;
        trace.initialRain = options!.parameterData!;
        trace.rainNodes.push(this);
        // Isolate the rain signal even while the fan plays.
        trace.rainMeter = ctx.createAnalyser();
        this.connect(trace.rainMeter);
        const running = this.parameters.get('running')!;
        const set = running.setValueAtTime.bind(running);
        running.setValueAtTime = (value, time) => {
          if (value === 0) trace.rainStops++;
          return set(value, time);
        };
      }
    };
  });
  const rain = SOUND_EDITOR_MODELS.rain;
  const defaults = Object.fromEntries(rain.groups.flatMap(g => g.params.map(p => [p.key, p.def])));
  const preset = (name: string) => ({ ...defaults, ...rain.variants!.find(v => v.name === name)!.values });
  const live = () => page.evaluate(keys => {
    const { rainNodes, rainMeter } = window as Traced;
    if (rainNodes.length !== 1) return null;
    const pcm = new Float32Array(rainMeter.fftSize);
    rainMeter.getFloatTimeDomainData(pcm);
    if (!pcm.some(x => Math.abs(x) > .001)) return null;
    return Object.fromEntries(keys.map(k => [k, Number(rainNodes[0].parameters.get(k)!.value.toFixed(2))]));
  }, Object.keys(defaults));

  await openOffline(page);
  await page.getByRole('button', { name: 'Play scene Rainfall' }).click();
  await expect.poll(live).toEqual(preset('On a Roof'));
  // The first drops should hit the roof, even on a cold start.
  expect(await page.evaluate(() => (window as Traced).initialRain))
    .toEqual({ ...preset('On a Roof'), running: 0 });
  await page.getByRole('button', { name: 'Play scene Fan & Rain' }).click();
  const shower = BUILTIN_PRESETS.find(p => p.id === 'builtin-fan-rain')!.state.rain.tuning;
  await expect.poll(live).toEqual({ ...defaults, ...shower });
  await page.locator('[data-sound-id="rain"] .card-editor-icon').click();
  const puddles = page.getByRole('button', { name: 'Puddles', exact: true });
  await puddles.click();
  await expect(puddles).toBeInViewport();
  await expect.poll(live).toEqual(preset('Puddles'));
  await page.getByRole('button', { name: 'Downpour' }).click();
  await expect.poll(live).toEqual(preset('Downpour'));
  await page.getByRole('button', { name: 'Fine-tune' }).click();
  await page.getByRole('slider', { name: 'intensity', exact: true }).press('End');
  await page.getByRole('slider', { name: 'softness', exact: true }).press('End');
  await page.getByRole('slider', { name: 'close drops', exact: true }).press('Home');
  await expect.poll(live).toEqual({ ...preset('Downpour'), intensity: 1, softness: 1, drops: 0 });
  await expect(page.locator('[data-sound-id="tent"]')).toHaveCount(0);
  const editor = page.locator('#sound-editor-rain');
  await editor.getByRole('button', { name: 'In a Tent' }).click();
  await expect.poll(live).toEqual(preset('In a Tent'));
  await expect(editor.getByRole('slider')).toHaveCount(3);
  await editor.getByRole('slider', { name: 'fabric rumble' }).press('ArrowRight');
  await expect.poll(live).toEqual({ ...preset('In a Tent'), fabric: .49 });
  await editor.getByRole('button', { name: 'Steady', exact: true }).click();
  await expect.poll(live).toEqual(preset('Steady'));
  await expect(editor.getByRole('slider')).toHaveCount(10);
  const glass = editor.getByRole('slider', { name: 'through glass' });
  await expect(glass).toHaveValue('0');
  await editor.getByRole('button', { name: 'At a Window' }).click();
  await expect(glass).toHaveValue('0.76');
  await glass.press('ArrowRight');
  await expect.poll(live).toEqual({ ...preset('At a Window'), glass: .77 });
  await editor.getByRole('button', { name: 'On a Roof' }).click();
  await expect.poll(live).toEqual(preset('On a Roof'));
  expect(await page.evaluate(() => (window as Traced).rainStops)).toBe(0);
  expect(await page.evaluate(() => (window as Traced).rainRenders)).toBe(0);
});

test('Night Train starts with just the train and lets the listener add rain', async ({ page }) => {
  await page.goto('./?scene=builtin-night-train&start=paused');
  await expect(page.locator('.feature-mood')).toHaveText('Rhythmic rails');
  await page.locator('.mp-play').click();
  await expect.poll(() => page.evaluate(() => (window as Traced).__driftMasterPeak?.() ?? 0)).toBeGreaterThan(.002);
  const active = page.locator('.sound-card-toggle[aria-pressed="true"] .card-name');
  await expect(active).toHaveText(['Train']);
  await page.locator('[data-sound-id="rain"] .sound-card-toggle').click();
  await expect(active).toHaveText(['Rain', 'Train']);
  await page.reload();
  await expect(active).toHaveText(['Rain', 'Train']);
});

test('rain still plays and retunes offline when AudioWorklet is unavailable', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(AudioContext.prototype, 'audioWorklet', { get: () => undefined });
  });
  await openOffline(page);
  const level = () => page.evaluate(() => (window as Traced).__driftMasterPeak?.() ?? 0);
  const rain = page.locator('[data-sound-id="rain"]');
  await rain.locator('.sound-card-toggle').click();
  await expect.poll(level, { timeout: 15000 }).toBeGreaterThan(.002);
  await rain.locator('.card-editor-icon').click();
  await page.getByRole('button', { name: 'On a Roof' }).click();
  await page.keyboard.press('Escape');
  await expect.poll(() => page.evaluate(() => (window as Traced).rainRenders)).toBe(2);
  await page.locator('.mp-play').click();
  await expect.poll(level).toBeLessThan(.0001);
  await page.locator('.mp-play').click();
  await expect.poll(level, { timeout: 15000 }).toBeGreaterThan(.002);
});

test('a Rainfall link offers one-tap playback when the browser starts suspended', async ({ page }) => {
  await page.addInitScript(() => {
    window.AudioContext = class extends AudioContext {
      constructor(options?: AudioContextOptions) {
        super(options);
        void this.suspend();
      }
    };
  });
  await page.goto('./?scene=builtin-rainfall');
  await expect(page.locator('#feature-title')).toHaveText('Rainfall');
  const toggle = page.locator('.mp-play');
  await expect(toggle).toHaveAccessibleName('Play');
  await toggle.click();
  await expect(toggle).toHaveAccessibleName('Pause');
  await expect.poll(() => page.evaluate(() => (window as Traced).__driftMasterPeak?.() ?? 0)).toBeGreaterThan(.002);
  expect(await page.evaluate(() => (window as Traced).rainRenders)).toBe(0);
});
