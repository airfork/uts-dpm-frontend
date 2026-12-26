import { expect, test } from '@playwright/test';

test('history keeps the same record open and focused across the paging breakpoint', async ({
  page,
}) => {
  await page.goto('/redesign-gallery');
  const ledger = page.locator('app-ledger');
  const rows = ledger.locator('.record');
  const size = ledger.getByRole('combobox', { name: 'Rows per page' });
  await expect(rows).toHaveCount(10);
  await size.selectOption('50');
  await expect(rows).toHaveCount(50);
  const target = ledger.getByRole('button', { name: /Picked up block.*DPM-37\b/ });
  await target.focus();
  await page.keyboard.press('Enter');
  await expect(target).toHaveAttribute('aria-expanded', 'true');
  await expect(ledger.getByRole('button', { name: /Picked up block.*DPM-39\b/ })).toHaveAttribute(
    'aria-expanded',
    'false'
  );
  for (const width of [680, 320, 681, 1280]) {
    await page.setViewportSize({ width, height: 650 });
    const narrow = width <= 680;
    await expect(rows).toHaveCount(narrow ? 10 : 50);
    await expect(ledger.getByRole('status')).toHaveText(narrow ? '31–40 of 53' : '1–50 of 53');
    await expect(target).toBeFocused();
    await expect(target).toBeInViewport();
    await expect(target).toHaveAttribute('aria-expanded', 'true');
    await expect(target.locator('.amount')).toHaveCSS('font-variant-numeric', 'tabular-nums');
    expect(await ledger.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  }
  await expect(size).toHaveValue('50');
  await size.selectOption('25');
  await expect(ledger.getByRole('status')).toHaveText('26–50 of 53');
  await expect(target).toBeFocused();
  await ledger.getByRole('button', { name: 'Next page' }).click();
  await expect(ledger.getByRole('status')).toHaveText('51–53 of 53');
  await expect(rows.first()).toBeFocused();
  await expect(ledger.getByRole('button', { name: 'Next page' })).toBeDisabled();
  await ledger.getByRole('button', { name: 'Previous page' }).click();
  await expect(ledger.getByRole('status')).toHaveText('26–50 of 53');
  await expect(rows.first()).toBeFocused();
});

test('filters precede pagination and browser Back returns focus to the matching record', async ({
  page,
}) => {
  await page.goto('/redesign-gallery');
  const history = page.locator('app-history-examples');
  const search = history.getByRole('searchbox');
  await search.fill('picked');
  await expect(history.getByRole('status')).toHaveText('1–10 of 27');
  await history.getByRole('button', { name: 'Next page' }).click();
  await expect(history.getByRole('status')).toHaveText('11–20 of 27');
  const record = history.getByRole('button', { name: /DPM-37\b/ });
  await record.click();
  await expect(page).toHaveURL(/record=37/);
  await expect(record).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('Tab');
  await expect(record).not.toBeFocused();
  await page.goBack();
  await expect(search).toHaveValue('picked');
  await expect(history.getByRole('status')).toHaveText('11–20 of 27');
  await expect(record).toBeFocused();
  await expect(record).toHaveAttribute('aria-expanded', 'false');
  await page.goForward();
  await expect(record).toHaveAttribute('aria-expanded', 'true');
  await expect(record).toBeFocused();
  await search.fill('unused filter');
  await expect(history.getByRole('status')).toHaveText('No matching records.');
  await expect(search).toBeFocused();
  await history.getByRole('button', { name: 'Clear filter' }).click();
  await expect(search).toBeFocused();
  await expect(history.getByRole('status')).toHaveText('1–10 of 53');
});

test('deep links reveal their exact record and missing links never select a substitute', async ({
  page,
}) => {
  const ledger = page.locator('app-ledger');
  await page.goto('/redesign-gallery?record=37');
  await expect(ledger.getByRole('button', { name: /DPM-37\b/ })).toBeFocused();
  await expect(ledger.getByRole('status')).toHaveText('31–40 of 53');
  await page.goto('/redesign-gallery?record=private');
  await expect(ledger.getByText('This record is unavailable.')).toBeVisible();
  await expect(ledger.locator('[aria-expanded=true]')).toHaveCount(0);
  await expect(ledger).not.toContainText('private');
  await ledger.getByRole('button', { name: 'Back to records' }).click();
  await expect(ledger.getByText('This record is unavailable.')).toHaveCount(0);
  await expect(ledger).toBeFocused();
});
