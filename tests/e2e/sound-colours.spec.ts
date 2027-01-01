import { expect, test } from '@playwright/test';

test.use({ reducedMotion: 'reduce' });

test('sounds keep their glyph colour through playback, editing and mixing', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('drift-cookie-ack', '1'));
  await page.goto('./');
  const ids = ['rain', 'fire', 'pink-noise'];
  const accents = [];
  for (const id of ids) {
    const card = page.locator(`[data-sound-id="${id}"]`);
    const glyph = card.locator('.card-icon');
    const { colour, fill } = await glyph.evaluate(el => {
      const style = getComputedStyle(el);
      return { colour: style.color, fill: style.getPropertyValue('--glyph-color').trim() };
    });
    accents.push({ id, colour, fill });
    await card.locator('.sound-card-toggle').click();
    await expect(card).toHaveClass(/playing/);
    await expect(glyph).toHaveCSS('color', colour);
    await expect(card.locator('.card-indicator')).toHaveCSS('color', colour);
    await expect(card.locator('.card-vol')).toHaveCSS('color', colour);
    await expect(card.locator('input')).toHaveCSS('--fill', fill);
  }

  const noise = await page.locator('.sound-card[data-cat="Noise"] .card-icon')
    .evaluateAll(els => els.map(el => getComputedStyle(el).color));
  expect(new Set(noise).size).toBe(3);

  const active = page.locator('.sound-card.active');
  for (const prop of ['border-top-color', 'background-image']) {
    const values = await active.evaluateAll((els, key) => els.map(el => getComputedStyle(el).getPropertyValue(key)), prop);
    expect(new Set(values).size).toBe(ids.length);
  }

  await page.locator('.mp-play').click();
  const pink = accents.find(a => a.id === 'pink-noise')!;
  await expect(page.locator('[data-sound-id="pink-noise"] .card-indicator')).toHaveCSS('color', pink.colour);
  const edit = page.getByRole('button', { name: 'Edit Pink Noise' });
  await edit.click();
  await expect(edit).toHaveCSS('color', pink.colour);
  await expect(page.locator('.sb-play-btn')).toHaveCSS('background-color', pink.colour);
  await expect(page.locator('.sb-variant.active')).toHaveCSS('color', pink.colour);
  await page.getByRole('button', { name: 'Fine-tune' }).click();
  await expect(page.locator('.sb-row input').first()).toHaveCSS('--fill', pink.fill);

  await page.locator('.mp-body').click();
  for (const { id, colour, fill } of accents) {
    const row = page.locator(`.layer-row[data-layer-id="${id}"]`);
    await expect(row.locator('.layer-icon')).toHaveCSS('color', colour);
    await expect(row.locator('.layer-pct')).toHaveCSS('color', colour);
    await expect(row.locator('input')).toHaveCSS('--fill', fill);
  }
  const accent = await page.locator('html').evaluate(el => getComputedStyle(el).getPropertyValue('--accent').trim());
  await expect(page.locator('.sheet-master input')).toHaveCSS('--fill', accent);
});
