import type { Page } from '@playwright/test';
import type { Roster } from '../../src/app/models/roster';
import { API_URL, control, expect, test } from './fixtures/paired';
import {
  login,
  loginAsAdmin,
  loginAsManager,
  logout,
  sessionHeaders,
  signIn,
} from './fixtures/auth';
import { reassignDriver } from './fixtures/roster';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const person = (page: Page, id: number) => page.locator('[data-person-id="' + id + '"]');
const selected = (page: Page) => page.locator('app-staff-history .record[aria-expanded=true]');
async function roster(page: Page) {
  const response = await page.request.get(API_URL + '/roster', {
    maxRedirects: 0,
    headers: await sessionHeaders(page),
  });
  expect(response.status()).toBe(200);
  return ((await response.json()) as Roster).rows;
}
async function fits(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true
  );
}

test('My Drivers restores focus, clears reassigned history and gives its new manager the earlier record', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await loginAsManager(page);
  await button(page, 'Menu').click();
  await page.getByRole('link', { name: 'My Drivers', exact: true }).click();
  await expect(person(page, 9)).toContainText('Account #9');
  await expect(person(page, 10)).toHaveCount(0);
  await page.locator('#userSearch').fill('Ray');
  await expect(person(page, 9)).toHaveCount(0);
  await fits(page);
  await person(page, 8).press('Enter');
  await expect(page.locator('app-staff-history .record')).toHaveCount(2);
  await page.goBack();
  await expect(page.locator('#userSearch')).toHaveValue('Ray');
  await expect(person(page, 8)).toBeFocused();
  await person(page, 8).press('Enter');
  await page.locator('.record').filter({ hasText: 'Pending' }).click();
  await expect(page).toHaveURL('/drivers/8?dpm=2');
  await expect(selected(page)).toContainText('Pending');
  await expect(page.locator('.extra:visible')).toContainText('DPM-2');
  await expect(page.getByRole('link', { name: 'Review in Approvals' })).toHaveCount(0);
  await expect(page.locator('app-user-form')).toHaveCount(0);
  await fits(page);
  await reassignDriver(page);
  await button(page, 'Refresh history').click();
  await expect(page.getByText('This history is unavailable.')).toBeVisible();
  await expect(page.locator('body')).not.toContainText('Ray Test');
  await page.goto('/drivers/8?dpm=2');
  await expect(page.getByText('This history is unavailable.')).toBeVisible();
  await page.getByRole('link', { name: 'Back to My Drivers' }).click();
  await expect(page.locator('#userSearch')).toBeVisible();
  await expect(person(page, 8)).toHaveCount(0);
  expect((await roster(page)).map((r) => r.id)).toEqual([9]);
  await logout(page);
  await page.goto('/drivers/8?dpm=1');
  await signIn(page, 'manager2@example.invalid');
  await expect(selected(page)).toContainText('Approved');
  await expect(page.locator('app-staff-history h1')).toContainText('Ray Test');
  await expect(page.locator('app-staff-history .record')).toHaveCount(2);
});

test('an older hidden event is reachable by ID across pages and reflow without revealing another account', async ({
  page,
}) => {
  await page.setViewportSize({ width: 768, height: 900 });
  await login(page, 'manager2@example.invalid');
  await page.goto('/drivers/10?dpm=3');
  await expect(selected(page)).toContainText('DPM-3 · Hidden');
  await expect(selected(page)).toBeFocused();
  await page.setViewportSize({ width: 320, height: 680 });
  await expect(selected(page)).toBeVisible();
  await fits(page);
  await page.locator('#history-status').selectOption('Approved');
  await expect(page.locator('.record')).toHaveCount(10);
  await expect(selected(page)).toHaveCount(0);
  await page.goto('/drivers/9?personId=10&dpm=3');
  await expect(page.getByText('This history is unavailable.')).toBeVisible();
  await expect(page.locator('app-staff-history h1')).toHaveCount(0);
});

