import { expect, type Page } from '@playwright/test';
import { API_URL } from './paired';

export const accounts = {
  ADMIN: { email: 'test@account.com', landing: '/approvals' },
  MANAGER: { email: 'manager@example.invalid', landing: '/approvals' },
  SUPERVISOR: { email: 'supervisor@example.invalid', landing: '/dpm' },
  ANALYST: { email: 'analyst@example.invalid', landing: '/datagen' },
  DRIVER: { email: 'driver@example.invalid', landing: '/' },
} as const;

export interface LoginOptions {
  waitForRedirect?: boolean;
  expectedUrl?: string | RegExp;
}

// Stay on the current login screen so an interrupted task survives sign-in.
export async function signIn(page: Page, email: string, password = 'testAccount') {
  await page.locator('#username').fill(email);
  await page.locator('#password').fill(password);
  await page.getByRole('button', { name: /sign in/i }).click();
}

export function waitForSession(page: Page) {
  return page.waitForResponse(
    (response) =>
      response.url() === API_URL + '/auth/session' && response.request().method() === 'GET'
  );
}

export async function login(
  page: Page,
  email: string = accounts.ADMIN.email,
  password = 'testAccount',
  options: LoginOptions = {}
) {
  const expected = Object.entries(accounts).find(([, account]) => account.email === email);
  const { waitForRedirect = true, expectedUrl = expected?.[1].landing ?? '/approvals' } = options;
  await page.goto('/login');
  if (!waitForRedirect) return signIn(page, email, password);

  const [session] = await Promise.all([waitForSession(page), signIn(page, email, password)]);
  expect(session.status()).toBe(200);
  const identity = await session.json();
  expect(identity).toMatchObject({
    accountId: expect.any(Number),
    username: email,
    name: expect.any(String),
    role: expected?.[0] ?? expect.any(String),
    changeRequired: false,
  });
  await expect(page).toHaveURL(expectedUrl);
  return identity;
}

export function loginAsAdmin(page: Page) {
  return login(page);
}

export function loginAsManager(page: Page) {
  return login(page, accounts.MANAGER.email);
}

export function loginAsDriver(page: Page) {
  return login(page, accounts.DRIVER.email);
}

export async function logout(page: Page) {
  await page.getByRole('button', { name: 'Account', exact: true }).click();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL('/login');
}

export async function sessionHeaders(page: Page) {
  const token = await page.evaluate(() => localStorage.getItem('token'));
  expect(token).toBeTruthy();
  return { Authorization: 'Bearer ' + token };
}
