import guides from '../../guide/paths.json' with { type: 'json' };
import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

// Automated accessibility gate over the real production build. axe-core can't
// judge everything (it can't hear the mix), but it reliably catches the
// regressions that creep in silently: missing labels, broken ARIA wiring,
// contrast slips, landmark drift. The bar: no serious or critical violations
// on any primary surface. Moderate/minor findings are reported in the failure
// message when the gate trips, but only serious+ fail the build.

const IMPACT_GATE = ['serious', 'critical'];

async function checkA11y(page: Page, surface: string) {
  const results = await new AxeBuilder({ page }).analyze();
  const gated = results.violations.filter((v) => IMPACT_GATE.includes(v.impact ?? ''));
  const detail = gated
    .map((v) => `[${v.impact}] ${v.id}: ${v.help}\n  ${v.nodes.map((n) => n.target.join(' ')).join('\n  ')}`)
    .join('\n');
  expect(gated, `${surface}: serious/critical axe violations\n${detail}`).toEqual([]);
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('drift-cookie-ack', '1'));
  await page.goto('./');
  await expect(page.locator('.sounds-grid .sound-card').first()).toBeVisible();
});

test('the main page has no serious accessibility violations', async ({ page }) => {
  await checkA11y(page, 'main page');
});

test('the now-playing sheet has no serious accessibility violations', async ({ page }) => {
  await page.locator('.scene-card').first().click();
  await page.locator('.mp-body').click();
  await expect(page.locator('.sheet')).toBeVisible();
  await checkA11y(page, 'now-playing sheet');
});

test('the header timer and its custom duration field have accessible controls', async ({ page }) => {
  await page.locator('.top-timer').click();
  const dialog = page.locator('.timer-dialog');
  await expect(dialog).toBeVisible();
  await checkA11y(page, 'sleep timer');
  await dialog.getByRole('button', { name: /custom sleep timer/i }).click();
  await expect(dialog.getByRole('textbox', { name: 'Sleep timer minutes' })).toBeFocused();
  await checkA11y(page, 'custom sleep timer');
});

test('an open sound editor has no serious accessibility violations', async ({ page }) => {
  await page.locator('.sound-card[data-cat="Water"]').first().locator('.card-editor-icon').click();
  await expect(page.locator('.sb-panel')).toBeVisible();
  await checkA11y(page, 'sound editor');
});

// The shell is built from logical properties so it mirrors under dir="rtl".
// Scan it there too: a mirrored layout is where overlapping controls, clipped
// text and stranded focus rings show up, and none of that is visible from the
// LTR pass.
test('the mirrored (RTL) layout has no serious accessibility violations', async ({ page }) => {
  await page.evaluate(() => { document.documentElement.dir = 'rtl'; });
  await page.locator('.scene-card').first().click();
  await expect(page.locator('.mini-player')).toBeVisible();
  await checkA11y(page, 'RTL layout');
});

// Drift mode is the surface this app is *for* — the one left on screen all
// night — and it was the only primary surface the gate never scanned.
test('drift mode has no serious accessibility violations', async ({ page }) => {
  await page.locator('.scene-card').first().click();
  await page.locator('.mp-body').click();
  await page.locator('.sheet-action.accent').click();
  await expect(page.locator('.drift-mode')).toBeVisible();
  await checkA11y(page, 'drift mode');
});

// Guards the 0.0.12 focus trap: both modals are aria-modal, so Tab / Shift+Tab
// must wrap at their edges rather than walk out into the shell behind them —
// axe can't catch this (it's behavioural), hence the explicit keyboard walk.
test('keyboard focus stays trapped inside the open modals', async ({ page }) => {
  await page.locator('.scene-card').first().click();
  await page.locator('.mp-body').click();
  await expect(page.locator('.sheet')).toBeVisible();

  const focusInside = (scope: string) =>
    page.evaluate((sel) => {
      const root = document.querySelector(sel);
      return !!root && root.contains(document.activeElement);
    }, scope);

  // The now-playing sheet: a full lap forwards and backwards.
  for (let i = 0; i < 25; i++) {
    await page.keyboard.press('Tab');
    expect(await focusInside('.sheet'), `Tab #${i + 1} escaped the sheet`).toBe(true);
  }
  for (let i = 0; i < 25; i++) {
    await page.keyboard.press('Shift+Tab');
    expect(await focusInside('.sheet'), `Shift+Tab #${i + 1} escaped the sheet`).toBe(true);
  }

  // Drift mode: fewer controls, same rule.
  await page.locator('.sheet-action.accent').click();
  await expect(page.locator('.drift-mode')).toBeVisible();
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press('Tab');
    expect(await focusInside('.drift-mode'), `Tab #${i + 1} escaped drift mode`).toBe(true);
  }
});

// Static documents have a separate palette from the app.
for (const name of ['privacy.html', 'terms.html', 'support-us/', ...guides]) {
  test(`the ${name} page has no serious accessibility violations`, async ({ page }) => {
    await page.goto(`./${name}`);
    await expect(page.locator('main h1')).toBeVisible();
    await checkA11y(page, name + ' page');
  });
}

test.describe('desktop player', () => {
  test.use({ viewport: { width: 1280, height: 860 }, isMobile: false, hasTouch: false });

  test('the desktop layout has no serious accessibility violations', async ({ page }) => {
    await page.locator('.feature-play').click();
    await expect(page.locator('.mini-player')).toBeVisible();
    await checkA11y(page, 'desktop layout');
    await page.locator('.mp-body').click();
    await expect(page.locator('.sheet .layer-row')).toHaveCount(3);
    await checkA11y(page, 'desktop player');
  });
});
