import { randomUUID } from 'node:crypto';
import type { Page } from '@playwright/test';
import { API_URL, test, expect, control, facts, mailbox } from './fixtures/paired';
import { login, loginAsManager, logout, accounts, sessionHeaders, signIn } from './fixtures/auth';
import { fillEntry, send } from './fixtures/entry';

async function dropCommittedReply(page: Page, action: 'manual' | 'decisions') {
  const statuses: string[] = [];
  await page.route('**/' + action + '/*/execute', async (route) => {
    if (route.request().method() !== 'POST') return route.fallback();
    const response = await route.fetch({ maxRetries: 0 });
    statuses.push((await response.json()).status);
    await route.abort('connectionreset');
  });
  return statuses;
}

test('overnight entry for the second Alex, dropped replies, restarts and the exact driver link', async ({
  page,
}) => {
  test.setTimeout(60000);
  await page.setViewportSize({ width: 320, height: 720 });
  await login(page, accounts.SUPERVISOR.email);
  const sent = await dropCommittedReply(page, 'manual');
  await fillEntry(page);
  await expect(page.locator('#driver-choice')).toContainText('Account #10');
  await expect(page.locator('#startTime')).toHaveValue('2315');
  await send(page).click();
  await expect(page.getByRole('heading', { name: 'Submission unconfirmed' })).toBeVisible();
  expect(sent).toEqual(['APPLIED']);
  await control('restart');
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Sent for review' })).toBeVisible();
  await expect(page.locator('.summary')).toContainText('Account #10');
  await expect(page.locator('.summary')).toContainText('RB17');
  expect(await facts()).toEqual({ events: 1, effects: 0, accepted: 0 });
  await page.getByRole('button', { name: 'Acknowledge' }).click();
  await expect(page.locator('#driver')).toBeVisible();
  await logout(page);
  await signIn(page, 'manager2@example.invalid');
  await expect(page).toHaveURL('/approvals');
  const queue = await page.request.get(API_URL + '/dpms/queue', {
    headers: await sessionHeaders(page),
  });
  const { rows } = await queue.json();
  expect(rows).toEqual([
    expect.objectContaining({
      recipientId: 10,
      points: 2,
      balance: 0,
      block: 'RB17',
      startTime: '2315',
      endTime: '0130',
    }),
  ]);
  const id = rows[0].id;
  const decided = await dropCommittedReply(page, 'decisions');
  await page.locator('[data-dpm-id="' + id + '"]').click();
  const detail = page.getByTestId('review-detail');
  await expect(detail).toContainText('Account #10');
  await expect(detail).toContainText('Overnight connection');
  await detail.getByRole('button', { name: 'Approve +2 pts' }).click();
  const receipt = page.getByTestId('decision-receipt');
  await expect(receipt).toContainText(/unconfirmed/i);
  await control('restart');
  await page.reload();
  await expect(receipt).toContainText(/Approved/);
  await expect(receipt).toContainText('RB17');
  expect(decided).toEqual(['APPLIED']);
  expect(await facts()).toEqual({ events: 1, effects: 1, accepted: 1 });
  const mail = await mailbox();
  expect(mail).toHaveLength(1);
  expect(mail[0]).toMatchObject({
    to: 'alex-b@example.invalid',
    subject: 'A new DPM is available',
  });
  const link = 'http://localhost:4200/?dpm=' + id;
  for (const body of [mail[0].html, mail[0].text]) {
    expect(body).toContain(link);
    expect(body).not.toContain('Overnight connection');
  }
  await receipt.getByRole('button', { name: 'Acknowledge' }).click();
  await expect(receipt).toHaveCount(0);
  await logout(page);
  await page.goto(link);
  await expect(page).toHaveURL('/login');
  await signIn(page, 'alex-b@example.invalid');
  await expect(page).toHaveURL(link);
  await expect(page.locator('app-ledger .extra:visible')).toContainText('Overnight connection');
  const balance = await page.request.get(API_URL + '/dpms/balance', {
    headers: await sessionHeaders(page),
  });
  expect(await balance.json()).toMatchObject({ points: 2 });
  expect(await facts()).toEqual({ events: 1, effects: 1, accepted: 1 });
});

