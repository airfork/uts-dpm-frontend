import { API_URL, expect, test, facts } from './fixtures/paired';
import { loginAsAdmin, sessionHeaders } from './fixtures/auth';
import { fillEntry, send } from './fixtures/entry';

test.beforeEach(async ({ page }) => {
  await loginAsAdmin(page);
  await page.getByRole('link', { name: 'New DPM' }).click();
  await expect(page).toHaveURL('/dpm');
  await expect(page.getByRole('heading', { name: 'New DPM' })).toBeAttached();
});

test('Back closes a pending editor confirmation without losing entry work', async ({ page }) => {
  await page.locator('#notes').fill('keep this');
  await page.getByRole('button', { name: 'Administration' }).click();
  await page.getByRole('link', { name: 'DPM types' }).click();
  await expect(page).toHaveURL('/dpm?tab=edit');
  await page.getByRole('button', { name: 'Add group' }).click();
  await page.getByLabel('Group name').fill('Evening service');
  await page.getByRole('button', { name: 'Stage changes' }).click();
  await page.getByRole('button', { name: 'Discard', exact: true }).click();
  const confirmation = page.getByRole('heading', { name: 'Discard staged changes?' });
  await expect(confirmation).toBeVisible();
  await page.goBack();
  await expect(confirmation).toHaveCount(0);
  await expect(page.locator('#notes')).toHaveValue('keep this');
  await page.goForward();
  await expect(page.getByRole('button', { name: 'Edit group Evening service' })).toBeVisible();
  await expect(confirmation).toHaveCount(0);
});

test('no default type, free text is insufficient and overnight fields keep leading zeros', async ({
  page,
}) => {
  await expect(page.getByRole('combobox', { name: 'DPM type' })).toHaveValue('');
  await page.locator('#driver').fill('Ray Test');
  await page.locator('#startTime').fill('2460');
  await page.locator('#startTime').blur();
  await expect(page.locator('#driver-choice')).toBeHidden();
  await expect(
    page.getByText(/Drivers see these notes after approval. Exports include them./)
  ).toBeVisible();
  await expect(page.locator('#startTime')).toHaveAttribute('aria-invalid', 'true');
  expect(await facts()).toMatchObject({ events: 0 });
});

test('directory gives both names distinct IDs, clear and undo restore the chosen ID', async ({
  page,
}) => {
  const response = await page.request.get(API_URL + '/users/names', {
    maxRedirects: 0,
    headers: await sessionHeaders(page),
  });
  expect(await response.json()).toEqual(
    expect.arrayContaining([
      { id: 8, name: 'Ray Test' },
      { id: 9, name: 'Alex Kim', distinguishingLabel: 'Account #9' },
      { id: 10, name: 'Alex Kim', distinguishingLabel: 'Account #10' },
    ])
  );
  await fillEntry(page);
  await page.getByRole('button', { name: 'Clear draft' }).click();
  await expect(page.locator('#notes')).toHaveValue('');
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.locator('#driver-choice')).toContainText('Account #10');
  await expect(page.locator('#type-choice')).toContainText('+2 pts');
  await expect(page.locator('#notes')).toHaveValue('Overnight connection');
});

test('a late directory and late success after navigation cannot re-enable a second send', async ({
  page,
}) => {
  let releaseNames!: () => void;
  const names = new Promise<void>((r) => (releaseNames = r));
  await page.route(API_URL + '/users/names', async (route) => {
    await names;
    await route.continue();
  });
  await page.reload();
  await expect(page.getByText(/Checking drivers and DPM types/)).toBeVisible();
  await expect(page.locator('#driver')).toHaveCount(0);
  releaseNames();
  let release!: () => void;
  const pending = new Promise<void>((r) => (release = r));
  let committed = false;
  await page.route('**/manual/*/execute', async (route) => {
    const response = await route.fetch({ maxRedirects: 0, maxRetries: 0 });
    committed = (await response.json()).status === 'APPLIED';
    await pending;
    await route.fulfill({ response });
  });
  await fillEntry(page, 8);
  await send(page).click();
  await expect.poll(() => committed).toBe(true);
  await page.getByRole('link', { name: 'Approvals' }).click();
  await expect(page).toHaveURL('/approvals');
  release();
  await page.getByRole('link', { name: 'New DPM' }).click();
  await expect(page.getByText('Sent for review', { exact: true })).toBeVisible();
  expect(await facts()).toEqual({ events: 1, effects: 0, accepted: 0 });
});

test('warn and permit a distinct time window, then retain two pending events', async ({ page }) => {
  await fillEntry(page, 8);
  await send(page).click();
  await expect(page.getByText('Sent for review', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Acknowledge' }).click();
  await fillEntry(page, 8, 'RB17', '2215');
  await send(page).click();
  await expect(page.getByText('Possible duplicate', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Go back' }).click();
  await expect(page.locator('#startTime')).toHaveValue('2215');
  await send(page).click();
  await page.getByRole('button', { name: 'Submit anyway' }).click();
  await expect(page.getByText('Sent for review', { exact: true })).toBeVisible();
  expect(await facts()).toEqual({ events: 2, effects: 0, accepted: 0 });
});

test('switching themes updates field foregrounds and surfaces together at 320px', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.emulateMedia({ colorScheme: 'light' });
  await page.locator('#date').waitFor();
  const swatch = await page.evaluate(async () => {
    document.querySelector<HTMLButtonElement>('button[aria-label="Switch to dark mode"]')!.click();
    await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);
    const field = getComputedStyle(document.querySelector('#date')!);
    return [field.color, field.backgroundColor];
  });
  expect(swatch).toEqual(['rgb(237, 244, 255)', 'rgb(32, 47, 73)']);
});
