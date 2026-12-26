import { randomUUID } from 'node:crypto';
import type { Page } from '@playwright/test';
import { API_URL, test, expect, mailbox, control } from './fixtures/paired';
import { loginAsAdmin, sessionHeaders } from './fixtures/auth';
import type { AdminJob } from '../../src/app/models/admin-job';
import type { StaffHistory } from '../../src/app/models/roster';

const home = '/users/point-balances';
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
async function get<T>(page: Page, path: string): Promise<T> {
  const res = await page.request.get(API_URL + path, {
    maxRedirects: 0,
    headers: await sessionHeaders(page),
  });
  expect(res.status()).toBe(200);
  return res.json();
}
const history = (page: Page) => get<StaffHistory>(page, '/roster/8/history');
const statusOf = (page: Page, id: string) => get<AdminJob>(page, '/admin-jobs/' + id);
async function onlyJob(page: Page) {
  const jobs = await get<AdminJob[]>(page, '/admin-jobs');
  expect(jobs).toHaveLength(1);
  return statusOf(page, jobs[0].requestId);
}
async function fits(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true
  );
}
async function profileAction(page: Page, id: number, name: string) {
  await page.goto('/users/' + id);
  await page.getByRole('tab', { name: 'Actions' }).click();
  await page.getByRole('link', { name, exact: true }).click();
}

test('searching the reset preview preserves its full scope and the next approval counts', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await loginAsAdmin(page);
  await page.goto(home);
  await button(page, 'Review reset').click();
  await expect(page.locator('main')).toContainText('10 eligible accounts');
  await page.getByRole('searchbox').fill('Ray Test');
  await expect(page.locator('main')).toContainText('Ray Test');
  await expect(page.locator('main')).toContainText('10 eligible accounts');
  await fits(page);
  const confirmation = page.locator('#confirmation');
  await confirmation.fill('reset');
  await button(page, 'Reset part-time balances').click();
  await expect(confirmation).toBeFocused();
  expect((await onlyJob(page)).status).toBe('REGISTERED');
  await confirmation.fill('RESET');
  await button(page, 'Reset part-time balances').click();
  await expect(page.getByRole('heading', { name: 'Balances reset' })).toBeVisible();
  expect((await onlyJob(page)).impact).toMatchObject({
    total: 10,
    changed: 2,
    zero: 8,
    pending: 1,
    hidden: 13,
    recent: 13,
  });
  const result = await history(page);
  expect(result.person).toMatchObject({ points: 0, pending: 1 });
  expect(result.rows.find((row) => row.id === 1)).toMatchObject({
    status: 'Hidden',
    reset: { actorId: 1 },
  });
  expect(await mailbox()).toEqual([]);
  await page.goto('/users/8?tab=dpms&dpm=1');
  await expect(page.locator('app-ledger .extra:visible')).toContainText('Part-time balance reset');
  await expect(button(page, 'Reverse approval')).toHaveCount(0);
  const headers = await sessionHeaders(page);
  const base = API_URL + '/dpms/decisions/' + randomUUID();
  const registration = await page.request.post(base + '/register', {
    maxRedirects: 0,
    headers,
    data: {
      eventId: 2,
      recipientId: 8,
      eventRevision: 0,
      accountRevision: result.person.revision,
      decision: 'APPROVE',
      agedOut: false,
      proposedPoints: -1,
    },
  });
  expect(await registration.json()).toMatchObject({ status: 'REGISTERED' });
  const approved = await page.request.post(base + '/execute', { maxRedirects: 0, headers });
  expect(await approved.json()).toMatchObject({ status: 'APPLIED', balanceAfter: -1 });
  expect((await history(page)).person).toMatchObject({ points: -1, pending: 0 });
});

