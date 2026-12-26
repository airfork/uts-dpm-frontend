import { randomUUID } from 'node:crypto';
import type { Page } from '@playwright/test';
import type { BalanceState } from '../../src/app/models/balance';
import type { StaffHistory } from '../../src/app/models/roster';
import { API_URL, control, expect, facts, mailbox, test } from './fixtures/paired';
import { accounts, loginAsAdmin, logout, sessionHeaders, signIn } from './fixtures/auth';

const panel = (page: Page) => page.locator('app-balance');
const action = (page: Page, name: string) => panel(page).getByRole('button', { name, exact: true });
const reverse = (page: Page) => page.getByRole('button', { name: 'Reverse approval', exact: true });
const record = (page: Page, id: number) =>
  page.locator('app-staff-history .record').filter({ hasText: 'DPM-' + id + ' ·' });

async function read<T>(page: Page, path: string): Promise<T> {
  const response = await page.request.get(API_URL + path, {
    maxRedirects: 0,
    headers: await sessionHeaders(page),
  });
  expect(response.status()).toBe(200);
  return response.json();
}
const state = (page: Page) => read<BalanceState>(page, '/balances/people/8');
const history = (page: Page) => read<StaffHistory>(page, '/roster/8/history');
async function fits(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true
  );
}

async function approveElsewhere(page: Page) {
  const headers = await sessionHeaders(page);
  const url = API_URL + '/dpms/decisions/' + randomUUID();
  const registration = await page.request.post(url + '/register', {
    maxRedirects: 0,
    headers,
    data: {
      eventId: 2,
      recipientId: 8,
      eventRevision: 0,
      accountRevision: 0,
      decision: 'APPROVE',
      agedOut: false,
      proposedPoints: 2,
    },
  });
  expect((await registration.json()).status).toBe('REGISTERED');
  const result = await page.request.post(url + '/execute', { maxRedirects: 0, headers });
  expect(await result.json()).toMatchObject({ status: 'APPLIED', balanceAfter: 6 });
}

async function adjust(page: Page, delta: string, reason: string) {
  await action(page, 'Adjust balance').click();
  await panel(page).getByLabel('Points change').fill(delta);
  await panel(page).getByLabel('Reason').fill(reason);
  await action(page, 'Review change').click();
  await expect(action(page, 'Confirm adjustment')).toBeVisible();
}