test('legacy approval confirms a changed sign, then denial discards edits without mail', async ({
  page,
}) => {
  await loginAsManager(page);
  await page.locator('[data-dpm-id="2"]').click();
  const detail = page.getByTestId('review-detail');
  await expect(detail).toContainText(/Unavailable/i);
  await detail.getByRole('button', { name: 'Edit points' }).click();
  const input = detail.getByLabel('Proposed points');
  await input.fill('2');
  await detail.getByRole('button', { name: 'Approve +2 pts' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Ray Test');
  await expect(dialog).toContainText('+6');
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(input).toHaveValue('2');
  await detail.getByRole('button', { name: 'Deny', exact: true }).click();
  await expect(dialog).toContainText(/discard/i);
  await dialog.getByRole('button', { name: 'Confirm denial' }).click();
  await expect(page.getByTestId('decision-receipt')).toContainText(/Denied/);
  expect(await facts()).toEqual({ events: 0, effects: 1, accepted: 0 });
  expect(await mailbox()).toHaveLength(0);
});

test('authorized search precedes paging and an age-tied queue shrinks in ID order', async ({
  page,
}) => {
  test.setTimeout(45000);
  await loginAsManager(page);
  const headers = await sessionHeaders(page);
  const url = API_URL + '/dpms/';
  const ids: number[] = [];
  for (let n = 0; n < 12; n++) {
    const path = url + 'manual/' + randomUUID();
    const data = {
      recipientId: 8,
      groupId: 1,
      groupRevision: 0,
      typeId: 3,
      typeRevision: 0,
      date: '2026-12-24',
      block: 'Q' + (100 + n),
      location: 'OFF',
      startTime: '1300',
      endTime: '1400',
      notes: '',
    };
    const register = await page.request.post(path + '/register', { headers, data });
    expect((await register.json()).status).toBe('REGISTERED');
    const submit = await page.request.post(path + '/execute', {
      headers,
      data: { override: false },
    });
    const event = await submit.json();
    expect(event.status).toBe('APPLIED');
    ids.push(event.eventId);
  }
  await page.reload();
  const rows = page.locator('[data-dpm-id]');
  await expect(rows).toHaveCount(10);
  expect(
    await rows.evaluateAll((els) => els.map((el) => Number(el.getAttribute('data-dpm-id'))))
  ).toEqual([2, ...ids.slice(0, 9)]);
  const search = page.getByLabel('Search pending DPMs');
  await search.fill('Q111');
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toHaveAttribute('data-dpm-id', String(ids[11]));
  await search.fill('Q1');
  await expect(rows).toHaveCount(10);
  await rows.first().click();
  await page.getByRole('button', { name: 'Approve +2 pts' }).click();
  await expect(page.getByTestId('decision-receipt')).toContainText(/Approved/);
  await expect(page.getByTestId('review-detail')).toContainText('Q101');
  await expect(search).toHaveValue('Q1');
  expect(await facts()).toEqual({ events: 12, effects: 1, accepted: 1 });
});

test('a conflicting decision from another tab is recovered explicitly after a lost registration reply', async ({
  page,
  context,
}) => {
  await loginAsManager(page);
  const other = await context.newPage();
  await other.goto('/approvals');
  const row = '[data-dpm-id="2"]';
  await page.locator(row).click();
  await other.locator(row).click();
  const detail = page.getByTestId('review-detail');
  await detail.getByRole('button', { name: 'Deny', exact: true }).click();
  const winner = await other.request.post(
    API_URL + '/dpms/decisions/' + randomUUID() + '/register',
    {
      headers: await sessionHeaders(other),
      data: {
        eventId: 2,
        recipientId: 8,
        eventRevision: 0,
        accountRevision: 0,
        decision: 'APPROVE',
        agedOut: false,
      },
    }
  );
  const registered = await winner.json();
  expect(registered.status).toBe('REGISTERED');
  let redirected = '';
  await page.route('**/decisions/*/register', async (route) => {
    const response = await route.fetch({ maxRetries: 0 });
    redirected = (await response.json()).requestId;
    await route.abort('connectionreset');
  });
  await page.getByRole('dialog').getByRole('button', { name: 'Confirm denial' }).click();
  const receipt = page.getByTestId('decision-receipt');
  await expect(receipt).toContainText('Unconfirmed denial');
  await expect.poll(() => redirected).toEqual(registered.requestId);
  await receipt.getByRole('button', { name: 'Check status' }).click();
  await expect(receipt).toContainText('Unconfirmed approval');
  await expect(receipt.getByRole('button', { name: 'Retry decision' })).toHaveCount(0);
  await page.reload();
  await expect(receipt).toContainText('Unconfirmed approval');
  await expect(receipt.getByRole('button', { name: 'Retry decision' })).toHaveCount(0);
  expect(await facts()).toEqual({ events: 0, effects: 0, accepted: 0 });
  await receipt.getByRole('button', { name: 'Review original decision' }).click();
  await receipt.getByRole('button', { name: 'Retry decision' }).click();
  await expect(receipt).toContainText('Approved');
  expect(await facts()).toEqual({ events: 0, effects: 1, accepted: 1 });
});

async function reassignDriver(page: Page) {
  const login = await page.request.post(API_URL + '/auth/login', {
    data: { username: accounts.ADMIN.email, password: 'testAccount' },
  });
  expect(login.ok()).toBe(true);
  const response = await page.request.patch(API_URL + '/users/8', {
    headers: { Authorization: 'Bearer ' + (await login.json()).token },
    data: { manager: 'Robin Patel' },
  });
  expect(response.ok()).toBe(true);
}

test('Forward cannot reopen private review details after reassignment', async ({ page }) => {
  await loginAsManager(page);
  await page.locator('[data-dpm-id="2"]').click();
  await expect(page.getByTestId('review-detail')).toContainText('Ray Test');
  await page.goBack();
  await expect(page).toHaveURL('/approvals');
  await reassignDriver(page);
  await page.goForward();
  await expect(page.getByRole('heading', { name: 'This DPM is unavailable' })).toBeVisible();
  await expect(page.locator('main')).not.toContainText('Ray Test');
});

test('refresh hides a decided driver’s unacknowledged receipt after reassignment', async ({
  page,
}) => {
  await loginAsManager(page);
  await page.locator('[data-dpm-id="2"]').click();
  await page
    .getByTestId('review-detail')
    .getByRole('button', { name: 'Deny', exact: true })
    .click();
  await page.getByRole('dialog').getByRole('button', { name: 'Confirm denial' }).click();
  const receipt = page.getByTestId('decision-receipt');
  await expect(receipt).toContainText('Denied');
  await expect(receipt).toContainText('Ray Test');
  await reassignDriver(page);
  await page.getByRole('button', { name: 'Refresh', exact: true }).click();
  await expect(page.locator('main')).not.toContainText('Ray Test');
  expect(await facts()).toEqual({ events: 0, effects: 1, accepted: 0 });
});
