import { expect, test, type Page } from '@playwright/test';

test.use({ reducedMotion: 'reduce' });
type Traced = Window & {
  nodes: Record<string, AudioWorkletNode[]>;
  initial: Record<string, Record<string, number>>;
  __driftMasterPeak?: () => number;
  jobs: string[];
};

const signal = (page: Page) => page.evaluate(() => (window as Traced).__driftMasterPeak?.() ?? 0);

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('drift-cookie-ack', '1');
    const trace = window as Traced;
    trace.nodes = {};
    trace.initial = {};
    trace.jobs = [];
    window.AudioWorkletNode = class extends AudioWorkletNode {
      constructor(ctx: BaseAudioContext, id: string, options?: AudioWorkletNodeOptions) {
        super(ctx, id, options);
        trace.initial[id] = options?.parameterData ?? {};
        (trace.nodes[id] ??= []).push(this);
      }
    };
    const post = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function (this: Worker, ...args: unknown[]) {
      trace.jobs.push((args[0] as { soundId: string }).soundId);
      return Reflect.apply(post, this, args);
    };
  });
  await page.goto('./');
});

test('water, wind and fire play from a cold offline reload without a WAV render', async ({ page, context }) => {
  await page.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated');
  // Block the worker's own network requests too. Otherwise a Vary: Origin
  // cache miss can sometimes load a module over the network during this test.
  await context.route('**/*', route => route.abort('internetdisconnected'));
  await context.setOffline(true);
  await page.reload();
  for (const id of ['ocean', 'stream', 'wind', 'shower', 'underwater', 'fire']) {
    const toggle = page.locator('[data-sound-id="' + id + '"] .sound-card-toggle');
    await toggle.click();
    await expect.poll(() => signal(page)).toBeGreaterThan(.002);
    expect(await page.evaluate(id => (window as Traced).nodes[id === 'fire' ? 'fire-synth' : id]?.length, id)).toBe(1);
    await toggle.click();
    await expect.poll(() => signal(page)).toBeLessThan(.0001);
  }
  expect(await page.evaluate(() => (window as Traced).jobs)).toEqual([]);
});

test('one live ocean voice follows edits, resumes with them and returns to scene defaults', async ({ page }) => {
  const params = () => page.evaluate(() => {
    const nodes = (window as Traced).nodes.ocean;
    return nodes?.length === 1 ? ['waveSize', 'foam', 'depth'].map(key =>
      Math.round(nodes[0].parameters.get(key)!.value * 100)) : [];
  });
  const ocean = page.locator('[data-sound-id="ocean"]');
  await ocean.locator('.sound-card-toggle').click();
  await expect.poll(params).toEqual([40, 28, 58]);
  await ocean.locator('.card-editor-icon').click();
  await page.locator('.sb-variant', { hasText: 'Gentle Tide' }).click();
  await expect.poll(params).toEqual([78, 10, 42]);
  await page.locator('.sb-variant', { hasText: 'Storm Surf' }).click();
  await expect.poll(params).toEqual([88, 75, 70]);
  await page.keyboard.press('Escape');
  await expect.poll(() => signal(page)).toBeGreaterThan(.002);
  await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
  await page.reload();
  await page.locator('.mp-play').click();
  await expect.poll(params).toEqual([88, 75, 70]);
  await page.locator('#scenes .scene-card', { hasText: 'Ocean Night' }).click();
  await expect.poll(params).toEqual([40, 28, 58]);
  await expect.poll(() => signal(page)).toBeGreaterThan(.002);
  expect(await page.evaluate(() => (window as Traced).jobs)).toEqual([]);
});

