import { API_URL, test, expect } from './fixtures/paired';
import {
  accounts,
  login,
  loginAsAdmin,
  loginAsManager,
  logout,
  sessionHeaders,
  signIn,
} from './fixtures/auth';

const destinations = {
  ADMIN: ['New DPM', 'AutoGen', 'Approvals', 'Exports', 'Administration'],
  MANAGER: ['New DPM', 'AutoGen', 'Approvals', 'My Drivers', 'Exports'],
  SUPERVISOR: ['New DPM', 'AutoGen'],
  ANALYST: ['New DPM', 'AutoGen', 'Exports'],
  DRIVER: ['My DPMs'],
};
const forbidden = {
  ADMIN: [],
  MANAGER: ['/users/8', '/users/8/profile', '/dpms/colors'],
  SUPERVISOR: [
    '/roster',
    '/users/8',
    '/users/8/profile',
    '/dpms/colors',
    '/dpms/queue',
    '/datagen/users',
  ],
  ANALYST: ['/roster', '/users/8', '/users/8/profile', '/dpms/colors', '/dpms/queue'],
  DRIVER: [
    '/roster',
    '/users/8',
    '/users/8/profile',
    '/dpms/colors',
    '/dpms/queue',
    '/datagen/users',
    '/dpms/list',
    '/users/names',
    '/autogen',
    '/autogen/preview',
    '/autogen/requests',
  ],
};

test('protected bookmarks lead to sign-in without exposing their destination', async ({ page }) => {
  for (const route of [
    '/',
    '/dpm',
    '/dpm?tab=edit',
    '/autogen',
    '/datagen',
    '/approvals',
    '/users',
    '/users/8',
    '/drivers',
    '/drivers/8?dpm=2',
    '/users/4/reassign?only=8',
    '/users/point-balances?email=8',
    '/dpm?next=/login',
  ]) {
    await page.goto(route);
    await expect(page).toHaveURL('/login');
    await expect(page.locator('#username')).toBeVisible();
    await expect(page).toHaveTitle(/UTS DPM/i);
  }
});

test('unknown routes display a 404', async ({ page }) => {
  await page.goto('/non-existent-route');
  await expect(page.getByRole('heading', { name: '404' })).toBeVisible();
});

for (const role of Object.keys(accounts) as (keyof typeof accounts)[]) {
  test(role + ' gets the correct landing, tasks, account and API permissions', async ({ page }) => {
    const { email, landing } = accounts[role];
    const identity = await login(page, email, 'testAccount', { expectedUrl: landing });
    expect(identity.role).toBe(role);
    const nav = page.getByRole('navigation', { name: 'Main' });
    await expect(nav).toBeVisible();
    await expect(nav.locator('a, button')).toHaveText(destinations[role]);

    const headers = await sessionHeaders(page);
    for (const path of forbidden[role]) {
      const response = await page.request.get(API_URL + path, { headers, maxRedirects: 0 });
      expect(response.status(), role + ' GET ' + path).toBe(403);
    }
    if (role !== 'ADMIN') {
      const catalog = API_URL + '/dpms/catalog';
      for (const url of [catalog, catalog + '/requests']) {
        expect((await page.request.get(url, { maxRedirects: 0, headers })).status()).toBe(403);
      }
      const write = await page.request.post(catalog + '/requests', {
        maxRedirects: 0,
        headers,
        data: {},
      });
      expect(write.status()).toBe(403);
    }

    await page.getByRole('button', { name: 'Account', exact: true }).click();
    const header = page.getByRole('banner');
    await expect(header.getByText(email, { exact: true })).toBeVisible();
    await expect(header.getByText(identity.name, { exact: true })).toBeVisible();
    await expect(
      header.getByText(role[0] + role.slice(1).toLowerCase(), { exact: true })
    ).toBeVisible();
    await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
    const history = page.getByRole('link', { name: 'My DPMs' });
    await expect(history).toHaveCount(1);
    if (role === 'DRIVER') {
      await expect(nav.getByRole('link', { name: 'My DPMs' })).toHaveAttribute('href', '/');
      await page.keyboard.press('Escape');
      await expect(page.getByRole('heading', { name: 'My DPMs' })).toBeVisible();
      await page.evaluate(() => localStorage.setItem('role', 'ADMIN'));
      for (const url of [
        '/dpm',
        '/autogen',
        '/approvals',
        '/datagen',
        '/users/8',
        '/drivers/8',
        '/users/4/reassign',
        '/users/point-balances?delete=8',
      ]) {
        await page.goto(url);
        await expect(page).toHaveURL('/errors/403');
        await expect(page.getByRole('heading', { name: '403' })).toBeVisible();
      }
    } else {
      await history.click();
      await expect(page).toHaveURL('/');
      await expect(page.getByRole('heading', { name: 'My DPMs' })).toBeVisible();
    }
  });
}

