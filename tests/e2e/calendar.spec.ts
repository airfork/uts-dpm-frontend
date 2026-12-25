import { expect, test } from '@playwright/test';

test.use({ timezoneId: 'Asia/Tokyo', viewport: { width: 320, height: 568 } });

test('Today and Yesterday use the Eastern day through both DST changes', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-03-09T04:05:00Z'));
  await page.goto('/redesign-gallery');
  const field = page.getByRole('textbox', { name: 'Service date', exact: true });
  const trigger = page.getByRole('button', { name: 'Choose service date', exact: true });
  const calendar = page.getByRole('dialog', { name: 'Service date calendar' });
  await trigger.click();
  await calendar.getByRole('button', { name: 'Yesterday' }).click();
  await expect(field).toHaveValue('03/08/2026');
  await page.clock.setFixedTime(new Date('2026-11-02T04:55:00Z'));
  await trigger.click();
  await calendar.getByRole('button', { name: 'Today' }).click();
  await expect(field).toHaveValue('11/01/2026');
  await trigger.click();
  await calendar.getByRole('button', { name: 'Yesterday' }).click();
  await expect(field).toHaveValue('10/31/2026');
});

test('keyboard navigation clamps month end, cancels or commits and restores focus', async ({
  page,
}) => {
  await page.emulateMedia({ forcedColors: 'active' });
  await page.goto('/redesign-gallery');
  const field = page.getByRole('textbox', { name: 'Service date', exact: true });
  await field.fill('01/31/2028');
  await field.press('ArrowDown');
  const calendar = page.getByRole('dialog', { name: 'Service date calendar' });
  await expect(calendar.getByRole('button', { name: 'January 31, 2028' })).toBeFocused();
  await page.keyboard.press('PageDown');
  const leapDay = calendar.getByRole('button', { name: 'February 29, 2028' });
  await expect(leapDay).toBeFocused();
  await expect(leapDay).toHaveCSS('outline-style', 'solid');
  await page.keyboard.press('ArrowRight');
  await expect(calendar.getByRole('button', { name: 'March 1, 2028' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(calendar).toBeHidden();
  await expect(field).toBeFocused();
  await expect(field).toHaveValue('01/31/2028');
  await field.press('Tab');
  const trigger = page.getByRole('button', { name: 'Choose service date', exact: true });
  await expect(trigger).toBeFocused();
  await trigger.press('Enter');
  await page.keyboard.press('PageUp');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Enter');
  await expect(field).toHaveValue('12/24/2027');
  await expect(trigger).toBeFocused();
});

test('an incomplete year survives blur with a linked error until corrected', async ({ page }) => {
  await page.goto('/redesign-gallery');
  const field = page.getByRole('textbox', { name: 'Service date', exact: true });
  await field.fill('01/31/2028');
  await field.fill('01/31/20');
  await field.press('Tab');
  await expect(field).toHaveValue('01/31/20');
  await expect(field).toHaveAttribute('aria-invalid', 'true');
  await expect(field).toHaveAccessibleDescription(/MM\/DD\/YYYY/);
  await field.fill('02/29/2028');
  await expect(field).toHaveAttribute('aria-invalid', 'false');
});

test('holding Enter does not pick a date or reopen the calendar after selection', async ({
  page,
}) => {
  await page.goto('/redesign-gallery');
  const trigger = page.getByRole('button', { name: 'Choose service date', exact: true });
  const calendar = page.getByRole('dialog', { name: 'Service date calendar' });
  await trigger.focus();
  await page.keyboard.down('Enter');
  await expect(calendar).toBeVisible();
  await page.keyboard.down('Enter');
  await page.keyboard.up('Enter');
  await expect(calendar).toBeVisible();
  await page.keyboard.down('Enter');
  await expect(calendar).toBeHidden();
  await page.keyboard.down('Enter');
  await page.keyboard.up('Enter');
  await expect(calendar).toBeHidden();
});

test('two-digit days remain together at twice the text size', async ({ page }) => {
  await page.goto('/redesign-gallery');
  await page.addStyleTag({ content: 'html {font-size: 200% !important}' });
  const field = page.getByRole('textbox', { name: 'Service date', exact: true });
  await field.fill('08/31/2026');
  await field.press('ArrowDown');
  const calendar = page.getByRole('dialog', { name: 'Service date calendar' });
  const last = calendar.getByRole('button', { name: 'August 31, 2026' });
  expect(
    await last.evaluate((button) => {
      const range = document.createRange();
      range.selectNodeContents(button);
      return range.getClientRects().length === 1 && button.scrollWidth <= button.clientWidth;
    })
  ).toBe(true);
  expect(await calendar.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
});
