import { API_URL, test, expect, control } from './fixtures/paired';
import { accounts, login, loginAsAdmin, sessionHeaders, signIn } from './fixtures/auth';

test('idle expiry conceals the draft and restores it only to the same account', async ({
  page,
}) => {
  await page.clock.install();
  await login(page, accounts.SUPERVISOR.email, 'testAccount', { expectedUrl: '/dpm' });
  await page.getByRole('combobox', { name: 'Driver', exact: true }).fill('Ray');
  await page.getByRole('option', { name: 'Ray Test' }).click();
  await page.locator('#block').fill('AB12');
  await page.locator('#notes').fill('Confidential draft');
  expect(await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]))).not.toContain(
    'Confidential draft'
  );
  await page.clock.fastForward(9 * 3600 * 1000);
  await expect(page).toHaveURL('/login');
  await expect(page.locator('textarea')).toHaveCount(0);
  await page.clock.setSystemTime(new Date());
  await signIn(page, accounts.SUPERVISOR.email);
  await expect(page).toHaveURL('/dpm');
  await expect(page.locator('#block')).toHaveValue('AB12');
  await expect(page.locator('#driver-choice')).toContainText('Ray Test');
  await expect(page.locator('#notes')).toHaveValue('Confidential draft');
  await page.clock.fastForward(9 * 3600 * 1000);
  await expect(page).toHaveURL('/login');
  await page.clock.setSystemTime(new Date());
  await signIn(page, accounts.ADMIN.email);
  await expect(page).toHaveURL('/approvals');
  await page.getByRole('link', { name: 'New DPM' }).click();
  await expect(page.locator('#notes')).toHaveValue('');
});

test('changing accounts in another tab retires the former tab and its draft', async ({
  page,
  context,
}) => {
  await login(page, accounts.SUPERVISOR.email, 'testAccount', { expectedUrl: '/dpm' });
  await page.locator('#notes').fill('Private in this tab');
  const other = await context.newPage();
  await other.goto('/');
  await other.getByRole('button', { name: 'Account', exact: true }).click();
  await other.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL('/login');
  await signIn(other, accounts.DRIVER.email);
  await expect(other).toHaveURL('/');
  await expect(page.locator('textarea')).toHaveCount(0);
  await page.reload();
  await expect(page).toHaveURL('/');
  await expect(page.getByRole('link', { name: 'New DPM' })).toHaveCount(0);
});

test('an occupied legacy day shows unavailable details after API restart', async ({ page }) => {
  await loginAsAdmin(page);
  const headers = await sessionHeaders(page);
  const submitted = await page.request.post(API_URL + '/autogen/submit', { headers });
  expect(submitted.ok()).toBe(true);
  await control('restart');
  await page.goto('/autogen');
  await expect(page.getByText(/batch details are unavailable/i)).toBeVisible();
  await expect(page.getByRole('button', { name: /Submit .*DPM/ })).toHaveCount(0);
  await expect(page.getByText('No DPMs Detected')).toHaveCount(0);
});

test('AutoGen checks the server after a lost reply without replaying the batch', async ({
  page,
}) => {
  await loginAsAdmin(page);
  let submissions = 0;
  await page.route(API_URL + '/autogen/submit', async (route) => {
    if (route.request().method() !== 'POST') return route.fallback();
    submissions++;
    const result = await route.fetch({ maxRetries: 0 });
    expect(result.ok()).toBe(true);
    await route.abort('connectionreset');
  });
  await page.goto('/autogen');
  await page.getByRole('button', { name: /Submit .*DPM/ }).click();
  await page.getByRole('button', { name: 'Check status' }).click();
  await expect(page.getByText(/batch details are unavailable/i)).toBeVisible();
  expect(submissions).toBe(1);
});
