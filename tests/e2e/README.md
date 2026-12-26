# E2E Tests

End-to-end tests for UTS DPM using Playwright.

## Running tests

Use Node 22 and Playwright Chromium. Gallery-only tests can run without an API.

```sh
npx playwright test foundations.spec.ts calendar.spec.ts dialog.spec.ts fields.spec.ts ledger.spec.ts
```

For connected tests use a separate local backend redesign checkout with Java 21, Docker and no active profiles or credentials. Run `./paired.sh start` there in the foreground. See the backend's `docs/paired.md`. In another shell set `DPM_PAIR` to that checkout, then run from this frontend root.

```sh
export DPM_PAIR=/absolute/path/to/backend/redesign
"$DPM_PAIR/paired.sh" ready
CI=1 npm run e2e -- --project=chromium --workers=1 --retries=0 --reporter=line
"$DPM_PAIR/paired.sh" stop
```

Playwright starts its own Angular server on port 4200. The launcher owns the API on port 8080 and a disposable PostgreSQL container. Use a single worker and keep both ports free before startup. Each connected scenario resets the test database, recording mailbox and signing key. A restart within a scenario retains all three. No live accounts or external providers are needed.

Use `import { test, expect } from './fixtures/paired'` for connected specs. Use `fixtures/auth.ts` for role-specific login. The shared fixture verifies the test environment, blocks external browser requests and controls resets. Use the regular Playwright import only for self-contained gallery examples.

## Test Structure

- **`login.spec.ts`** - Sign-in, return destinations and the legacy required password change
- **`catalog-autogen.spec.ts`** - Staged mobile edits, stale comparison, mapping loss and synthetic shifts. Uses the paired socket to change the schedule, stop the feed and restart the API during recovery. No provider account is needed.
- **`exports.spec.ts`** - Authorized report filters, stale preview recovery, session continuity and Excel downloads after a real roster transfer.
- **`administration.spec.ts`** - Invitation and recovery mail, exact expiry, link reuse, account switching, revocation and overlapping address edits. The fixture requires schema 9 and seed 9. The local `advance-hour` command advances service time without waiting or changing browser time.
- **`admin-jobs.spec.ts`** - Reviewed reset, deletion and transfers, individual and bulk mail, lost response and restart.
- **`balances.spec.ts`** - Adjustments, employment changes, pending closures, reversals, correction mail, concurrent edits, lost replies, a second tab and service restart.
- **`roster.spec.ts`** - Manager history and reassignment, former admin access, explicit manager selection, lost replies, competing edits and demotion with self-assignment
- **`navigation.spec.ts`** - Routing and access control tests
- **`dpm-creation.spec.ts`** - ID selection, duplicate warnings, editor navigation and draft recovery
- **`decision-recovery.spec.ts`** - Lost replies, restart, competing tabs, review and mailbox deep links
- **`history.spec.ts`** - Personal history, cutoff visibility, balance, focus and account isolation
- **`continuity.spec.ts`** - Account changes, expiry, delayed replies, lost responses and restart

## Writing Tests

### Basic Test Structure

```typescript
import { test, expect } from '@playwright/test';

test.describe('Feature Name', () => {
  test.beforeEach(async ({ page }) => {
    // Setup before each test
    await page.goto('/your-page');
  });

  test('should do something', async ({ page }) => {
    // Arrange
    await page.getByLabel('Username').fill('testuser');

    // Act
    await page.getByRole('button', { name: 'Submit' }).click();

    // Assert
    await expect(page).toHaveURL('/success');
  });
});
```

### Test Organization

1. **Group related tests** with `test.describe()`
2. **Use beforeEach** for common setup
3. **Use descriptive test names** starting with "should"
4. **Follow AAA pattern**: Arrange, Act, Assert

### Selectors

Prefer these selectors in order of priority:

1. **Role-based**: `page.getByRole('button', { name: 'Submit' })`
2. **Label-based**: `page.getByLabel('Username')`
3. **Text-based**: `page.getByText('Welcome')`
4. **Test IDs** (if added): `page.getByTestId('submit-button')`
5. **CSS selectors** (last resort): `page.locator('.btn-primary')`

### Best Practices

- **Keep tests independent** - Each test should work in isolation
- **Use specific assertions** - Prefer `toHaveURL()` over generic `toBeTruthy()`
- **Wait for elements** - Use `await expect()` which auto-waits
- **Avoid hard-coded waits** - Don't use `page.waitForTimeout()` unless necessary
- **Clean up after tests** - Reset state if needed in `afterEach()`

### Authentication Helper (TODO)

When test environment is ready, create authentication helpers:

```typescript
// tests/e2e/helpers/auth.ts
export async function loginAsAdmin(page: Page) {
  await page.goto('/login');
  await page.getByLabel(/username/i).fill('admin');
  await page.getByLabel(/password/i).fill('adminpass');
  await page.getByRole('button', { name: /log in/i }).click();
  await page.waitForURL('/home');
}

export async function loginAsManager(page: Page) {
  // ...
}

export async function loginAsDriver(page: Page) {
  // ...
}
```

### Page Object Pattern (Optional)

For complex pages, consider using Page Objects:

```typescript
// tests/e2e/pages/login.page.ts
export class LoginPage {
  constructor(private page: Page) {}

  async goto() {
    await this.page.goto('/login');
  }

  async login(username: string, password: string) {
    await this.page.getByLabel(/username/i).fill(username);
    await this.page.getByLabel(/password/i).fill(password);
    await this.page.getByRole('button', { name: /log in/i }).click();
  }
}

// Usage in tests
const loginPage = new LoginPage(page);
await loginPage.goto();
await loginPage.login('testuser', 'testpass');
```

## Debugging failed tests

Use `npx playwright test continuity.spec.ts --debug` with the same paired environment. Screenshots and videos from failing cases are in `test-results/`. Run `npx playwright show-report` after using the default HTML reporter.

## Resources

- [Playwright Documentation](https://playwright.dev/)
- [Best Practices](https://playwright.dev/docs/best-practices)
- [Locators Guide](https://playwright.dev/docs/locators)
- [Assertions](https://playwright.dev/docs/test-assertions)
