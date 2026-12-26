import { randomUUID } from 'node:crypto';
import type { Page } from '@playwright/test';
import type { Roster } from '../../../src/app/models/roster';
import { API_URL, expect } from './paired';
import { accounts } from './auth';

export async function adminHeaders(page: Page) {
  const login = await page.request.post(API_URL + '/auth/login', {
    data: { username: accounts.ADMIN.email, password: 'testAccount' },
  });
  expect(login.ok()).toBe(true);
  return { Authorization: 'Bearer ' + (await login.json()).token };
}

// Act as a second admin without replacing the current tab's credentials.
export async function reassignDriver(page: Page, target = 8, replacementId = 5) {
  const headers = await adminHeaders(page);
  const response = await page.request.get(API_URL + '/roster', { headers });
  expect(response.ok()).toBe(true);
  const { rows }: Roster = await response.json();
  const lookup = (id: number) => rows.find((p) => p.id === id)!;
  const { id, managerId: sourceId, pending, revision } = lookup(target);
  const data = {
    sourceId,
    sourceRevision: lookup(sourceId).revision,
    replacementId,
    replacementRevision: lookup(replacementId).revision,
    all: false,
    role: null,
    rows: [{ id, pending, revision }],
  };
  const url = API_URL + '/roster/transfers/' + randomUUID();
  const review = await page.request.post(url + '/register', { headers, data });
  expect(await review.json()).toMatchObject({ status: 'REGISTERED' });
  const submit = await page.request.post(url + '/execute', { headers });
  expect(await submit.json()).toMatchObject({ status: 'APPLIED', count: 1 });
  expect((await page.request.post(url + '/acknowledge', { headers })).status()).toBe(204);
}
