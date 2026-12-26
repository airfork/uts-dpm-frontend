import type { Page } from '@playwright/test';
import { API_URL, test, expect, control, mailbox } from './fixtures/paired';
import { accounts, login, logout, sessionHeaders, signIn } from './fixtures/auth';

const driver = accounts.DRIVER.email;
const replacement = 'Replacement access 4A';

async function accessLink(email: string, kind: 'SETUP' | 'RESET', index = 0) {
  const notices = (await mailbox()).filter((m) => m.to === email);
  const message = notices[index];
  expect(message?.subject).toBe(
    kind === 'SETUP' ? 'Welcome to UTS DPM' : 'Reset your UTS DPM password'
  );
  const link = message.text.match(/http:\/\/localhost:4200\/access#token=[A-Za-z0-9_-]{43}/)?.[0];
  expect(link).toBeTruthy();
  expect(message.html).toContain(link!);
  for (const part of [message.text, message.html]) {
    expect(part).not.toContain('testAccount');
    expect(part).not.toContain(replacement);
  }
  return link!;
}

async function requestLink(page: Page, email: string) {
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByRole('button', { name: 'Send link', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();
}

async function savePassword(page: Page) {
  await page.locator('#newPassword').fill(replacement);
  await page.locator('#confirmPassword').fill(replacement);
  await page.getByRole('button', { name: 'Save password' }).click();
  await expect(page).toHaveURL('/login');
  await expect(page.getByText(/Password saved/)).toBeVisible();
}

test('recovery preserves the driver link across mail navigation and revokes existing sessions only on save', async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 320, height: 680 });
  await page.goto('/?dpm=1');
  await expect(page).toHaveURL('/login');
  await page.getByRole('link', { name: 'Forgot your password?' }).click();
  await requestLink(page, driver);
  const link = await accessLink(driver, 'RESET');
  const scanner = await context.newPage();
  await scanner.goto(link);
  await expect(scanner.getByRole('heading', { name: 'Reset your password' })).toBeVisible();
  await scanner.close();
  const oldLogin = await page.request.post(API_URL + '/auth/login', {
    maxRedirects: 0,
    data: { username: driver, password: 'testAccount' },
  });
  expect(oldLogin.status()).toBe(200);
  const headers = { Authorization: 'Bearer ' + (await oldLogin.json()).token };
  await control('restart');
  const requests: string[] = [];
  page.on('request', (request) => requests.push(request.url()));
  await page.goto(link);
  await expect(page.getByRole('heading', { name: 'Reset your password' })).toBeVisible();
  await expect(page).toHaveURL('/access');
  const secret = link.split('token=')[1];
  expect(
    await page.evaluate(() => JSON.stringify([localStorage, sessionStorage, history.state]))
  ).not.toContain(secret);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await savePassword(page);
  expect(requests.some((url) => url.includes(secret))).toBe(false);
  expect(
    (await page.request.get(API_URL + '/auth/session', { maxRedirects: 0, headers })).status()
  ).toBe(401);
  await signIn(page, driver, replacement);
  await expect(page).toHaveURL('/?dpm=1');
  await expect(page.locator('app-ledger .extra:visible')).toBeVisible();
  await logout(page);
  await page.goto(link);
  await expect(page.getByText('Request a new link', { exact: true })).toBeVisible();
});

test('unknown address gets the same next step and an expired reset offers another link', async ({
  page,
}) => {
  await page.goto('/forgot');
  await requestLink(page, 'unknown@example.invalid');
  const heading = await page.getByRole('heading', { name: 'Check your email' }).innerText();
  expect(await mailbox()).toHaveLength(0);
  await page.goto('/forgot');
  await requestLink(page, driver);
  await expect(page.getByRole('heading', { name: heading })).toBeVisible();
  const link = await accessLink(driver, 'RESET');
  await control('advance-hour');
  await page.goto(link);
  await page.getByText('Request a new link', { exact: true }).click();
  await expect(page).toHaveURL('/forgot');
  await login(page, driver);
});

