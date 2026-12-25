import { API_URL, test, expect, control } from './fixtures/paired';
import { accounts, login, loginAsAdmin, sessionHeaders, signIn } from './fixtures/auth';

test('idle expiry conceals the draft and restores it only to the same account', async ({
  page,
}) => {
  await page.clock.install();
  await login(page, accounts.SUPERVISOR.email, 'testAccount', { expectedUrl: '/dpm' });
  await page.getByLabel('Driver Name').fill('Ray');
  await page.getByRole('option', { name: 'Ray Test' }).click();
  await page.getByLabel('Block Name').fill('AB12');
  await page.getByLabel('Additional Notes').fill('Confidential draft');
  expect(await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]))).not.toContain(
    'Confidential draft'
  );
  await page.clock.fastForward(9 * 3600 * 1000);
  await expect(page).toHaveURL('/login');
  await expect(page.locator('textarea')).toHaveCount(0);
  await page.clock.setSystemTime(new Date());
  await signIn(page, accounts.SUPERVISOR.email);
  await expect(page).toHaveURL('/dpm');
  await expect(page.getByLabel('Block Name')).toHaveValue('AB12');
  await expect(page.getByLabel('Driver Name')).toHaveValue('');
  await expect(page.getByLabel('Additional Notes')).toHaveValue('Confidential draft');
  await page.clock.fastForward(9 * 3600 * 1000);
  await expect(page).toHaveURL('/login');
  await page.clock.setSystemTime(new Date());
  await signIn(page, accounts.ADMIN.email);
  await expect(page).toHaveURL('/approvals');
  await page.getByRole('link', { name: 'New DPM' }).click();
  await expect(page.getByLabel('Additional Notes')).toHaveValue('');
});

test('changing accounts in another tab retires the former tab and its draft', async ({
  page,
  context,
}) => {
  await login(page, accounts.SUPERVISOR.email, 'testAccount', { expectedUrl: '/dpm' });
  await page.getByLabel('Additional Notes').fill('Private in this tab');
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

test('loss after real commit survives restart and the owner can verify the pending row', async ({
  page,
}) => {
  await loginAsAdmin(page);
  const headers = await sessionHeaders(page);
  let committed = 0;
  await page.route(API_URL + '/dpms', async (route) => {
    if (route.request().method() !== 'POST') return route.fallback();
    const response = await route.fetch({ maxRetries: 0 });
    committed = response.status();
    await route.abort('connectionreset');
  });
  await page.getByRole('link', { name: 'New DPM' }).click();
  await page.getByLabel('Driver Name').fill('Ray');
  await page.getByRole('option', { name: 'Ray Test' }).click();
  await page.getByLabel('Block Name').fill('RB17');
  await page.getByLabel('Location').fill('OFF');
  await page.getByLabel('Start Time').fill('2315');
  await page.getByLabel('End Time').fill('0130');
  await page.getByLabel('Additional Notes').fill('Connection dropped');
  await page.getByRole('button', { name: 'Submit', exact: true }).click();
  await expect.poll(() => committed).toBe(201);
  await expect(page.getByText(/outcome is unconfirmed/i)).toBeVisible();
  await page.getByRole('link', { name: 'Approvals' }).click();
  await page.getByRole('link', { name: 'New DPM' }).click();
  await expect(page.getByText(/Your unsent New DPM/)).toHaveCount(0);
  await expect(page.getByText(/Check with a manager/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Submit', exact: true })).toBeDisabled();
  expect((await control('restart')).mail).toBe(0);
  const approval = await page.request.get(API_URL + '/dpms/approvals', { headers });
  expect(approval.status()).toBe(200);
  const rows = (await approval.json()).content;
  expect(rows.filter((row: { block: string }) => row.block === 'RB17')).toEqual([
    expect.objectContaining({ notes: 'Connection dropped', driver: 'Ray Test' }),
  ]);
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

test('late directory results and late success survive navigation safely', async ({ page }) => {
  await loginAsAdmin(page);
  let finishNames!: () => void;
  const names = new Promise<void>((resolve) => (finishNames = resolve));
  await page.route(API_URL + '/users/names', async (route) => {
    await names;
    await route.continue();
  });
  let finishPost!: () => void;
  const post = new Promise<void>((resolve) => (finishPost = resolve));
  let status = 0;
  await page.route(API_URL + '/dpms', async (route) => {
    if (route.request().method() !== 'POST') return route.fallback();
    const response = await route.fetch({ maxRetries: 0 });
    status = response.status();
    await post;
    await route.fulfill({ response });
  });
  await page.getByRole('link', { name: 'New DPM' }).click();
  await page.getByLabel('Driver Name').fill('Ray');
  finishNames();
  await page.getByRole('option', { name: 'Ray Test' }).click();
  await page.getByLabel('Block Name').fill('RB18');
  await page.getByLabel('Location').fill('OFF');
  await page.getByLabel('Start Time').fill('2315');
  await page.getByLabel('End Time').fill('0130');
  await page.getByRole('button', { name: 'Submit', exact: true }).click();
  await expect.poll(() => status).toBe(201);
  await page.getByRole('link', { name: 'Approvals' }).click();
  await expect(page).toHaveURL('/approvals');
  finishPost();
  await expect(page.getByText('DPM Created')).toBeVisible();
  await page.getByRole('link', { name: 'New DPM' }).click();
  await expect(page.getByLabel('Block Name')).toHaveValue('');
  await expect(page.getByText(/Your unsent New DPM/)).toHaveCount(0);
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