test('conversion closes pending work, then reversal applies once to today’s balance and sends one correction', async ({
  page,
}) => {
  test.setTimeout(60000);
  await page.setViewportSize({ width: 320, height: 720 });
  await loginAsAdmin(page);
  await page.goto('/users/8');
  await expect(page.locator('#points,#fullTimeCheckBox')).toHaveCount(0);
  await action(page, 'Change employment').click();
  await expect(action(page, 'Confirm full-time')).toBeVisible();
  await expect(panel(page)).toContainText('+4 pts');
  await expect(panel(page)).toContainText('0 pts');
  await expect(panel(page)).toContainText(/1 pending/i);
  await fits(page);
  await action(page, 'Confirm full-time').click();
  await expect(action(page, 'Done')).toBeVisible();
  await expect(page.locator('main header')).toContainText('Full-time');
  await action(page, 'Done').click();
  await expect(action(page, 'Change employment')).toBeVisible();
  expect((await history(page)).person).toMatchObject({ points: 0, pending: 0, fullTime: true });
  expect((await read<{ rows: unknown[] }>(page, '/dpms/queue')).rows).toEqual([]);
  expect(await mailbox()).toEqual([]);
  await page.getByRole('tab', { name: 'DPMs' }).click();
  await expect(record(page, 2)).toContainText('Closed');
  await record(page, 2).click();
  await expect(page.locator('app-ledger .extra:visible')).toContainText('Full-time conversion');
  await expect(reverse(page)).toHaveCount(0);
  await record(page, 1).click();
  await expect(record(page, 1)).toContainText('Approved');
  await reverse(page).click();
  const confirm = action(page, 'Confirm reversal');
  await expect(confirm).toBeVisible();
  await expect(panel(page)).toContainText('0 pts');
  await expect(panel(page)).toContainText('−2 pts');
  await expect(panel(page)).toContainText('DPM-1');
  await fits(page);
  await expect(page.locator('#balance-review')).toBeFocused();
  await page.setViewportSize({ width: 768, height: 800 });
  await expect(page.locator('#balance-review')).toBeFocused();
  await page.setViewportSize({ width: 320, height: 720 });
  await confirm.dispatchEvent('keydown', { key: 'Enter', repeat: true });
  expect((await state(page)).outstanding[0].status).toBe('REGISTERED');
  await confirm.click();
  await expect(action(page, 'Done')).toBeVisible();
  await expect(record(page, 1)).toContainText('Reversed');
  await expect(reverse(page)).toHaveCount(0);
  await action(page, 'Done').click();
  await expect(record(page, 1)).toBeFocused();
  expect(
    (await state(page)).changes.map((c) => [c.kind, c.before, c.delta, c.after, c.closed])
  ).toEqual([
    ['REVERSE', 0, -2, -2, 0],
    ['FULL_TIME', 4, -4, 0, 1],
  ]);
  expect((await read<{ rows: unknown[] }>(page, '/dpms/queue')).rows).toEqual([]);
  const mail = await mailbox();
  expect(mail).toHaveLength(1);
  expect(mail[0]).toMatchObject({ to: accounts.DRIVER.email, subject: 'A DPM has been reversed' });
  for (const body of [mail[0].text, mail[0].html]) {
    expect(body).toContain('−2 points');
    expect(body).toContain('View my DPMs');
    expect(body).not.toContain('?dpm=');
  }
  expect(await facts()).toMatchObject({ effects: 1, accepted: 1 });
  await logout(page);
  await signIn(page, accounts.MANAGER.email);
  await expect(page).toHaveURL('/approvals');
  await page.goto('/drivers/8?dpm=1');
  await expect(record(page, 1)).toContainText('Reversed');
  await expect(panel(page)).toHaveCount(0);
  await expect(reverse(page)).toHaveCount(0);
  expect(
    (
      await page.request.get(API_URL + '/balances/people/8', {
        maxRedirects: 0,
        headers: await sessionHeaders(page),
      })
    ).status()
  ).toBe(403);
  await logout(page);
  await signIn(page, accounts.DRIVER.email);
  await expect(page.locator('.balance')).toHaveText('−2 pts');
  await page.goto('/?dpm=1');
  await expect(page.getByText('This record is unavailable.')).toBeVisible();
  await expect(page.locator('.record')).toHaveCount(0);
});

test('a concurrent approval invalidates the preview while an ordinary name change preserves the new balance', async ({
  page,
}) => {
  await loginAsAdmin(page);
  await page.goto('/users/8');
  await page.locator('#firstname').fill('Raymond');
  await adjust(page, '-1', 'Late correction');
  await approveElsewhere(page);
  await action(page, 'Confirm adjustment').click();
  await expect(action(page, 'Done')).toBeVisible();
  expect((await state(page)).outstanding[0]).toMatchObject({
    status: 'REJECTED',
    rejection: 'STALE_REVIEW',
  });
  await action(page, 'Done').click();
  await expect(page.locator('#firstname')).toHaveValue('Raymond');
  const saved = page.waitForResponse(
    (r) => r.request().method() === 'PATCH' && r.url() === API_URL + '/users/8'
  );
  await page.locator('#submitButton').click();
  const response = await saved;
  expect(response.status()).toBe(200);
  expect(response.request().postDataJSON()).toEqual({ firstname: 'Raymond' });
  expect((await history(page)).person).toMatchObject({ name: 'Raymond Test', points: 6 });
  expect((await state(page)).changes).toEqual([]);
});