test('admin creation invites optional setup and a successful resend save retires both links', async ({
  page,
}) => {
  const email = 'casey@example.invalid';
  await login(page);
  const headers = await sessionHeaders(page);
  const created = await page.request.post(API_URL + '/users', {
    maxRedirects: 0,
    headers,
    data: {
      email,
      firstname: 'Casey',
      lastname: 'Grant',
      managerId: 4,
      role: 'Driver',
      fullTime: false,
    },
  });
  expect(created.status()).toBe(201);
  const names = await page.request.get(API_URL + '/users/names', { maxRedirects: 0, headers });
  const { id } = (await names.json()).find((u: { name: string }) => u.name === 'Casey Grant');
  const first = await accessLink(email, 'SETUP');
  await page.goto('/users/' + id + '?tab=detail-actions');
  await page.getByRole('button', { name: 'Resend setup link', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText(email);
  await dialog.getByRole('button', { name: 'Queue email' }).click();
  await expect(page.getByText('Setup email queued.', { exact: true })).toBeVisible();
  const second = await accessLink(email, 'SETUP', 1);
  expect(second).not.toBe(first);
  await logout(page);
  await control('advance-hour');
  await page.goto(second);
  await expect(page.getByRole('heading', { name: 'Set up your account' })).toBeVisible();
  await savePassword(page);
  await page.goto(first);
  await expect(page.getByText('Request a new link', { exact: true })).toBeVisible();
  await login(page, email, replacement, { expectedUrl: '/' });
});

test('admin reset confirms the target and opening the link never silently switches accounts', async ({
  page,
}) => {
  await login(page);
  const headers = await sessionHeaders(page);
  await page.goto('/users/8?tab=detail-actions');
  await page.getByRole('button', { name: 'Send reset link', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText(driver);
  await dialog.getByRole('button', { name: 'Queue email' }).click();
  await expect(page.getByText('Reset email queued.', { exact: true })).toBeVisible();
  const link = await accessLink(driver, 'RESET');
  await page.goto(link);
  await expect(page.locator('#newPassword')).toHaveCount(0);
  expect(await sessionHeaders(page)).toEqual(headers);
  await page.getByRole('button', { name: 'Sign out and continue' }).click();
  await savePassword(page);
  await signIn(page, driver, replacement);
  await expect(page).toHaveURL('/');
});

test('two open profiles cannot replace a newer recovery address or reuse a link for the old mailbox', async ({
  page,
  context,
}) => {
  await login(page);
  const headers = await sessionHeaders(page);
  await page.request.post(API_URL + '/auth/access/request', {
    maxRedirects: 0,
    data: { email: driver },
  });
  const link = await accessLink(driver, 'RESET');
  const other = await context.newPage();
  for (const tab of [page, other]) {
    await tab.goto('/users/8?tab=info');
    await expect(tab.locator('#userEmail')).toHaveValue(driver);
  }
  const target = API_URL + '/users/8';
  const update = async (tab: Page, email: string) => {
    await tab.locator('#userEmail').fill(email);
    const response = tab.waitForResponse(
      (r) => r.url() === target && r.request().method() === 'PATCH'
    );
    await tab.locator('#submitButton').click();
    return (await response).status();
  };
  expect(await update(page, 'new@example.invalid')).toBe(200);
  expect(await update(other, 'other@example.invalid')).toBe(409);
  await expect(other.getByText(/saved email changed/i)).toBeVisible();
  await expect(other.locator('#userEmail')).toHaveValue('other@example.invalid');
  const stale = await page.request.patch(target, {
    maxRedirects: 0,
    headers,
    data: { email: driver },
  });
  expect(stale.status()).toBe(409);
  const profile = await page.request.get(target + '/profile', { maxRedirects: 0, headers });
  expect(await profile.json()).toMatchObject({ email: 'new@example.invalid', addressRevision: 1 });
  const old = await page.request.post(API_URL + '/auth/access/check', {
    maxRedirects: 0,
    data: { token: link.split('token=')[1] },
  });
  expect(old.status()).toBe(410);
});
