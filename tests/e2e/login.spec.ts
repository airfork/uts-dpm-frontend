import { API_URL, test, expect } from './fixtures/paired';
import { accounts, login, logout, sessionHeaders, signIn, waitForSession } from './fixtures/auth';

test.describe('Login', () => {
  test('shows the sign-in form and disables submission until both fields are valid', async ({
    page,
  }) => {
    await page.goto('/login');
    await expect(page).toHaveTitle(/UTS DPM/i);
    const submit = page.getByRole('button', { name: /sign in/i });
    await expect(submit).toBeVisible();
    await expect(submit).toBeDisabled();
    await page.getByLabel('Username').fill(accounts.ADMIN.email);
    await expect(submit).toBeDisabled();
    const password = page.getByLabel('Password', { exact: true });
    await password.fill('testAccount');
    await expect(submit).toBeEnabled();
    await password.clear();
    await expect(submit).toBeDisabled();
    await expect(page).toHaveURL('/login');
  });

  test('password visibility can be toggled in both directions', async ({ page }) => {
    await page.goto('/login');
    const password = page.locator('#password');
    const toggle = page.getByRole('button', { name: /toggle password visibility/i });
    await expect(password).toHaveAttribute('type', 'password');
    await toggle.click();
    await expect(password).toHaveAttribute('type', 'text');
    await toggle.click();
    await expect(password).toHaveAttribute('type', 'password');
  });

  test('keeps the protected query through failed credentials, then opens the authorized editor', async ({
    page,
  }) => {
    await page.goto('/dpm?tab=edit');
    await expect(page).toHaveURL('/login');
    await signIn(page, accounts.ADMIN.email, 'wrongpassword');
    await expect(page.getByText(/username and\/or password is incorrect/i)).toBeVisible();
    await expect(page).toHaveURL('/login');
    await expect(page.getByRole('tab')).toHaveCount(0);
    await signIn(page, accounts.ADMIN.email);
    await expect(page).toHaveURL('/dpm?tab=edit');
    await expect(page.getByRole('button', { name: 'Add Group' })).toBeVisible();
  });

  test('checks the session again on reload and ignores cached authority', async ({ page }) => {
    const identity = await login(page);
    await page.evaluate(() => localStorage.setItem('role', 'DRIVER'));
    const [session] = await Promise.all([waitForSession(page), page.reload()]);
    expect(session.status()).toBe(200);
    expect(await session.json()).toEqual(identity);
    await expect(page).toHaveURL('/approvals');
    await expect(page.getByRole('button', { name: 'Administration' })).toBeVisible();
  });

  test('sign-out clears credentials and prevents opening history again', async ({ page }) => {
    await login(page);
    await logout(page);
    expect(await page.evaluate(() => localStorage.getItem('token'))).toBeNull();
    await page.goto('/');
    await expect(page).toHaveURL('/login');
    await expect(page.locator('#username')).toBeVisible();
  });

  test('keeps a driver link through a required password change and blocks private data until then', async ({
    page,
  }) => {
    await page.goto('/?record=1');
    await expect(page).toHaveURL('/login');
    const [session] = await Promise.all([
      waitForSession(page),
      signIn(page, 'forced@example.invalid'),
    ]);
    expect(await session.json()).toMatchObject({ role: 'DRIVER', changeRequired: true });
    await expect(page).toHaveURL('/passwordChange');
    const blocked = await page.request.get(API_URL + '/dpms/current', {
      headers: await sessionHeaders(page),
      maxRedirects: 0,
    });
    expect(blocked.status()).toBe(303);
    await page.locator('#currentPassword').fill('wrongPassword');
    await page.locator('#newPassword').fill('replacementPassword1');
    await page.locator('#confirmPassword').fill('replacementPassword1');
    const change = page.getByRole('button', { name: 'Change Password' });
    await change.click();
    await expect(page.locator('#currentPassword')).toHaveValue('');
    await expect(page).toHaveURL('/passwordChange');
    await page.locator('#currentPassword').fill('testAccount');
    const original = await sessionHeaders(page);
    await change.click();
    await expect(page).toHaveURL('/login');
    const expired = await page.request.get(API_URL + '/auth/session', {
      maxRedirects: 0,
      headers: original,
    });
    expect(expired.status()).toBe(401);
    await signIn(page, 'forced@example.invalid', 'replacementPassword1');
    await expect(page).toHaveURL('/?record=1');
    await expect(page.getByRole('heading', { name: 'My DPMs' })).toBeVisible();
    const current = await page.request.get(API_URL + '/dpms/current', {
      maxRedirects: 0,
      headers: await sessionHeaders(page),
    });
    expect(current.status()).toBe(200);
    expect(await current.json()).toEqual([]);
  });
});