test('reversal recovery requires another review after lost registration and reconciles the committed reply after restart', async ({
  page,
}) => {
  test.setTimeout(60000);
  await loginAsAdmin(page);
  await page.goto('/users/8?tab=dpms&dpm=1');
  const replies: string[] = [];
  await page.route(/\/balances\/[^/]+\/(register|execute)$/, async (route) => {
    if (route.request().method() !== 'POST') return route.fallback();
    const response = await route.fetch({ maxRedirects: 0, maxRetries: 0 });
    const outcome = await response.json();
    replies.push(outcome.status + ':' + outcome.requestId);
    await route.abort('connectionreset');
  });
  await reverse(page).click();
  await expect(action(page, 'Check status')).toBeVisible();
  const review = (await state(page)).outstanding[0];
  expect(replies).toEqual(['REGISTERED:' + review.requestId]);
  await page.reload();
  await expect(action(page, 'Review again')).toBeVisible();
  await expect(action(page, 'Confirm reversal')).toHaveCount(0);
  await action(page, 'Review again').click();
  await action(page, 'Confirm reversal').click();
  await expect(action(page, 'Check status')).toBeVisible();
  await control('restart');
  await page.reload();
  await expect(action(page, 'Done')).toBeVisible();
  await expect(record(page, 1)).toContainText('Reversed');
  expect(replies).toEqual(['REGISTERED:' + review.requestId, 'APPLIED:' + review.requestId]);
  await action(page, 'Done').click();
  await expect(action(page, 'Done')).toHaveCount(0);
  const results = await state(page);
  expect(results.outstanding).toEqual([]);
  expect(results.changes).toHaveLength(1);
  expect(results.changes[0]).toMatchObject({ requestId: review.requestId, delta: -2, after: 2 });
  expect(await mailbox()).toHaveLength(1);
});

test('a reasoned adjustment leaves DPMs intact and employment can return to part-time without a second reset', async ({
  page,
}) => {
  await page.setViewportSize({ width: 768, height: 900 });
  await loginAsAdmin(page);
  await page.goto('/users/9');
  await action(page, 'Change employment').click();
  await action(page, 'Confirm full-time').click();
  await action(page, 'Done').click();
  await adjust(page, '67', 'Transfer reconciliation');
  await action(page, 'Confirm adjustment').click();
  await action(page, 'Done').click();
  await action(page, 'Change employment').click();
  await expect(action(page, 'Confirm part-time')).toBeVisible();
  await expect(panel(page)).toContainText('+67 pts');
  await action(page, 'Confirm part-time').click();
  await action(page, 'Done').click();
  await expect(page.locator('main header')).toContainText('Part-time');
  await fits(page);
  const result = await read<StaffHistory>(page, '/roster/9/history');
  expect(result.person).toMatchObject({ fullTime: false, points: 67 });
  expect(result.rows).toEqual([]);
  const changes = await read<BalanceState>(page, '/balances/people/9');
  expect(changes.changes[1]).toMatchObject({
    kind: 'ADJUST',
    reason: 'Transfer reconciliation',
    delta: 67,
  });
  expect(await mailbox()).toEqual([]);
});

test('a second tab recovers the first conversion and waits for a fresh balance after a failed profile read', async ({
  page,
  context,
}) => {
  await loginAsAdmin(page);
  await page.goto('/users/8');
  await expect(action(page, 'Change employment')).toBeVisible();
  const other = await context.newPage();
  await other.goto('/users/8');
  await expect(action(other, 'Change employment')).toBeVisible();
  await action(page, 'Change employment').click();
  await action(page, 'Confirm full-time').click();
  await expect(action(page, 'Done')).toBeVisible();
  await other.route('**/api/users/8/profile', (r) =>
    r.request().method() === 'GET' ? r.fulfill({ status: 503, body: '{}' }) : r.fallback()
  );
  await action(other, 'Change employment').click();
  const retry = other.getByRole('button', { name: 'Retry profile' });
  await expect(retry).toBeVisible();
  await action(other, 'Done').click();
  await expect(action(other, 'Done')).toHaveCount(0);
  await expect(other.locator('main header')).not.toContainText('Part-time');
  await expect(other.locator('#balance-title')).not.toContainText('+4 pts');
  await expect(action(other, 'Adjust balance')).toHaveCount(0);
  await other.unroute('**/api/users/8/profile');
  await retry.click();
  await expect(other.locator('main header')).toContainText('Full-time');
  await expect(other.locator('#balance-title')).toContainText('0 pts');
  await expect(action(other, 'Adjust balance')).toBeVisible();
  expect((await state(other)).changes).toHaveLength(1);
});
