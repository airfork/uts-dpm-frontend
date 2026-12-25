# Angular Foundations Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Prove the approved typography, theme tokens and point display in a development-only Angular gallery without switching operational screens.

**Architecture:** Use a default empty route collection and replace it only in development. Lazy-load the gallery with the scoped reference stylesheet and an Angular pipe. Keep preview samples outside the release graph.

**Tech Stack:** Angular 21 standalone components, TypeScript, Karma/Jasmine, Playwright Chromium, Node 22.

---

Completed locally. See [verification results and deviations](redesign-progress.md#1--foundation-work).

Start after milestone 0 of the [program plan](2026-12-25-redesign-implementation.md), independently of the [database baseline](2026-12-25-02-database-baseline.md). Run from the frontend root with the milestone's installed dependencies and checked-in design assets available. Recheck main `18f1389` against [Design](../../DESIGN.md), [balance rules](../../WORKFLOWS.md#balances-and-history) and [handoff](../../HANDOFF.md).

## File map and boundaries

| Path | Responsibility |
| --- | --- |
| `src/app/shared/pipes/signed-points.pipe.ts` and `signed-points.pipe.spec.ts` | New presentation-only formatter and unit contract |
| `src/app/app.routes.ts`, `angular.json` | Replace the existing unconditional preview registration with a development-only collection |
| `src/app/preview.routes.ts`, `src/app/preview.routes.development.ts` | New default and development route lists |
| `src/app/design-preview/foundations.component.ts` | New gallery fixture using the shared pipe and reference CSS |
| `tests/e2e/foundations.spec.ts`, `tests/check-gallery-build.cjs` | New browser and release checks |
| `.github/workflows/firebase-hosting-merge.yml`, `.github/workflows/firebase-hosting-pull-request.yml` | Check the actual deployment build before either Firebase action |

Main already registers `/design-preview` without a build boundary. Preserve it locally and isolate both that legacy demo and the new `/redesign-gallery`. Leave the sign-in screen, guards, operational routes, theme preference, Poppins and existing consumers of `PointsPipe` and `PointsDisplayPipe` unchanged. The former suppresses zero and the latter suppresses missing values. Migrate usages screen by screen in subsequent slices, then remove unused formatters. Keep API and workbook values numeric.

### Task 1 · Signed point display

- [x] Add `src/app/shared/pipes/signed-points.pipe.spec.ts`.

```ts
import { SignedPointsPipe } from './signed-points.pipe';

describe('SignedPointsPipe', () => {
  const samples: [number | null | undefined, string][] = [
    [null, 'Unavailable'], [undefined, 'Unavailable'], [NaN, 'Unavailable'],
    [0, '0 pts'], [-0, '0 pts'], [1, '+1 pt'], [-1, '−1 pt'],
    [50, '+50 pts'], [-50, '−50 pts'], [-125, '−125 pts'],
  ];
  samples.forEach(([value, expected], i) => {
    it('formats case ' + i, () => expect(new SignedPointsPipe().transform(value)).toBe(expected));
  });
});
```

- [x] Run `npm run test:headless -- --include=src/app/shared/pipes/signed-points.pipe.spec.ts`. Expect the compiler to report the missing pipe import. A browser or runner error is a setup failure.
- [x] Add `src/app/shared/pipes/signed-points.pipe.ts`. Do not clamp historical amounts or use truthiness to decide availability.

```ts
import { Pipe, PipeTransform } from '@angular/core';

@Pipe({ name: 'signedPoints', standalone: true })
export class SignedPointsPipe implements PipeTransform {
  transform(value: number | null | undefined): string {
    if (value === null || value === undefined || !Number.isFinite(value)) return 'Unavailable';
    const sign = value > 0 ? '+' : value < 0 ? '−' : '';
    return sign + Math.abs(value) + (Math.abs(value) === 1 ? ' pt' : ' pts');
  }
}
```

- [x] Run `npm run test:headless -- --include=src/app/shared/pipes/signed-points.pipe.spec.ts`. Expect ten passing examples. Confirm both legacy pipes are untouched.
- [x] Commit the two files only.

```sh
git add src/app/shared/pipes/signed-points.pipe{,.spec}.ts
git commit -m "Add signed point display for redesigned Angular views"
```

### Task 2 · Development entry and production exclusion

- [x] Add `tests/check-gallery-build.cjs`. Inspect all emitted JS, including lazy chunks, and the production build input graph.

```js
const assert = require('node:assert/strict');
const { readFileSync, readdirSync } = require('node:fs');
const { join } = require('node:path');
const root = 'dist/uts-dpm';
const inputs = Object.keys(JSON.parse(readFileSync(join(root, 'stats.json'), 'utf8')).inputs)
  .map((name) => name.replaceAll('\\', '/'));
assert(inputs.some((name) => name.endsWith('src/main.ts')), 'unexpected build metadata');
for (const name of inputs) {
  assert.doesNotMatch(name, /src\/app\/(design-preview\/|preview\.routes\.development\.ts)/);
}
const browser = join(root, 'browser');
const scripts = readdirSync(browser, { recursive: true }).filter((name) => name.endsWith('.js'));
assert(scripts.length > 0, 'no browser scripts checked');
for (const name of scripts) {
  const js = readFileSync(join(browser, name), 'utf8');
  assert.doesNotMatch(js, /design-preview|redesign-gallery|uts-foundations-fixture/, name);
}
```

- [x] Run `npm run build:prod -- --stats-json && node tests/check-gallery-build.cjs`. On main, expect the assertion to catch the existing design-preview import. Missing metadata or a failed build is a setup failure.
- [x] Add `tests/e2e/foundations.spec.ts`. Use the existing Playwright configuration on port 4200 with a fresh development server. No login, API fixture or external font host is needed.

```ts
import { test, expect } from '@playwright/test';

for (const width of [320, 390, 768, 1280]) {
  test('local theme and point display at ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.emulateMedia({ colorScheme: 'light' });
    await page.goto('/redesign-gallery');
    const sample = page.getByTestId('uts-foundations-fixture');
    await expect(sample).toHaveCSS('background-color', 'rgb(253, 254, 254)');
    await expect(sample.getByRole('listitem')).toHaveText([
      '+2 pts', '−1 pt', '0 pts', 'Unavailable',
    ]);
    expect(await sample.evaluate(async (el) => {
      const faces = await document.fonts.load('600 16px "Source Sans 3"');
      return faces.length > 0 && getComputedStyle(el).fontFamily.includes('Source Sans 3');
    })).toBe(true);
    await page.getByRole('button', { name: 'Use dark theme' }).click();
    await expect(sample).toHaveCSS('background-color', 'rgb(23, 34, 57)');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    expect(await page.evaluate(() => localStorage.getItem('theme'))).toBeNull();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.getByRole('button', { name: 'Use light theme' }).click();
    await expect(sample).toHaveAttribute('data-theme', 'light');
  });
}
```

- [x] Run `CI=1 npm run e2e -- tests/e2e/foundations.spec.ts --retries=0 --max-failures=1`. Expect no gallery fixture. Free port 4200 before starting the command.
- [x] Create `src/app/preview.routes.ts` with the following contents. In `src/app/app.routes.ts` import `PREVIEW_ROUTES` from `./preview.routes` and replace just the current `design-preview` route object with `...PREVIEW_ROUTES,`. Leave the users, errors and final wildcard entries in their current order.

```ts
import { Route } from '@angular/router';

export const PREVIEW_ROUTES: Route[] = [];
```

- [x] Create `src/app/preview.routes.development.ts` with both local demos.

```ts
import { Route } from '@angular/router';

export const PREVIEW_ROUTES: Route[] = [
  {
    path: 'design-preview',
    loadComponent: () =>
      import('./design-preview/design-preview.component').then((m) => m.DesignPreviewComponent),
  },
  {
    path: 'redesign-gallery',
    loadComponent: () =>
      import('./design-preview/foundations.component').then((m) => m.FoundationsComponent),
  },
];
```

- [x] In `angular.json` add the following member to `projects.uts-dpm.architect.build.configurations.development`. Keep all current development settings and the separate production environment replacement. The existing serve target already selects development.

```json
"fileReplacements": [
  {
    "replace": "src/app/preview.routes.ts",
    "with": "src/app/preview.routes.development.ts"
  }
]
```

- [x] Create `src/app/design-preview/foundations.component.ts`. Keep the theme override local to the fixture. Reuse [system.css](../../design-system/system.css) directly in the lazy component. Its relative font URL resolves to the bundled Source Sans 3 asset. Retain [OFL.txt](../../design-system/OFL.txt). No global style import, sample data service or guide JavaScript.

```ts
import { Component, signal, ViewEncapsulation } from '@angular/core';
import { SignedPointsPipe } from '../shared/pipes/signed-points.pipe';

@Component({
  selector: 'app-foundations',
  standalone: true,
  imports: [SignedPointsPipe],
  encapsulation: ViewEncapsulation.None,
  styleUrl: '../../../docs/design-system/system.css',
  template: `
    <main class="uts" data-testid="uts-foundations-fixture"
          [attr.data-theme]="dark() ? 'dark' : 'light'" style="padding: var(--space-4)">
      <h1>UTS DPM · Foundations</h1>
      <button type="button" class="action outline" (click)="dark.set(!dark())">
        {{ dark() ? 'Use light theme' : 'Use dark theme' }}
      </button>
      <ul class="numbers" aria-label="Example point amounts">
        @for (amount of amounts; track amount) {
          <li>{{ amount | signedPoints }}</li>
        }
      </ul>
    </main>
  `,
})
export class FoundationsComponent {
  readonly dark = signal(document.documentElement.getAttribute('data-theme') === 'dark');
  readonly amounts = [2, -1, 0, null];
}
```

- [x] Run `CI=1 npm run e2e -- tests/e2e/foundations.spec.ts --retries=0`. Expect four passes. At `npm start`, manually check both local demos, keyboard focus, the browser's dark preference and a saved theme override. Return to the existing login view. Verify its colors, font and layout match the baseline.
- [x] Run `npm run build:prod -- --stats-json && node tests/check-gallery-build.cjs`. Expect exit 0. In **both** hosting jobs replace the existing install and build step with the following step immediately before the Firebase action. Leave triggers and destinations unchanged. The action must publish the checked `dist/uts-dpm/browser` without rebuilding. Keep stats outside that directory.

```yaml
- run: npm ci --legacy-peer-deps && npm run build:prod -- --stats-json && node tests/check-gallery-build.cjs
```

- [x] Inspect both job definitions. Verify deployment depends on successful completion of the check, with no error suppression or intervening build. Test the failure path locally using the original preview import and then restore the isolated route. Never trigger a live deploy to test this change.
- [x] Run `npm run lint && npm run typecheck && npm run test:headless && node docs/design-system/check.cjs`. Resolve regressions against milestone 0 without modifying unrelated screens.
- [x] Commit the development route, sample and tests together. Record the tested revision and outcomes in the program handoff. No merge or deployment in this slice.

```sh
git add angular.json src/app/app.routes.ts src/app/preview.routes{,.development}.ts
git add src/app/design-preview/foundations.component.ts tests/e2e/foundations.spec.ts tests/check-gallery-build.cjs
git add .github/workflows/firebase-hosting-merge.yml .github/workflows/firebase-hosting-pull-request.yml
git commit -m "Isolate design previews and exercise Angular theme foundations"
```

**Exit condition.** Only local development exposes the fixtures. The reusable point pipe distinguishes zero from unavailable. Before adopting the font in operational screens, package its license with the distributed font. Move the shared CSS ownership once and verify token parity at that later migration boundary.
