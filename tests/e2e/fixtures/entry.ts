import { expect, type Page } from '@playwright/test';

export const send = (page: Page) =>
  page.getByRole('button', { name: 'Send for review', exact: true });

export async function fillEntry(page: Page, recipient = 10, block = 'RB17', start = '23:15') {
  const driver = page.getByRole('combobox', { name: 'Driver', exact: true });
  await driver.fill(recipient === 8 ? 'Ray' : 'Alex');
  await page.locator('#driver-option-' + recipient).click();
  const type = page.getByRole('combobox', { name: 'DPM type', exact: true });
  await type.fill('Voluntary');
  await page.locator('#type-option-3').click();
  await page.locator('#block').fill(block);
  await page.locator('#location').fill('OFF');
  await page.locator('#startTime').fill(start);
  await page.locator('#endTime').fill('01:30');
  await page.locator('#notes').fill('Overnight connection');
  await expect(page.locator('#endTime')).toHaveValue('0130');
}