test('admin explicitly assigns a new account by ID and opens pending work in Approvals', async ({
  page,
}) => {
  await loginAsAdmin(page);
  await page.goto('/users');
  await button(page, 'Create').click();
  await page.locator('#userEmail').fill('lee@example.invalid');
  await page.locator('#firstname').fill('Lee');
  await page.locator('#lastname').fill('New');
  await page.locator('#manager-select').fill('Morgan Brooks');
  const submit = page.locator('#submitButton');
  await expect(submit).toBeDisabled();
  await page.getByRole('option', { name: /Morgan Brooks/ }).click();
  const created = page.waitForResponse(
    (r) => r.url() === API_URL + '/users' && r.request().method() === 'POST'
  );
  await submit.click();
  const response = await created;
  expect(response.status()).toBe(201);
  expect(response.request().postDataJSON()).toMatchObject({ managerId: 4 });
  expect((await roster(page)).find((r) => r.name === 'Lee New')).toMatchObject({ managerId: 4 });
  await page.goto('/users/8?tab=dpms&dpm=2');
  await expect(selected(page)).toContainText('Pending');
  await page.getByRole('link', { name: 'Review in Approvals' }).click();
  await expect(page).toHaveURL('/approvals?dpm=2');
  await expect(page.getByTestId('review-detail')).toContainText('Ray Test');
});

test('a single transfer survives lost registration and execution replies with one reference', async ({
  page,
}) => {
  test.setTimeout(60000);
  await page.setViewportSize({ width: 320, height: 720 });
  await loginAsAdmin(page);
  await page.goto('/users/8');
  await page.getByRole('link', { name: 'Change manager' }).click();
  await expect(page).toHaveURL('/users/4/reassign?only=8');
  await expect(person(page, 8)).toBeChecked();
  await expect(page.locator('#transfer-role')).toHaveCount(0);
  await page.locator('#transfer-replacement').selectOption('5');
  const seen: string[] = [];
  await page.route(/\/transfers\/[^/]+\/(register|execute)$/, async (route) => {
    if (route.request().method() !== 'POST') return route.fallback();
    const response = await route.fetch({ maxRetries: 0, maxRedirects: 0 });
    const receipt = await response.json();
    seen.push(receipt.status + ':' + receipt.requestId);
    await route.abort('connectionreset');
  });
  await button(page, 'Review transfer').click();
  await expect(button(page, 'Check status')).toBeVisible();
  const receipt = page.locator('[data-request-id]');
  const reference = await receipt.getAttribute('data-request-id');
  expect(seen).toEqual(['REGISTERED:' + reference]);
  await page.reload();
  await expect(button(page, 'Review saved transfer')).toBeVisible();
  await expect(button(page, 'Confirm transfer')).toHaveCount(0);
  await button(page, 'Review saved transfer').click();
  await expect(receipt).toContainText('Ray Test');
  await expect(receipt).toContainText('1 pending');
  await fits(page);
  await button(page, 'Confirm transfer').click();
  await expect(button(page, 'Check status')).toBeVisible();
  await control('restart');
  await page.reload();
  await expect(receipt).toContainText('Transfer complete');
  await expect(receipt).toHaveAttribute('data-request-id', reference!);
  expect(seen).toEqual(['REGISTERED:' + reference, 'APPLIED:' + reference]);
  await button(page, 'Done').click();
  await expect(receipt).toHaveCount(0);
  expect((await roster(page)).find((p) => p.id === 8)).toMatchObject({
    managerId: 5,
    points: 4,
    pending: 1,
  });
});

test('a subset moves alone, then demotion transfers every remaining assignment including self', async ({
  page,
}) => {
  await loginAsAdmin(page);
  await reassignDriver(page, 4, 4);
  await page.goto('/users/4');
  await page.getByRole('link', { name: 'Reassign drivers' }).click();
  await page.locator('#transfer-search').fill('Alex');
  await person(page, 9).check();
  await page.locator('#transfer-replacement').selectOption('5');
  await button(page, 'Review transfer').click();
  await expect(page.locator('[data-request-id]')).toContainText('Account #9');
  await button(page, 'Confirm transfer').click();
  await expect(page.getByText('Transfer complete')).toBeVisible();
  await button(page, 'Done').click();
  expect(
    (await roster(page))
      .filter((p) => p.managerId === 4)
      .map((p) => p.id)
      .sort()
  ).toEqual([4, 8]);
  await page.locator('#transfer-role').selectOption('Supervisor');
  await expect(page.locator('#transfer-all')).toBeChecked();
  await expect(page.locator('#transfer-all')).toBeDisabled();
  await expect(person(page, 4)).toBeChecked();
  await page.locator('#transfer-replacement').selectOption('1');
  await button(page, 'Review transfer').click();
  await expect(page.locator('[data-request-id]')).toContainText(
    'All assigned accounts · 2 · 1 pending'
  );
  await button(page, 'Confirm transfer').click();
  await expect(page.getByText('Transfer complete')).toBeVisible();
  const rows = await roster(page);
  expect(rows.filter((p) => p.managerId === 4)).toEqual([]);
  expect(rows.find((p) => p.id === 4)).toMatchObject({ role: 'Supervisor', managerId: 1 });
  expect(rows.find((p) => p.id === 9)).toMatchObject({ managerId: 5 });
  expect(rows.find((p) => p.id === 8)).toMatchObject({ managerId: 1, points: 4, pending: 1 });
});

