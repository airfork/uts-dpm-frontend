import { randomUUID } from 'node:crypto';
import type { Page } from '@playwright/test';
import type { Catalog, CatalogGroup } from '../../src/app/models/catalog';
import type { Batch } from '../../src/app/models/autogen';
import { API_URL, test, expect, control } from './fixtures/paired';
import { accounts, login, loginAsAdmin, sessionHeaders } from './fixtures/auth';

const catalog = API_URL + '/dpms/catalog';
const auto = API_URL + '/autogen';
const previewUrl = auto + '/preview';
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

async function read<T>(page: Page, url: string): Promise<T> {
  const response = await page.request.get(url, {
    maxRedirects: 0,
    headers: await sessionHeaders(page),
  });
  expect(response.ok()).toBeTruthy();
  return response.json();
}

// The other editor uses the real register, execute and acknowledgement path.
async function changeCatalog(page: Page, edit: (groups: CatalogGroup[]) => void) {
  const headers = await sessionHeaders(page);
  const base = await read<Catalog>(page, catalog);
  const groups = structuredClone(base.groups);
  edit(groups);
  const requestId = randomUUID();
  const url = catalog + '/requests';
  const registered = await page.request.post(url, {
    maxRedirects: 0,
    headers,
    data: { requestId, input: { revision: base.revision, base, groups } },
  });
  expect(registered.status()).toBe(200);
  const executed = await page.request.post(url + '/' + requestId + '/execute', {
    maxRedirects: 0,
    headers,
  });
  expect(await executed.json()).toMatchObject({ status: 'APPLIED' });
  expect(
    (await page.request.post(url + '/' + requestId + '/ack', { maxRedirects: 0, headers })).ok()
  ).toBeTruthy();
}

async function fit(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true
  );
}

async function ray(page: Page) {
  await button(page, 'Match Ray Test').first().click();
  await button(page, 'Confirm Ray Test').first().click();
}

test('Move a mapped type by ID, undo, change sign and save one reviewed catalog on a phone', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 690 });
  await loginAsAdmin(page);
  await page.goto('/dpm?tab=edit');
  const original = await read<Catalog>(page, catalog);
  const edit = button(page, 'Edit Picked Up Block in Type G');
  await edit.click();
  await page.locator('#name').fill('Coverage');
  await page.locator('#points').fill('51');
  await button(page, 'Stage changes').click();
  await expect(page.locator('#points')).toBeVisible();
  await page.locator('#points').fill('-50');
  await page.locator('#group').selectOption({ label: 'Type L' });
  await page.locator('#position').selectOption('1');
  await button(page, 'Stage changes').click();
  await expect(button(page, 'Edit Coverage in Type L')).toContainText('Gold');
  await button(page, 'Undo').click();
  await edit.click();
  await page.locator('#name').fill('Coverage');
  await page.locator('#points').fill('-50');
  await page.locator('#group').selectOption({ label: 'Type L' });
  await page.locator('#position').selectOption('1');
  await button(page, 'Stage changes').click();
  await button(page, 'Review changes').click();
  await fit(page);
  await page.getByRole('checkbox', { name: /Confirm point sign changes/i }).check();
  await button(page, 'Save changes').click();
  await expect(page.getByText('DPM types saved.')).toBeVisible();
  const saved = await read<Catalog>(page, catalog);
  const type = original.groups[0].types[0];
  expect(saved.groups[1].types[0]).toEqual({ ...type, name: 'Coverage', points: -50 });
  expect(saved.groups[0].types.some((item) => item.id === type.id)).toBe(false);
  expect((await read<Batch>(page, previewUrl)).rows[0].mapping).toMatchObject({
    typeId: type.id,
    group: 'Type L',
    type: 'Coverage',
    points: -50,
  });
});

