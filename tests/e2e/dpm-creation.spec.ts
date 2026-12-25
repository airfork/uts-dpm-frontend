import { API_URL, test, expect } from './fixtures/paired';
import { loginAsAdmin, sessionHeaders } from './fixtures/auth';

test.describe('DPM creation in the existing form', () => {
  test.beforeEach(async ({ page }) => {
    await loginAsAdmin(page);
    const names = page.waitForResponse(
      (response) =>
        response.url() === API_URL + '/users/names' && response.request().method() === 'GET'
    );
    await page.getByRole('link', { name: 'New DPM' }).click();
    await expect(page).toHaveURL('/dpm');
    await expect(page.getByRole('heading', { name: 'DPM Management' })).toBeVisible();
    expect((await names).status()).toBe(200);
    await expect(page.getByLabel('DPM Type', { exact: true })).toBeVisible();
  });

  test('admin tabs follow the editor bookmark and Back on the same page', async ({ page }) => {
    await expect(page.getByRole('tab', { name: 'New' })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Edit' })).toBeVisible();
    await page.getByRole('button', { name: 'Administration' }).click();
    await page.getByRole('link', { name: 'DPM types' }).click();
    await expect(page).toHaveURL('/dpm?tab=edit');
    await expect(page.getByRole('button', { name: 'Add Group' })).toBeVisible();
    await expect(page.getByLabel('Driver Name')).toBeHidden();
    await page.getByRole('button', { name: 'Add Group' }).click();
    await page.locator('app-button:has(.pi-refresh) button').first().click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.goBack();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page).toHaveURL('/dpm');
    await expect(page.getByLabel('Driver Name')).toBeVisible();
  });

  test('required and invalid fields explain why submission is disabled', async ({ page }) => {
    const submit = page.getByRole('button', { name: 'Submit', exact: true });
    await expect(submit).toBeDisabled();
    await page.getByLabel('Block Name').focus();
    await page.getByLabel('Start Time').fill('2460');
    await expect(page.getByText('Block is required')).toBeVisible();
    await expect(page.getByText(/not a valid time/)).toBeVisible();
    await page.getByLabel('Start Time').fill('0600');
    await expect(page.getByText(/not a valid time/)).toHaveCount(0);
    await expect(submit).toBeDisabled();
  });

  test('the directory distinguishes only duplicate names and autocomplete selects a unique driver', async ({
    page,
  }) => {
    const response = await page.request.get(API_URL + '/users/names', {
      headers: await sessionHeaders(page),
    });
    expect(await response.json()).toEqual(
      expect.arrayContaining([
        { id: 8, name: 'Ray Test' },
        { id: 9, name: 'Alex Kim', distinguishingLabel: 'Account #9' },
        { id: 10, name: 'Alex Kim', distinguishingLabel: 'Account #10' },
      ])
    );
    const driver = page.getByLabel('Driver Name');
    await driver.fill('Ray');
    const list = page.getByRole('listbox');
    await expect(list).toBeVisible();
    await list.getByRole('option', { name: 'Ray Test' }).click();
    await expect(driver).toHaveValue('Ray Test');
    await expect(list).toBeHidden();
  });

  test('submitting creates exactly one pending review and resets the form', async ({ page }) => {
    const driver = page.getByLabel('Driver Name');
    await driver.fill('Ray');
    await page.getByRole('option', { name: 'Ray Test' }).click();
    await page.getByLabel('Block Name').fill('EB3');
    await page.getByLabel('Location').fill('OFF');
    await page.getByLabel('Start Time').fill('0600');
    await page.getByLabel('End Time').fill('1000');
    await page.getByLabel('Additional Notes').fill('Paired browser entry');
    const submit = page.getByRole('button', { name: 'Submit', exact: true });
    const [created] = await Promise.all([
      page.waitForResponse(
        (response) => response.url() === API_URL + '/dpms' && response.request().method() === 'POST'
      ),
      submit.click(),
    ]);
    expect(created.status()).toBe(201);
    await expect(driver).toHaveValue('');
    await expect(submit).toBeDisabled();
    const queue = await page.request.get(API_URL + '/dpms/approvals', {
      headers: await sessionHeaders(page),
    });
    expect(queue.status()).toBe(200);
    const { content } = await queue.json();
    expect(content).toHaveLength(2);
    expect(content).toContainEqual(
      expect.objectContaining({
        driver: 'Ray Test',
        block: 'EB3',
        location: 'OFF',
        notes: 'Paired browser entry',
      })
    );
    expect(content).toContainEqual(expect.objectContaining({ id: 2, block: 'EB2' }));
  });
});