test('each manager sees only assigned reviews and cannot decide for another manager', async ({
  page,
}) => {
  await loginAsManager(page);
  const queue = API_URL + '/dpms/queue';
  const assigned = await page.request.get(queue, {
    maxRedirects: 0,
    headers: await sessionHeaders(page),
  });
  expect(await assigned.json()).toMatchObject({ rows: [{ id: 2, driver: 'Ray Test' }] });
  await logout(page);
  await login(page, 'manager2@example.invalid');
  const headers = await sessionHeaders(page);
  const other = await page.request.get(queue, { maxRedirects: 0, headers });
  expect(await other.json()).toMatchObject({ rows: [] });
  const decision = await page.request.post(
    API_URL + '/dpms/decisions/58b6907c-7238-45ef-94fe-af86d3b662ce/register',
    {
      maxRedirects: 0,
      headers,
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
  expect(decision.status()).toBe(403);
});

test('an administrator can use every existing destination and browser history', async ({
  page,
}) => {
  await loginAsAdmin(page);
  const nav = page.getByRole('navigation', { name: 'Main' });
  await nav.getByRole('link', { name: 'AutoGen' }).click();
  await expect(page).toHaveURL('/autogen');
  await expect(page.getByRole('heading', { name: 'AutoGen', exact: true })).toBeVisible();
  await nav.getByRole('link', { name: 'Exports' }).click();
  await expect(page).toHaveURL('/datagen');
  await nav.getByRole('button', { name: 'Administration' }).click();
  await nav.getByRole('link', { name: 'Users' }).click();
  await expect(page).toHaveURL('/users');
  await nav.getByRole('button', { name: 'Administration' }).click();
  await nav.getByRole('link', { name: 'Point balances' }).click();
  await expect(page).toHaveURL('/users/point-balances');
  await expect(page.getByRole('heading', { name: 'Point balances', exact: true })).toBeVisible();
  await nav.getByRole('button', { name: 'Administration' }).click();
  await nav.getByRole('link', { name: 'DPM types' }).click();
  await expect(page).toHaveURL('/dpm?tab=edit');
  await expect(page.getByRole('heading', { name: 'DPM types', exact: true })).toBeVisible();
  await nav.getByRole('link', { name: 'New DPM' }).click();
  await expect(page.locator('app-edit-dpms')).toHaveCount(0);
  await expect(page).toHaveURL('/dpm');
  await nav.getByRole('link', { name: 'Approvals' }).click();
  await expect(page).toHaveURL('/approvals');
  await page.goBack();
  await expect(page).toHaveURL('/dpm');
  await expect(page.getByRole('combobox', { name: 'Driver', exact: true })).toBeVisible();
  await page.goForward();
  await expect(page).toHaveURL('/approvals');
});

test('an admin profile bookmark reopens the correct user and tab after login', async ({ page }) => {
  await page.goto('/users/8?tab=dpms');
  await expect(page).toHaveURL('/login');
  await signIn(page, accounts.ADMIN.email);
  await expect(page).toHaveURL('/users/8?tab=dpms');
  await expect(page.getByRole('heading', { name: 'Ray Test' })).toBeVisible();
  await expect(
    page.locator('app-staff-history .record').filter({ hasText: 'Approved' })
  ).toBeVisible();
  await expect(
    page.locator('app-staff-history .record').filter({ hasText: 'Pending' })
  ).toBeVisible();
});

test('a manager signing in from an admin bookmark cannot open the profile', async ({ page }) => {
  await page.goto('/users/8?tab=dpms');
  await expect(page).toHaveURL('/login');
  await signIn(page, accounts.MANAGER.email);
  await expect(page).toHaveURL('/errors/403');
  await expect(page.getByRole('heading', { name: 'Ray Test' })).toHaveCount(0);
});

test('a query-only Back navigation rechecks editor access for a manager', async ({ page }) => {
  await loginAsManager(page);
  await page.goto('/dpm');
  await expect(page.getByRole('combobox', { name: 'Driver', exact: true })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Edit' })).toHaveCount(0);
  // Reproduce an old privileged history entry without adding a link to the UI.
  await page.evaluate(() => {
    history.replaceState(history.state, '', '/dpm?tab=edit');
    history.pushState(history.state, '', '/dpm');
  });
  await page.goBack();
  await expect(page).toHaveURL('/errors/403');
  await expect(page.locator('app-edit-dpms')).toHaveCount(0);
  await page.goto('/dpm?tab=edit');
  await expect(page).toHaveURL('/errors/403');
});

test('compact navigation and theme are available independently of account actions', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 780 });
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/login');
  await page.getByRole('button', { name: 'Switch to dark mode' }).click();
  await expect(page.locator('app-root')).toHaveAttribute('data-theme', 'dark');
  await loginAsAdmin(page);
  await expect(page.locator('app-root')).toHaveAttribute('data-theme', 'dark');
  await page.getByRole('button', { name: 'Switch to light mode' }).click();
  await expect(page.locator('app-root')).toHaveAttribute('data-theme', 'light');
  await page.getByRole('button', { name: 'Menu', exact: true }).click();
  await page.getByRole('link', { name: 'Exports' }).click();
  await expect(page).toHaveURL('/datagen');
});