test('a stale editor reapplies its own group change without reverting a concurrent rename', async ({
  page,
}) => {
  await loginAsAdmin(page);
  await page.goto('/dpm?tab=edit');
  await button(page, 'Edit group Type G').click();
  await page.locator('#name').fill('Service');
  await button(page, 'Stage changes').click();
  await button(page, 'Review changes').click();
  await changeCatalog(page, (groups) => {
    groups[1].name = 'Late';
  });
  await button(page, 'Save changes').click();
  await expect(page.getByRole('heading', { name: 'DPM types changed' })).toBeVisible();
  await expect(page.getByText(/Late/).first()).toBeVisible();
  await button(page, 'Reapply changes').click();
  await button(page, 'Review changes').click();
  await button(page, 'Save changes').click();
  await expect(page.getByText('DPM types saved.')).toBeVisible();
  expect((await read<Catalog>(page, catalog)).groups.slice(0, 2).map((g) => g.name)).toEqual([
    'Service',
    'Late',
  ]);
});

test('removing the last mapping explains its impact and never consumes the day', async ({
  page,
}) => {
  await loginAsAdmin(page);
  await changeCatalog(page, (groups) => {
    for (const type of groups.flatMap((g) => g.types)) if (type.colorId === 10) delete type.colorId;
  });
  await page.goto('/autogen');
  await ray(page);
  await button(page, 'Review submission').click();
  const editor = await page.context().newPage();
  await editor.goto('/dpm?tab=edit');
  await button(editor, 'Edit Picked Up Block in Type G').click();
  await button(editor, 'Remove type').click();
  await button(editor, 'Review changes').click();
  await expect(editor.getByText(/AutoGen will stop/i)).toBeVisible();
  await expect(editor.getByText(/Gold/).first()).toBeVisible();
  await button(editor, 'Save changes').click();
  await expect(editor.getByText('DPM types saved.')).toBeVisible();
  await button(page, 'Submit 20 DPMs for Dec 25').click();
  await expect(page.getByRole('heading', { name: 'No active mappings' })).toBeVisible();
  await expect(page.getByText(/Gold/).first()).toBeVisible();
  expect(await read(page, auto + '/requests')).toEqual([]);
  expect(await read(page, previewUrl)).toMatchObject({ state: 'PREVIEW', rows: [], mappings: [] });
});

test('20 shifts survive an outage, empty, duplicate and malformed feeds, and an altered review', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 690 });
  await login(page, accounts.SUPERVISOR.email);
  await control('feed-offline');
  await page.goto('/autogen');
  await expect(page.getByRole('heading', { name: 'WhenToWork unavailable' })).toBeVisible();
  await control('feed-empty');
  await button(page, 'Refresh').click();
  await expect(page.getByRole('heading', { name: 'No eligible shifts' })).toBeVisible();
  for (const mode of ['feed-malformed', 'feed-duplicate'] as const) {
    await control(mode);
    const fresh = page.waitForResponse((response) => response.url() === previewUrl);
    await button(page, 'Refresh').click();
    const batch: Batch = await (await fresh).json();
    expect(batch.issues.length + batch.rows.flatMap((row) => row.issues).length).toBeGreaterThan(0);
    await expect(button(page, 'Review submission')).toBeDisabled();
    await fit(page);
  }
  expect(await read(page, auto + '/requests')).toEqual([]);
  await control('feed-default');
  await button(page, 'Refresh').click();
  await ray(page);
  await button(page, 'Review submission').click();
  await expect(
    page.getByText('20 matched shifts · 1 new or changed match', { exact: true })
  ).toBeVisible();
  await control('feed-change');
  await button(page, 'Submit 20 DPMs for Dec 25').click();
  await expect(page.getByRole('heading', { name: 'Changes since review' })).toBeVisible();
  await expect(page.getByText(/0630/).first()).toBeVisible();
  await expect(page.getByText(/0600/).first()).toBeVisible();
  await expect(button(page, 'Match Alex Kim').first()).toBeVisible();
  await expect(button(page, 'Review submission')).toBeDisabled();
  await fit(page);
  expect(await read(page, previewUrl)).toMatchObject({ state: 'PREVIEW' });
});