for (const { id, preset, keys, values } of [
  { id: 'stream', preset: 'Rushing Creek', keys: ['flow', 'sparkle', 'depth'], values: [85, 60, 65] },
  { id: 'shower', preset: 'Gentle', keys: ['pressure', 'steam', 'room'], values: [35, 40, 45] },
  { id: 'underwater', preset: 'Deep Sea', keys: ['depth', 'bubbles', 'current'], values: [90, 55, 70] },
  { id: 'waterfall', preset: 'In the Mist', keys: ['flow', 'spray', 'depth'], values: [38, 82, 27] },
  { id: 'traffic', preset: 'Wet Asphalt', keys: ['density', 'distance', 'tyres'], values: [36, 45, 74] },
  { id: 'leaves', preset: 'Aspen Path', keys: ['breeze', 'flutter', 'crispness'], values: [25, 65, 68] },
  { id: 'dryer', preset: 'Bath Towels', keys: ['speed', 'tumble', 'air'], values: [51, 84, 32] },
  { id: 'vinyl', preset: 'Vintage Console', keys: ['crackle', 'hiss', 'rumble'], values: [62, 18, 90] },
  { id: 'boat', preset: 'Old Timber', keys: ['water', 'wood', 'rope'], values: [46, 72, 12] },
  { id: 'pencil', preset: 'Sketchbook', keys: ['pace', 'grain', 'pressure'], values: [37, 84, 65] },
  { id: 'drive', preset: 'Coast Road', keys: ['engine', 'road', 'wind'], values: [27, 41, 88] },
  { id: 'typing', preset: 'Home Office', keys: ['speed', 'taps', 'thud'], values: [62, 32, 86] },
]) {
  test(id + ' responds to all three controls offline and retains the tuning after a reload', async ({ page, context }) => {
    await page.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated');
    await context.route('**/*', route => route.abort('internetdisconnected'));
    await context.setOffline(true);
    await page.reload();
    const card = page.locator('[data-sound-id="' + id + '"]');
    const live = () => page.evaluate(({ id, keys }) => {
      const voices = (window as Traced).nodes[id];
      return voices?.length === 1 ? keys.map(key => Math.round(voices[0].parameters.get(key)!.value * 100)) : [];
    }, { id, keys });
    await card.locator('.sound-card-toggle').click();
    await expect.poll(() => signal(page)).toBeGreaterThan(.002);
    await card.locator('.card-editor-icon').click();
    const panel = page.locator('#sound-editor-' + id);
    if (id === 'boat') {
      await expect.poll(live).toEqual([58, 20, 12]);
      await panel.getByRole('button', { name: 'Sheltered Cove' }).click();
      await expect.poll(live).toEqual([39, 0, 0]);
      await expect.poll(() => signal(page)).toBeGreaterThan(.002);
    }
    await panel.getByRole('button', { name: preset }).click();
    await expect.poll(live).toEqual(values);
    await panel.locator('.sb-finetune').click();
    const controls = panel.getByRole('slider');
    await expect(controls).toHaveCount(3);
    for (const control of await controls.all()) await control.press('ArrowRight');
    const adjusted = values.map(v => v + 1);
    await expect.poll(live).toEqual(adjusted);
    await page.keyboard.press('Escape');
    await page.locator('.mp-save').click();
    await page.locator('.preset-input').fill('A quieter night');
    await page.locator('.preset-save-btn').click();
    const stored = await page.evaluate(id =>
      JSON.parse(localStorage.getItem('sleep-mixer-presets-v2')!)[0].state[id].tuning, id);
    expect(keys.map(key => Math.round(stored[key] * 100))).toEqual(adjusted);
    await page.reload();
    await page.locator('.mp-play').click();
    await expect.poll(live).toEqual(adjusted);
    const initial = await page.evaluate(id => (window as Traced).initial[id], id);
    expect(keys.map(key => Math.round(initial[key] * 100))).toEqual(adjusted);
    expect(await page.evaluate(() => (window as Traced).jobs)).toEqual([]);
  });

  test(id + ' generates and retunes an offline loop without AudioWorklet', async ({ page, context }) => {
    test.setTimeout(60000);
    await page.addInitScript(() => {
      Object.defineProperty(AudioContext.prototype, 'audioWorklet', { get: () => undefined });
    });
    await page.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated');
    await context.route('**/*', route => route.abort('internetdisconnected'));
    await context.setOffline(true);
    await page.reload();
    const card = page.locator('[data-sound-id="' + id + '"]');
    await card.locator('.sound-card-toggle').click();
    await expect.poll(() => signal(page), { timeout: 20000 }).toBeGreaterThan(.002);
    await card.locator('.card-editor-icon').click();
    await page.locator('.sb-variant', { hasText: preset }).click();
    await expect.poll(() => page.evaluate(() => (window as Traced).jobs)).toEqual([id, id]);
    await page.keyboard.press('Escape');
    await page.locator('.mp-play').click();
    await expect.poll(() => signal(page)).toBeLessThan(.0001);
    await page.locator('.mp-play').click();
    await expect.poll(() => signal(page), { timeout: 20000 }).toBeGreaterThan(.002);
  });
}
