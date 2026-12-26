import { API_URL, test, expect, control } from './fixtures/paired';
import { accounts, login, loginAsAdmin, signIn } from './fixtures/auth';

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
  await control('legacy-day');
  await control('restart');
  await page.goto('/autogen');
  await expect(page.getByText(/batch details are unavailable/i)).toBeVisible();
  await expect(page.getByRole('button', { name: /Submit .*DPM|Review submission/ })).toHaveCount(0);
  await expect(page.getByText(/no eligible shifts/i)).toHaveCount(0);
});

test('AutoGen restores confirmed matches after expiry but closes the confirmation', async ({
  page,
}) => {
  await page.clock.install();
  await login(page, accounts.SUPERVISOR.email);
  await page.getByRole('link', { name: 'AutoGen' }).click();
  await page.getByRole('button', { name: 'Match Ray Test' }).first().click();
  await page.getByRole('button', { name: 'Confirm Ray Test' }).click();
  const review = page.getByRole('button', { name: 'Review submission' });
  await review.click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.clock.fastForward(9 * 3600 * 1000);
  await expect(page).toHaveURL('/login');
  await expect(page.locator('app-autogen')).toHaveCount(0);
  expect(await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]))).not.toContain(
    'Ray Test'
  );
  await page.clock.setSystemTime(new Date());
  await signIn(page, accounts.SUPERVISOR.email);
  await expect(page).toHaveURL('/autogen');
  await expect(review).toBeEnabled();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('AutoGen checks the server after a lost reply without replaying the batch', async ({
  page,
}) => {
  await loginAsAdmin(page);
  let submissions = 0;
  let statusUrl = '';
  await page.route(API_URL + '/autogen/requests/*/execute', async (route) => {
    if (route.request().method() !== 'POST') return route.fallback();
    submissions++;
    statusUrl = route
      .request()
      .url()
      .replace(/\/execute$/, '');
    const result = await route.fetch({ maxRedirects: 0, maxRetries: 0 });
    expect(result.ok()).toBe(true);
    await route.abort('connectionreset');
  });
  await page.goto('/autogen');
  await page.getByRole('button', { name: 'Match Ray Test' }).first().click();
  await page.getByRole('button', { name: 'Confirm Ray Test' }).click();
  await page.getByRole('button', { name: 'Review submission' }).click();
  await page.getByRole('button', { name: 'Submit 20 DPMs for Dec 25' }).click();
  await expect(page.getByText('Submission unconfirmed')).toBeVisible();
  const checked = page.waitForResponse(
    (response) => response.url() === statusUrl && response.request().method() === 'GET'
  );
  await page.getByRole('button', { name: 'Check status' }).click();
  expect(await (await checked).json()).toMatchObject({
    status: 'APPLIED',
    result: { state: 'COMPLETE' },
  });
  await expect(page.getByRole('heading', { name: 'Batch submitted' })).toBeVisible();
  expect(submissions).toBe(1);
});

test('an interrupted catalog edit returns to the admin without persisting a private draft', async ({
  page,
}) => {
  await page.clock.install();
  await page.goto('/dpm?tab=edit');
  await expect(page).toHaveURL('/login');
  await signIn(page, accounts.ADMIN.email);
  await expect(page).toHaveURL('/dpm?tab=edit');
  await page.getByRole('button', { name: 'Edit group Type G' }).click();
  await page.getByLabel('Group name').fill('Private catalog draft');
  await page.getByRole('button', { name: 'Stage changes' }).click();
  await expect(
    page.getByRole('button', { name: 'Edit group Private catalog draft' })
  ).toBeVisible();
  await page.clock.fastForward(9 * 3600 * 1000);
  await expect(page).toHaveURL('/login');
  await expect(page.locator('app-edit-dpms')).toHaveCount(0);
  expect(await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]))).not.toContain(
    'Private catalog draft'
  );
  await page.clock.setSystemTime(new Date());
  await signIn(page, accounts.ADMIN.email);
  await expect(page).toHaveURL('/dpm?tab=edit');
  await expect(page.getByText(/restored your DPM type edits/i)).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Edit group Private catalog draft' })
  ).toBeVisible();
});