test('120 rows stay together with zero, negative, overnight and explicitly matched same-name accounts', async ({
  page,
}) => {
  await page.setViewportSize({ width: 768, height: 920 });
  await loginAsAdmin(page);
  await changeCatalog(page, (groups) => {
    groups[0].types[0].points = 0;
  });
  await control('feed-large');
  await page.goto('/autogen');
  const before = await read<Batch>(page, previewUrl);
  expect(before.rows).toHaveLength(120);
  expect(before.excluded).toEqual({ unpublished: 1, nonBlock: 1, unmapped: 1 });
  await ray(page);
  await button(page, 'Match Alex Kim').first().click();
  await page
    .getByRole('button', { name: /Confirm Alex Kim.*Account #10/ })
    .first()
    .click();
  await fit(page);
  await button(page, 'Review submission').click();
  await button(page, 'Submit 120 DPMs for Dec 25').click();
  await expect(page.getByRole('heading', { name: 'Batch submitted' })).toBeVisible();
  await control('feed-offline');
  await control('restart');
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Batch submitted' })).toBeVisible();
  const after = await read<Batch>(page, previewUrl);
  expect(after.state).toBe('COMPLETE');
  expect(after.submittedAt).toBeTruthy();
  expect(after.rows).toHaveLength(120);
  expect(after.rows.find((row) => row.shiftId === 's120')).toMatchObject({
    start: '2300',
    end: '0100',
    endDate: '2026-12-26',
    notes: 'Paired shift 120',
  });
  expect(after.rows.find((row) => row.shiftId === 's2')).toMatchObject({
    person: { id: 10 },
    notes: '',
    suggestions: [],
  });
  expect(after.rows.filter((row) => row.mapping.points === 0)).toHaveLength(119);
  expect(after.rows.filter((row) => row.mapping.points < 0)).toHaveLength(1);
  await fit(page);
});

test('a new group and its first type save together and survive a lost execution reply', async ({
  page,
}) => {
  await loginAsAdmin(page);
  await page.goto('/dpm?tab=edit');
  await button(page, 'Add group').click();
  await page.locator('#name').fill('Night routes');
  await button(page, 'Stage changes').click();
  await button(page, 'Add type to Night routes').click();
  await page.locator('#name').fill('Coverage');
  await page.locator('#points').fill('0');
  await button(page, 'Stage changes').click();
  await button(page, 'Review changes').click();
  let executions = 0;
  await page.route(catalog + '/requests/*/execute', async (route) => {
    executions++;
    const result = await route.fetch({ maxRedirects: 0, maxRetries: 0 });
    expect(result.status()).toBe(200);
    await route.abort('connectionreset');
  });
  await button(page, 'Save changes').click();
  await expect(button(page, 'Check status')).toBeVisible();
  await button(page, 'Check status').click();
  await expect(page.getByText('DPM types saved.')).toBeVisible();
  await page.reload();
  await expect(button(page, 'Edit Coverage in Night routes')).toBeVisible();
  const saved = await read<Catalog>(page, catalog);
  expect(saved.groups.filter((g) => g.name === 'Night routes')).toEqual([
    {
      id: expect.any(Number),
      name: 'Night routes',
      types: [{ id: expect.any(Number), name: 'Coverage', points: 0 }],
    },
  ]);
  expect(executions).toBe(1);
});

test('an outage during execute keeps the exact 20 reviewed shifts recoverable after restart', async ({
  page,
}) => {
  await login(page, accounts.ANALYST.email);
  await page.goto('/autogen');
  await ray(page);
  await button(page, 'Review submission').click();
  await page.route(
    auto + '/requests/*/execute',
    async (route) => {
      await control('feed-offline');
      await route.continue();
    },
    { times: 1 }
  );
  await button(page, 'Submit 20 DPMs for Dec 25').click();
  await expect(button(page, 'Check status')).toBeVisible();
  const open = await read<{ requestId: string; status: string }[]>(page, auto + '/requests');
  expect(open).toHaveLength(1);
  expect(open[0].status).toBe('REGISTERED');
  await control('restart');
  await page.reload();
  await expect(button(page, 'Retry submission')).toBeVisible();
  await control('feed-default');
  await button(page, 'Retry submission').click();
  await button(page, 'Submit 20 DPMs for Dec 25').click();
  await expect(page.getByRole('heading', { name: 'Batch submitted' })).toBeVisible();
  const receipt = await read<{ result: Batch; status: string }>(
    page,
    auto + '/requests/' + open[0].requestId
  );
  expect(receipt.status).toBe('APPLIED');
  expect(receipt.result.rows).toHaveLength(20);
  expect(receipt.result.rows.every((r) => r.person?.id === 8)).toBe(true);
});