test('a competing reassignment invalidates the entire reviewed set', async ({ page }) => {
  await loginAsAdmin(page);
  await page.goto('/users/4/reassign');
  await page.locator('#transfer-all').check();
  await page.locator('#transfer-replacement').selectOption('1');
  await button(page, 'Review transfer').click();
  await expect(button(page, 'Confirm transfer')).toBeVisible();
  await reassignDriver(page);
  await button(page, 'Confirm transfer').click();
  await expect(page.getByText('Transfer not applied')).toBeVisible();
  const rows = await roster(page);
  expect(rows.find((p) => p.id === 8)?.managerId).toBe(5);
  expect(rows.find((p) => p.id === 9)?.managerId).toBe(4);
});

test('paging rechecks assignment before displaying older DPMs', async ({ page }) => {
  await login(page, 'manager2@example.invalid');
  await page.goto('/drivers/10');
  await expect(page.locator('.record')).toHaveCount(10);
  await reassignDriver(page, 10, 4);
  await button(page, 'Next page').click();
  await expect(page.getByText('This history is unavailable.')).toBeVisible();
  await expect(page.locator('.record')).toHaveCount(0);
  await expect(page.locator('body')).not.toContainText('Alex Kim');
});

test('retained manager read access cannot keep a former admin profile open', async ({ page }) => {
  await loginAsAdmin(page);
  const headers = await sessionHeaders(page);
  const rows = await roster(page);
  async function change(id: number, role: string, as: { Authorization: string }) {
    const response = await page.request.patch(API_URL + '/users/' + id, {
      maxRedirects: 0,
      headers: as,
      data: { role, revision: rows.find((row) => row.id === id)!.revision },
    });
    expect(response.status()).toBe(200);
  }
  await change(2, 'Admin', headers);
  const second = await page.request.post(API_URL + '/auth/login', {
    maxRedirects: 0,
    data: { username: 'jane@doe.com', password: 'testAccount' },
  });
  expect(second.status()).toBe(200);
  await page.goto('/users/4?tab=dpms');
  await expect(button(page, 'Refresh history')).toBeVisible();
  await expect(page.locator('main')).toContainText('manager@example.invalid');
  await change(1, 'Manager', { Authorization: 'Bearer ' + (await second.json()).token });
  const check = page.waitForResponse(
    (r) => r.url() === API_URL + '/roster/4/history' && r.request().method() === 'GET'
  );
  await button(page, 'Refresh history').click();
  expect((await check).status()).toBe(200);
  await expect(page.locator('body')).not.toContainText('manager@example.invalid');
  await expect(page.locator('app-user-form')).toHaveCount(0);
  await page.goto('/users/4');
  await expect(page).toHaveURL('/errors/403');
  await page.goto('/drivers/4');
  await expect(page.locator('app-staff-history h1')).toContainText('Morgan Brooks');
});

test('an expired admin session keeps a new user draft private to the same account', async ({
  page,
}) => {
  await page.clock.install();
  await loginAsAdmin(page);
  await page.goto('/users');
  await button(page, 'Create').click();
  const email = page.locator('#userEmail');
  await email.fill('unsent@example.invalid');
  await page.locator('#firstname').fill('Casey');
  await page.locator('#manager-select').fill('Morgan Brooks');
  await page.getByRole('option', { name: /Morgan Brooks/ }).click();
  expect(await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]))).not.toContain(
    'unsent@example.invalid'
  );
  await page.clock.fastForward(9 * 3600 * 1000);
  await expect(page).toHaveURL('/login');
  await expect(email).toHaveCount(0);
  await page.clock.setSystemTime(new Date());
  await signIn(page, 'test@account.com');
  await expect(page).toHaveURL('/users');
  await button(page, 'Create').click();
  await expect(email).toHaveValue('unsent@example.invalid');
  await expect(page.locator('#firstname')).toHaveValue('Casey');
  await page.locator('#lastname').fill('Grant');
  await expect(page.locator('#submitButton')).toBeEnabled();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});
