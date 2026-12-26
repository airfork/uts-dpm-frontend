import type { Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import {
  accounts,
  login,
  loginAsAdmin,
  loginAsManager,
  sessionHeaders,
  signIn,
} from './fixtures/auth';
import { API_URL, control, expect, test } from './fixtures/paired';

const preview = API_URL + '/datagen/preview';
const download = API_URL + '/datagen/download';

async function excel(page: Page, name: RegExp) {
  const filename = page.locator('#filename');
  await expect(filename).toContainText(name);
  const file = page.waitForEvent('download');
  await page.locator('#download').click();
  const saved = await file;
  if (test.info().config.metadata['rehearsal']) {
    await saved.saveAs(test.info().outputPath(saved.suggestedFilename()));
  }
  await expect(filename).toContainText(saved.suggestedFilename());
  expect((await readFile(await saved.path())).subarray(0, 4)).toEqual(Buffer.from('PK\x03\x04'));
}

test('analyst reviews Eastern dates and the correct columns before downloading each file', async ({
  page,
}) => {
  await login(page, accounts.ANALYST.email);
  await expect(page.locator('#sheetName')).toContainText('14 DPMs');
  await expect(page.locator('#sheetSummary')).toContainText('All users');
  await expect(page.locator('tbody tr')).toHaveCount(5);
  await expect(page.locator('th[aria-sort="descending"]')).toContainText('Created');
  await page.locator('details summary').click();
  await expect(page.locator('details')).toContainText('Submitter ID');
  await excel(page, /DPMs-all-users-created-2026-11-26_to_2026-12-25\.xlsx/);
  await page.locator('#basis').selectOption('SERVICE');
  await expect(page.locator('#sheetName')).toContainText('2 DPMs');
  await expect(page.locator('tbody')).toContainText('Pending');
  await expect(page.locator('tbody')).toContainText('12/24/2026');
  await expect(page.locator('tbody')).toContainText('12/25/2026');
  await page.locator('#preset').selectOption('LAST_MONTH');
  await expect(page.locator('#sheetName')).toContainText('12 DPMs');
  await page.getByRole('button', { name: 'User balances', exact: true }).click();
  await expect(page.locator('#basis')).toHaveCount(0);
  await expect(page.locator('#preset')).toHaveCount(0);
  await expect(page.locator('#sheetName')).toContainText('11 users');
  await excel(page, /User-balances-all-users-2026-12-25_120000-ET\.xlsx/);
});

test('a partial year cannot revive All dates or widen a custom report on a phone', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await login(page, accounts.ANALYST.email);
  await page.locator('#preset').selectOption('ALL');
  await expect(page.locator('#sheetName')).toContainText('15 DPMs');
  await page.locator('#preset').selectOption('CUSTOM');
  const from = page.locator('#from');
  const through = page.locator('#through');
  await from.fill('12/25/2026');
  await expect(page.locator('#filename')).toContainText('2026-12-25_to_end');
  const requests: string[] = [];
  page.on('request', (req) => {
    if ([preview, download].includes(req.url()) && req.method() === 'POST')
      requests.push(req.url());
  });
  await from.fill('12/25/20');
  await from.press('Tab');
  await expect(from).toHaveValue('12/25/20');
  await expect(page.locator('#from-error')).toContainText('Finish the From date');
  await through.fill('12/24/2026');
  await expect(page.locator('#download')).toBeDisabled();
  await expect(page.locator('table')).toHaveCount(0);
  await expect(page.locator('#filename')).toHaveCount(0);
  await from.fill('12/25/2026');
  await from.press('Tab');
  await expect(page.getByText(/From must be on or before Through/).first()).toBeVisible();
  await expect(page.locator('#download')).toBeDisabled();
  expect(requests).toEqual([]);
  await from.clear();
  await expect(page.locator('#filename')).toContainText('start_to_2026-12-24');
  await expect(page.locator('#sheetName')).toContainText('12 DPMs');
  await through.fill('12/01/2025');
  await expect(page.locator('#download')).toBeDisabled();
  await page.getByRole('button', { name: 'Show all dates' }).click();
  await expect(page.locator('#sheetName')).toContainText('15 DPMs');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test('a late preview cannot replace a newer selection', async ({ page }) => {
  await loginAsAdmin(page);
  await page.goto('/datagen');
  await expect(page.locator('#sheetName')).toContainText('14 DPMs');
  let release!: () => void;
  const delay = new Promise<void>((resolve) => (release = resolve));
  let arrived!: () => void;
  const held = new Promise<void>((resolve) => (arrived = resolve));
  await page.route(preview, async (route) => {
    if (route.request().method() !== 'POST' || route.request().postDataJSON().range !== 'ALL')
      return route.continue();
    const response = await route.fetch({ maxRedirects: 0 });
    arrived();
    await delay;
    await route.fulfill({ response });
  });
  await page.locator('#preset').selectOption('ALL');
  await held;
  try {
    await page.getByRole('button', { name: 'User balances', exact: true }).click();
    await expect(page.locator('#filename')).toContainText('User-balances');
  } finally {
    release();
  }
  await excel(page, /User-balances-all-users/);
});

test('an expired preview refreshes but never downloads until confirmed again', async ({ page }) => {
  await login(page, accounts.ANALYST.email);
  await page.locator('#basis').selectOption('SERVICE');
  await expect(page.locator('#sheetName')).toContainText('2 DPMs');
  await control('advance-hour');
  const downloads: string[] = [];
  page.on('download', (file) => downloads.push(file.suggestedFilename()));
  const stale = page.waitForResponse(
    (r) => r.url() === download && r.request().method() === 'POST'
  );
  await page.locator('#download').click();
  expect((await stale).status()).toBe(409);
  await expect(page.getByText(/Review the updated preview/).first()).toBeVisible();
  await expect(page.locator('#download')).toBeEnabled();
  expect(downloads).toEqual([]);
  await excel(page, /DPMs-all-users-service/);
  expect(downloads).toHaveLength(1);
});

test('a transfer after review retires the old manager file and refreshes their roster', async ({
  page,
}) => {
  await loginAsManager(page);
  await page.goto('/datagen');
  await expect(page.locator('#sheetName')).toContainText('2 DPMs');
  await expect(page.locator('#sheetSummary')).toContainText('My drivers');
  await page.getByRole('button', { name: 'User balances', exact: true }).click();
  await expect(page.locator('#filename')).toContainText('User-balances-my-drivers');
  await expect(page.locator('tbody')).toContainText('Ray Test');
  const auth = await page.request.post(API_URL + '/auth/login', {
    maxRedirects: 0,
    data: { username: accounts.ADMIN.email, password: 'testAccount' },
  });
  const headers = { Authorization: 'Bearer ' + (await auth.json()).token };
  const roster = await page.request.get(API_URL + '/roster', { maxRedirects: 0, headers });
  const rows: { id: number; revision: number }[] = (await roster.json()).rows;
  const revision = (id: number) => rows.find((row) => row.id === id)!.revision;
  const path = API_URL + '/roster/transfers/' + randomUUID();
  const register = await page.request.post(path + '/register', {
    maxRedirects: 0,
    headers,
    data: {
      sourceId: 4,
      sourceRevision: revision(4),
      replacementId: 5,
      replacementRevision: revision(5),
      all: false,
      role: null,
      rows: [{ id: 8, revision: revision(8), pending: 1 }],
    },
  });
  expect((await register.json()).status).toBe('REGISTERED');
  const execute = await page.request.post(path + '/execute', { maxRedirects: 0, headers });
  expect((await execute.json()).status).toBe('APPLIED');
  const stale = page.waitForResponse(
    (r) => r.url() === download && r.request().method() === 'POST'
  );
  await page.locator('#download').click();
  expect((await stale).status()).toBe(409);
  await expect(page.locator('tbody tr')).toHaveCount(1);
  await expect(page.locator('tbody')).toContainText('Alex Kim');
  await expect(page.locator('tbody')).not.toContainText('Ray Test');
  await excel(page, /User-balances-my-drivers/);
  for (const old of ['dpms', 'users']) {
    const retired = await page.request.get(API_URL + '/datagen/' + old, {
      maxRedirects: 0,
      headers: await sessionHeaders(page),
    });
    expect(retired.status()).toBe(410);
    expect(retired.headers()['content-disposition']).toBeUndefined();
  }
});

test('same-account sign-in restores unfinished filters without restoring an old file', async ({
  page,
}) => {
  await page.clock.install();
  await login(page, accounts.ANALYST.email);
  await page.locator('#basis').selectOption('SERVICE');
  await page.locator('#preset').selectOption('CUSTOM');
  await page.locator('#from').fill('11/02/20');
  await page.locator('#from').press('Tab');
  await page.clock.fastForward(9 * 3600 * 1000);
  await expect(page).toHaveURL('/login');
  await page.clock.setSystemTime(new Date());
  await signIn(page, accounts.ANALYST.email);
  await expect(page).toHaveURL('/datagen');
  await expect(page.locator('#basis')).toHaveValue('SERVICE');
  await expect(page.locator('#from')).toHaveValue('11/02/20');
  await expect(page.locator('#download')).toBeDisabled();
  await page.getByRole('button', { name: 'Review filters' }).click();
  await expect(page.locator('#from')).toBeFocused();
  await page.locator('#from').fill('11/02/2026');
  await expect(page.locator('#sheetName')).toContainText('14 DPMs');
});
