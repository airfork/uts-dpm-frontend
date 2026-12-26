import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('/redesign-gallery');
});

test('explicit identity, active option contrast and keyboard order', async ({ page }) => {
  await page.emulateMedia({ forcedColors: 'active' });
  const driver = page.getByRole('combobox', { name: 'Driver', exact: true });
  await driver.fill('Alex Kim');
  await driver.press('ArrowDown');
  await driver.press('ArrowDown');
  const active = page
    .getByRole('listbox', { name: 'Driver' })
    .getByRole('option', { selected: true });
  await expect(active).toHaveAttribute('aria-posinset', '2');
  await expect(active).toHaveAttribute('aria-setsize', '2');
  await expect(active).toHaveCSS('outline-style', 'solid');
  await expect(driver).toHaveAttribute('aria-activedescendant', (await active.getAttribute('id'))!);
  await page.keyboard.down('Enter');
  await page.keyboard.down('Enter');
  await page.keyboard.up('Enter');
  const choice = page.getByRole('button', { name: /Change Driver.*Alex Kim.*Driver 12/ });
  await expect(choice).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('combobox', { name: 'DPM type' })).toBeFocused();
  await choice.click();
  await driver.fill('Alex Kim');
  await driver.press('Escape');
  await expect(driver).toHaveAttribute('aria-expanded', 'false');
  await page.getByRole('button', { name: 'Check fields' }).click();
  await expect(driver).toBeFocused();
  await expect(driver).toHaveAttribute('aria-invalid', 'true');
  await expect(driver).toHaveAccessibleDescription(/Choose a driver/);
});

test('pasted and typed overnight times, zero and invalid amounts', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const start = page.getByLabel('Start', { exact: true });
  await start.focus();
  await page.evaluate(() => navigator.clipboard.writeText('23:15'));
  await start.press('ControlOrMeta+v');
  await start.press('Tab');
  await expect(start).toHaveValue('2315');
  const end = page.getByLabel('End', { exact: true });
  await end.pressSequentially('0005');
  await end.press('Tab');
  await expect(end).toHaveValue('0005');
  const points = page.getByLabel('Point change', { exact: true });
  await expect(points).toHaveValue('0');
  await points.fill('51');
  await expect(points).toHaveAccessibleDescription(/whole number/);
  await points.fill('-50');
  await expect(points).toHaveAttribute('aria-invalid', 'false');
});

test('pairs shift details at 320px and retains valid fields after correction', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  const block = page.getByLabel('Block', { exact: true });
  const location = page.getByLabel('Location', { exact: true });
  expect((await block.boundingBox())?.y).toBe((await location.boundingBox())?.y);
  await block.fill('AX123');
  await location.fill('OFF');
  for (const label of ['Driver', 'DPM type']) {
    const lookup = page.getByRole('combobox', { name: label, exact: true });
    await lookup.press('ArrowDown');
    await lookup.press('Enter');
  }
  const start = page.getByLabel('Start', { exact: true });
  await start.fill('2400');
  await page.getByLabel('End', { exact: true }).fill('0005');
  const check = page.getByRole('button', { name: 'Check fields' });
  await check.click();
  await expect(start).toBeFocused();
  await expect(start).toHaveAccessibleDescription(/0000 to 2359/);
  await start.fill('23:15');
  await check.click();
  await expect(block).toHaveValue('AX123');
  await expect(page.getByRole('form', { name: 'Shift details' }).getByRole('status')).toHaveText(
    'All fields are valid.'
  );
});

test.describe('mobile choices', () => {
  test.use({ hasTouch: true, viewport: { width: 320, height: 700 } });
  test('selected identities and signed points wrap at twice the text size', async ({ page }) => {
    await page.addStyleTag({ content: 'html {font-size: 200% !important}' });
    for (const [label, query] of [
      ['Driver', 'Alex'],
      ['DPM type', 'Customer'],
    ]) {
      const field = page.getByRole('combobox', { name: label, exact: true });
      await field.fill(query);
      await page.getByRole('option').first().tap();
    }
    const choices = page.locator('app-identity-lookup .choice:visible');
    await expect(choices).toHaveCount(2);
    await expect(choices.last()).toContainText('+2 pts');
    expect(
      await choices.evaluateAll((nodes) =>
        nodes.every((n) => n.scrollWidth <= n.clientWidth && n.scrollHeight <= n.clientHeight)
      )
    ).toBe(true);
    expect(
      await page
        .locator('form[aria-labelledby="entry-title"]')
        .evaluate((n) => n.scrollWidth <= n.clientWidth)
    ).toBe(true);
  });
});