test('deleting a reviewer transfers all remaining reports and preserves the original submitter', async ({
  page,
}) => {
  await page.setViewportSize({ width: 768, height: 820 });
  await loginAsAdmin(page);
  await profileAction(page, 4, 'Delete account');
  await expect(button(page, 'Review deletion')).toBeDisabled();
  await page.locator('main select').selectOption('5');
  await button(page, 'Review deletion').click();
  await expect(page.locator('#confirmation')).toBeVisible();
  for (const name of ['Ray Test', 'Alex Kim', 'Robin Patel', 'manager@example.invalid'])
    await expect(page.locator('main')).toContainText(name);
  await fits(page);
  await page.locator('#confirmation').fill('manager2@example.invalid');
  await button(page, 'Delete account').click();
  await expect(page.locator('#confirmation')).toBeFocused();
  await page.locator('#confirmation').fill('manager@example.invalid');
  await button(page, 'Delete account').click();
  await expect(page.getByRole('heading', { name: 'Account deleted' })).toBeVisible();
  expect((await onlyJob(page)).impact).toMatchObject({
    deleted: 0,
    surviving: 2,
    total: 2,
    pending: 1,
  });
  const result = await history(page);
  expect(result.person).toMatchObject({ managerId: 5, points: 4, pending: 1 });
  expect(result.rows).toHaveLength(2);
  for (const row of result.rows)
    expect(row).toMatchObject({ authorName: 'Morgan Brooks', authorId: 4 });
  await page.goto('/users/8?tab=dpms&dpm=2');
  await expect(page.locator('app-ledger .extra:visible')).toContainText(
    'Morgan Brooks · Account #4'
  );
  expect(await mailbox()).toEqual([]);
});

test('lost individual email result reopens after restart without a second message', async ({
  page,
}) => {
  test.setTimeout(60000);
  await loginAsAdmin(page);
  await profileAction(page, 8, 'Email balance');
  await button(page, 'Review email').click();
  await expect(page.locator('main')).toContainText('driver@example.invalid');
  await page.route(/\/admin-jobs\/[^/]+\/execute$/, async (route) => {
    if (route.request().method() !== 'POST') return route.fallback();
    const response = await route.fetch({ maxRedirects: 0, maxRetries: 0 });
    expect(response.status()).toBe(200);
    await route.abort('connectionreset');
  });
  await button(page, 'Send balances').click();
  await expect(button(page, 'Check status')).toBeVisible();
  const job = await onlyJob(page);
  expect(job.input).toEqual({ kind: 'EMAIL', targetId: 8, audience: 'INDIVIDUAL' });
  await control('restart');
  await page.goto(home + '?job=' + job.requestId);
  await expect(page.getByRole('heading', { name: 'Email progress' })).toBeVisible();
  await expect(button(page, 'Send balances')).toHaveCount(0);
  expect((await onlyJob(page)).messages).toMatchObject([
    { recipientId: 8, status: 'ACCEPTED', attempt: 1 },
  ]);
  const mail = await mailbox();
  expect(mail).toHaveLength(1);
  expect(mail[0]).toMatchObject({
    subject: 'Your UTS point balance',
    to: 'driver@example.invalid',
  });
  for (const body of [mail[0].text, mail[0].html]) {
    expect(body).toContain('+4 points');
    expect(body).toContain('View recent DPMs');
  }
});

test('bulk mail includes zero, keeps uncertain outcomes and retries only the rejected message', async ({
  page,
}) => {
  test.setTimeout(60000);
  await page.setViewportSize({ width: 320, height: 740 });
  await loginAsAdmin(page);
  await control('mixed-mail');
  await page.goto(home);
  await expect(page.locator('#audience')).toHaveValue('ALL');
  await button(page, 'Review email').click();
  await expect(page.locator('main')).toContainText('11 recipients');
  await fits(page);
  await button(page, 'Send balances').click();
  await expect(page.getByRole('heading', { name: 'Email progress' })).toBeVisible();
  await control('drain');
  const job = await onlyJob(page);
  const retry = job.messages!.find((row) => row.recipientId === 8)!;
  expect(retry.status).toBe('FAILED');
  expect(job.messages!.find((row) => row.recipientId === 9)!.status).toBe('UNCONFIRMED');
  await page.goto(home + '?job=' + job.requestId);
  await expect(page.getByRole('button', { name: /Retry for account/ })).toHaveCount(1);
  await fits(page);
  await button(page, 'Retry for account #8').click();
  await expect(button(page, 'Retry for account #8')).toHaveCount(0);
  await control('drain');
  const after = await onlyJob(page);
  expect(after.messages!.filter((row) => row.status === 'ACCEPTED')).toHaveLength(10);
  expect(after.messages!.find((row) => row.recipientId === 8)).toEqual({
    ...retry,
    attempt: 2,
    status: 'ACCEPTED',
  });
  const mail = await mailbox();
  expect(mail).toHaveLength(11);
  expect(new Set(mail.map((m) => m.to)).size).toBe(11);
  expect(mail.find((m) => m.to === 'alex-b@example.invalid')!.text).toContain('0 points');
});
