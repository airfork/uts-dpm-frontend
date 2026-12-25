import { signIn, loginAsDriver } from './fixtures/auth';
import { API_URL, expect, test } from './fixtures/paired';

const owner = 'alex-b@example.invalid';
const other = 'alex-a@example.invalid';
const link = '/?dpm=21';

test('a linked approval survives failed login, phone paging and desktop reflow', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 650 });
  await page.goto(link);
  await expect(page).toHaveURL('/login');
  await signIn(page, owner, 'wrongPassword');
  await expect(page.getByText(/username and\/or password is incorrect/i)).toBeVisible();
  await expect(page.locator('body')).not.toContainText('HX21');
  await signIn(page, owner);
  await expect(page).toHaveURL(link);
  const ledger = page.locator('app-ledger');
  const target = ledger.getByRole('button', { name: /DPM-21\b/ });
  await expect(ledger.getByRole('status')).toHaveText('11–12 of 12');
  await expect(target).toBeFocused();
  await expect(target).toHaveAttribute('aria-expanded', 'true');
  await expect(target).toContainText('HX21');
  await expect(target).toContainText('Entered Dec 14, 2026');
  await expect(ledger.locator('.extra:visible')).toContainText('1000–1300');
  await expect(ledger.locator('.extra:visible')).toContainText('EST');
  const size = ledger.getByRole('combobox', { name: 'Rows per page' });
  await expect(size).toHaveCount(0);
  await page.setViewportSize({ width: 1170, height: 700 });
  await size.selectOption('25');
  await expect(ledger.getByRole('status')).toHaveText('1–12 of 12');
  for (const width of [680, 681, 320]) {
    await page.setViewportSize({ width, height: 650 });
    await expect(ledger.getByRole('status')).toHaveText(width > 680 ? '1–12 of 12' : '11–12 of 12');
    await expect(target).toBeFocused();
    await expect(target).toBeInViewport();
    await expect(target).toHaveAttribute('aria-expanded', 'true');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true
    );
  }
});

test('Back returns to the same row and expiry restores it only to the owner', async ({ page }) => {
  await page.clock.install();
  await page.goto('/');
  await signIn(page, owner);
  const ledger = page.locator('app-ledger');
  await ledger.getByRole('button', { name: 'Next page' }).click();
  const target = ledger.getByRole('button', { name: /DPM-21\b/ });
  await target.click();
  await expect(page).toHaveURL(link);
  await expect(target).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('Tab');
  await page.goBack();
  await expect(page).toHaveURL('/');
  await expect(ledger.getByRole('status')).toHaveText('11–12 of 12');
  await expect(target).toBeFocused();
  await expect(target).toHaveAttribute('aria-expanded', 'false');
  await page.goForward();
  await expect(target).toHaveAttribute('aria-expanded', 'true');
  await expect(target).toBeFocused();

  await page.clock.fastForward(9 * 3600 * 1000);
  await expect(page).toHaveURL('/login');
  await expect(ledger).toHaveCount(0);
  await page.clock.setSystemTime(new Date());
  await signIn(page, owner);
  await expect(page).toHaveURL(link);
  await expect(target).toBeFocused();
  await expect(target).toHaveAttribute('aria-expanded', 'true');

  await page.clock.fastForward(9 * 3600 * 1000);
  await expect(page).toHaveURL('/login');
  await page.clock.setSystemTime(new Date());
  await signIn(page, other);
  await expect(page).toHaveURL('/');
  await expect(page.getByText('No recent approved DPMs')).toBeVisible();
  await expect(page.locator('body')).not.toContainText('HX21');
});

test('the other Alex sees a safe return, their actual balance, and can switch accounts', async ({
  page,
}) => {
  await page.goto(link);
  await signIn(page, other);
  const main = page.getByRole('main');
  await expect(main.getByText('This record is unavailable.')).toBeVisible();
  await expect(main.getByRole('button', { name: 'Back to My DPMs' })).toBeFocused();
  await expect(main.locator('.record')).toHaveCount(0);
  await expect(main).not.toContainText('HX21');
  await expect(main.getByText('+7 pts')).toBeVisible();
  await expect(main.getByText('No recent approved DPMs')).toBeVisible();
  await expect(main.getByText(/Your balance can include older DPMs/)).toBeVisible();
  await main.getByText('How your balance works').click();
  await expect(main.getByRole('link', { name: 'manager@example.invalid' })).toBeVisible();
  await main.getByRole('button', { name: 'Switch account' }).click();
  await expect(page).toHaveURL('/login');
  await expect(page.locator('body')).not.toContainText('manager@example.invalid');
  await signIn(page, owner);
  await expect(page).toHaveURL(link);
  await expect(main.getByRole('button', { name: /DPM-21\b/ })).toBeFocused();

  // This account owns #3, but it is hidden and outside the server cutoff.
  await page.goto('/?dpm=3');
  await expect(main.getByText('This record is unavailable.')).toBeVisible();
  await expect(main.locator('.record[aria-expanded=true]')).toHaveCount(0);
  await expect(main).not.toContainText('EB3');
  await main.getByRole('button', { name: 'Back to My DPMs' }).click();
  await expect(page).toHaveURL('/');
  await expect(main.getByText('This record is unavailable.')).toHaveCount(0);
  await expect(main.getByRole('button', { name: /DPM-10\b/ })).toBeVisible();
});

test('balance and history fail and recover independently, without exposing pending work', async ({
  page,
}) => {
  const balance = API_URL + '/dpms/balance';
  await page.route(balance, (route) => route.abort('connectionreset'));
  await loginAsDriver(page);
  const main = page.getByRole('main');
  await expect(main.getByText('We couldn’t load your balance.')).toBeVisible();
  await expect(main.getByRole('button', { name: /DPM-1\b/ })).toBeVisible();
  await expect(main).not.toContainText('EB2');
  await page.unroute(balance);
  await main.getByRole('button', { name: 'Retry balance' }).click();
  await expect(main.getByText('+4 pts')).toBeVisible();

  const history = API_URL + '/dpms/history';
  await page.route(history, (route) => route.abort('connectionreset'));
  await page.goto('/?dpm=2');
  await expect(main.getByText('+4 pts')).toBeVisible();
  await expect(main.getByText('We couldn’t load your DPM history.')).toBeVisible();
  await expect(main.getByText('No recent approved DPMs')).toHaveCount(0);
  await expect(main.getByText('This record is unavailable.')).toHaveCount(0);
  await page.unroute(history);
  await main.getByRole('button', { name: 'Retry history' }).click();
  await expect(main.getByText('This record is unavailable.')).toBeVisible();
  await expect(main.locator('.record[aria-expanded=true]')).toHaveCount(0);
  await expect(main).not.toContainText('EB2');
});
