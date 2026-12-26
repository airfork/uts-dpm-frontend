import type { Locator, Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { accounts, login, loginAsManager } from '../e2e/fixtures/auth';
import { API_URL, expect, facts, test } from '../e2e/fixtures/paired';

// Chromium checks the platform accessibility tree, not speech output. Touch events,
// a shorter viewport and pinch zoom do not exercise a device's software keyboard.
const viewports = [
  { width: 320, height: 720 },
  { width: 390, height: 844 },
  { width: 720, height: 960 },
  { width: 844, height: 390 },
  { width: 1280, height: 800 },
];

async function tabTo(page: Page, target: Locator) {
  await expect(target).toBeEnabled();
  for (let i = 0; i < 20; i++) {
    if (await target.evaluate((el) => el === document.activeElement)) return;
    await page.keyboard.press('Tab');
  }
  await expect(target).toBeFocused();
}

async function fits(page: Page) {
  await page.evaluate(() => document.fonts.ready);
  const overflow = await page.evaluate(() => {
    const root = document.documentElement;
    return root.scrollWidth - root.clientWidth;
  });
  expect(overflow, 'horizontal page overflow').toBeLessThanOrEqual(0);
}

async function fullChoices(page: Page, account: string) {
  await fits(page);
  const driver = page.locator('#driver-choice');
  const type = page.locator('#type-choice');
  await expect(driver).toHaveAccessibleName('Change Driver Alex Kim ' + account);
  await expect(driver.locator('#driver-detail')).toHaveText(account);
  await expect(type.locator('#type-name')).toHaveText('Voluntary Clinic/Road Test Passed');
  await expect(type.locator('#type-detail')).toContainText('+2 pts');
  await expect(type).toHaveAccessibleName(
    /Change DPM type.*Voluntary Clinic\/Road Test Passed.*\+2 pts/
  );
  for (const label of ['#driver-name', '#driver-detail', '#type-name', '#type-detail']) {
    await expect(page.locator(label)).toBeVisible();
  }
  for (const choice of [driver, type]) {
    await expect(choice).toBeVisible();
    expect(
      await choice.evaluate((el) =>
        [el, ...Array.from(el.children)].every(
          (part) => part.clientWidth >= part.scrollWidth && part.clientHeight >= part.scrollHeight
        )
      )
    ).toBe(true);
  }
}

async function keyboardChoices(page: Page, forced = false) {
  const driver = page.getByRole('combobox', { name: 'Driver', exact: true });
  await tabTo(page, driver);
  await page.keyboard.type('Alex Kim');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  const active = page.getByRole('option', { selected: true });
  // The directory sorts by surname and given name, with no tie-break for Alex Kim.
  await expect(active).toHaveAccessibleName(/Alex Kim.*Account #(9|10)$/);
  const account = await active.locator('small').innerText();
  await expect(active).toHaveAttribute('aria-posinset', '2');
  await expect(active).toHaveAttribute('aria-setsize', '2');
  await expect(driver).toHaveAttribute('aria-activedescendant', (await active.getAttribute('id'))!);
  if (forced) await expect(active).toHaveCSS('outline-style', 'solid');
  await page.keyboard.press('Enter');
  await expect(page.locator('#driver-choice')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('combobox', { name: 'DPM type' })).toBeFocused();
  await page.keyboard.type('Voluntary Clinic');
  await page.keyboard.press('ArrowDown');
  await expect(active).toHaveAttribute('id', 'type-option-3');
  await page.keyboard.press('Enter');
  await expect(page.locator('#type-choice')).toBeFocused();
  await fullChoices(page, account);
}

async function checkTree(page: Page) {
  const session = await page.context().newCDPSession(page);
  try {
    const { nodes } = await session.send('Accessibility.getFullAXTree');
    const exposed = nodes.filter((node) => !node.ignored);
    const dialog = exposed.find((node) => node.role?.value === 'dialog');
    expect(dialog?.name?.value).toBe('Deny this DPM?');
    expect(dialog?.description?.value).toMatch(
      /Ray Test.*DPM #2.*Apply 0 pts.*\+4 pts.*No driver email/s
    );
    const buttons = exposed.filter((node) => node.role?.value === 'button');
    expect(buttons.map((node) => node.name?.value).sort()).toEqual([
      'Cancel',
      'Close modal',
      'Confirm denial',
    ]);
  } finally {
    await session.detach();
  }
}

async function submitDuringReview(page: Page): Promise<number> {
  const auth = await page.request.post(API_URL + '/auth/login', {
    maxRedirects: 0,
    data: { username: accounts.SUPERVISOR.email, password: 'testAccount' },
  });
  expect(auth.ok()).toBe(true);
  const headers = { Authorization: 'Bearer ' + (await auth.json()).token };
  const path = API_URL + '/dpms/manual/' + randomUUID();
  const register = await page.request.post(path + '/register', {
    maxRedirects: 0,
    headers,
    data: {
      recipientId: 8,
      groupId: 1,
      groupRevision: 0,
      typeId: 3,
      typeRevision: 0,
      date: '2026-12-24',
      block: 'Q123',
      location: 'OFF',
      startTime: '1300',
      endTime: '1400',
      notes: '',
    },
  });
  expect((await register.json()).status).toBe('REGISTERED');
  const submit = await page.request.post(path + '/execute', {
    maxRedirects: 0,
    headers,
    data: { override: false },
  });
  const event = await submit.json();
  expect(event).toMatchObject({ status: 'APPLIED', eventId: expect.any(Number) });
  expect(event.eventId).not.toBe(2);

  // Exercise the manager's minute poll while Enter remains down. Observe both
  // the real response and Angular's staged arrival before releasing the key.
  const [refresh] = await Promise.all([
    page.waitForResponse(
      (response) =>
        response.url() === API_URL + '/dpms/queue' && response.request().method() === 'GET'
    ),
    page.clock.fastForward(60_000),
  ]);
  expect((await refresh.json()).rows).toEqual([
    expect.objectContaining({ id: 2, recipientId: 8 }),
    expect.objectContaining({ id: event.eventId, recipientId: 8, block: 'Q123' }),
  ]);
  await expect(page.locator('.queue')).toContainText('1 new DPM · Show');
  return event.eventId;
}

async function keyboardReview(page: Page, capture: string, withArrival: boolean) {
  await tabTo(page, page.locator('[data-dpm-id="2"]'));
  await page.keyboard.press('Enter');
  await expect(page.locator('#review-heading')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Edit points' })).toBeFocused();
  await page.keyboard.press('Enter');
  const proposed = page.getByLabel('Proposed points');
  await expect(proposed).toBeFocused();
  await page.keyboard.type('2');
  const deny = page.getByRole('button', { name: 'Deny', exact: true });
  await tabTo(page, deny);
  await fits(page);
  const position = () => page.locator('.review').evaluate((el) => [window.scrollY, el.scrollTop]);
  const before = await position();
  await page.keyboard.down('Enter');
  const dialog = page.getByRole('dialog', { name: 'Deny this DPM?' });
  const scope = /Ray Test.*DPM #2.*\+2 pts.*discarded.*\+4 pts/;
  await expect(dialog).toHaveAccessibleDescription(scope);
  const arrivalId = withArrival ? await submitDuringReview(page) : undefined;
  await expect(dialog).toHaveAccessibleDescription(scope);
  await page.keyboard.down('Enter');
  await page.keyboard.up('Enter');
  await expect(dialog).toBeInViewport({ ratio: 0.99 });
  expect(
    await dialog.evaluate(
      (el) =>
        el.matches(':modal') &&
        !el.closest('[aria-hidden=true], [inert]') &&
        el.scrollWidth <= el.clientWidth &&
        el.scrollTop === 0
    )
  ).toBe(true);
  const overflowing = await dialog.evaluate((el) => el.scrollHeight > el.clientHeight);
  const cancel = dialog.getByRole('button', { name: 'Cancel' });
  const close = dialog.getByRole('button', { name: 'Close modal' });
  const confirm = dialog.getByRole('button', { name: 'Confirm denial' });
  const initial = overflowing ? dialog.locator('[data-modal-title]') : cancel;
  await expect(initial).toBeFocused();
  await checkTree(page);
  await proposed.evaluate((el) => (el as HTMLElement).focus());
  await expect(initial).toBeFocused();
  await page.screenshot({ path: capture });
  await expect(dialog.getByText(/Ray Test.*DPM #2/)).toBeInViewport({ ratio: 0.99 });
  if (overflowing) {
    await page.keyboard.press('Tab');
    await expect(close).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(cancel).toBeFocused();
  }
  await page.keyboard.press('Tab');
  await expect(confirm).toBeFocused();
  await expect(confirm).toBeInViewport({ ratio: 0.99 });
  await expect(dialog.getByText(/Apply 0 pts/)).toBeInViewport({ ratio: 0.99 });
  await page.keyboard.press('Tab');
  await expect(close).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(confirm).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(deny).toBeFocused();
  await expect(proposed).toHaveValue('2');
  expect(await position()).toEqual(before);
  if (arrivalId !== undefined) {
    const show = page.getByRole('button', { name: '1 new DPM · Show' });
    await tabTo(page, show);
    await page.keyboard.press('Enter');
    await expect(page.locator(`[data-dpm-id="${arrivalId}"]`)).toContainText('Q123');
    await expect(page.locator('[data-dpm-id="2"]')).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByTestId('review-detail')).toContainText('DPM #2');
    await expect(proposed).toHaveValue('2');
    expect(await facts()).toEqual({ events: 1, effects: 0, accepted: 0 });
  }
}

for (const viewport of viewports) {
  for (const colorScheme of ['light', 'dark'] as const) {
    test(`review and entry at ${viewport.width}×${viewport.height} in ${colorScheme}`, async ({
      page,
    }, info) => {
      await page.setViewportSize(viewport);
      await page.emulateMedia({ colorScheme });
      const withArrival = viewport.width === 1280 && colorScheme === 'light';
      if (withArrival) await page.clock.install();
      await loginAsManager(page);
      const app = page.locator('app-root');
      await expect(app).toHaveAttribute('data-theme', colorScheme);
      await keyboardReview(page, info.outputPath('denial.png'), withArrival);
      await page.goto('/dpm');
      await expect(app).toHaveAttribute('data-theme', colorScheme);
      await keyboardChoices(page);
      await page.screenshot({ path: info.outputPath('entry.png'), fullPage: true });
    });
  }
}

test('forced colors and reduced motion preserve keyboard selection', async ({ page }) => {
  await page.emulateMedia({ forcedColors: 'active', reducedMotion: 'reduce' });
  await login(page, accounts.SUPERVISOR.email);
  await expect(page.locator('#driver')).toHaveCSS('transition-duration', '0s');
  await keyboardChoices(page, true);
});

test.describe('touch', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
  test('shorter input viewport, enlarged text and 2× pinch zoom', async ({ page }, info) => {
    await login(page, accounts.SUPERVISOR.email);
    await page.locator('#driver').tap();
    await page.setViewportSize({ width: 390, height: 480 });
    await page.keyboard.insertText('Alex');
    await page.locator('#driver-option-10').tap();
    await page.locator('#type').tap();
    await page.keyboard.insertText('Voluntary');
    await page.locator('#type-option-3').tap();
    await page.locator('#startTime').tap();
    await expect(page.locator('#startTime')).toHaveAttribute('inputmode', 'numeric');
    await page.keyboard.insertText('2315');
    await page.locator('#endTime').tap();
    await expect(page.locator('#startTime')).toHaveValue('2315');
    await page.setViewportSize({ width: 390, height: 844 });
    const style = await page.addStyleTag({ content: 'html { font-size: 200% !important }' });
    await expect(page.locator('html')).toHaveCSS('font-size', '32px');
    await fullChoices(page, 'Account #10');
    await page.screenshot({ path: info.outputPath('large-text.png'), fullPage: true });
    await style.evaluate((el) => el.parentNode!.removeChild(el));

    const session = await page.context().newCDPSession(page);
    try {
      await session.send('Emulation.setPageScaleFactor', { pageScaleFactor: 2 });
      await expect.poll(() => page.evaluate(() => window.visualViewport?.scale)).toBeCloseTo(2);
      await page.locator('#type-choice').tap();
      await expect(page.locator('#type')).toBeFocused();
      await expect(page.locator('#type')).toHaveAttribute('aria-expanded', 'true');
    } finally {
      await session.detach();
    }
  });
});
