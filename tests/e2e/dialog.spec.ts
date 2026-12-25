import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.clock.install();
  await page.goto('/redesign-gallery');
});

test('a named decision contains focus and ignores held Enter across open and cancel', async ({
  page,
}) => {
  const trigger = page.getByRole('button', { name: 'Review adjustment' });
  const dialog = page.getByRole('dialog', { name: 'Approve adjusted points?' });
  await trigger.focus();
  await page.keyboard.down('Enter');
  await expect(dialog).toHaveAccessibleDescription(/Sam Lee.*Dec 25.*\+2 pts.*\+3 pts/);
  await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused();
  await page.keyboard.down('Enter');
  await page.keyboard.up('Enter');
  await expect(dialog).toBeVisible();

  await page.keyboard.press('Tab');
  await expect(dialog.getByRole('button', { name: 'Approve +1 pt' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(dialog.getByRole('button', { name: 'Close modal' })).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(dialog.getByRole('button', { name: 'Approve +1 pt' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(trigger).toBeFocused();

  await page.keyboard.press('Enter');
  await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused();
  await page.keyboard.down('Enter');
  await expect(trigger).toBeFocused();
  await page.keyboard.down('Enter');
  await page.keyboard.up('Enter');
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
});

test('changed balance requires fresh review and a missing receipt locks approval', async ({
  page,
}) => {
  const sample = page.getByRole('region', { name: 'Approval and recovery' });
  const trigger = sample.getByRole('button', { name: 'Review adjustment' });
  const approve = page.getByRole('button', { name: 'Approve +1 pt' });
  await trigger.click();
  await approve.click();
  await expect(sample.getByRole('alert')).toContainText('Balance changed from +2 pts to +4 pts');
  await trigger.click();
  await expect(page.getByRole('dialog')).toHaveAccessibleDescription(/\+4 pts.*\+5 pts/);
  await approve.click();
  await expect(trigger).toBeDisabled();
  await expect(sample.getByRole('status')).toContainText('Approval unconfirmed');
  await page.clock.pauseAt(new Date(Date.now() + 5000));
  await sample.getByRole('button', { name: 'Check status' }).click();
  await page.clock.runFor(50);
  await expect(sample.getByRole('button', { name: 'Checking status…' })).toBeDisabled();
  await page.clock.runFor(1000);
  await expect(sample.getByRole('status')).toContainText('Approved');
  await expect(trigger).toBeDisabled();
});

test('a short, narrow viewport starts at the title and retains the gallery theme', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 300 });
  await page.getByRole('button', { name: 'Use dark theme' }).click();
  await page.getByRole('button', { name: 'Review adjustment' }).click();
  const dialog = page.getByRole('dialog', { name: 'Approve adjusted points?' });
  await expect(dialog).toHaveCSS('background-color', 'rgb(23, 34, 57)');
  expect(await dialog.evaluate((el) => el.closest('[aria-hidden=true]'))).toBeNull();
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  expect(
    await dialog.evaluate((el) => el.scrollHeight > el.clientHeight && el.scrollTop === 0)
  ).toBe(true);
  await expect(dialog.locator('[data-modal-title]')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Review adjustment' })).toBeFocused();
});
