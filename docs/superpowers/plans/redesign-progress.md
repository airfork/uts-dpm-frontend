# Redesign implementation progress

Both repositories use local `airfork/redesign` worktrees. The implementation plan and frozen design references were carried forward in frontend `9f6d171`. Keep the [workflow specification](../../WORKFLOWS.md), [program plan](2026-12-25-redesign-implementation.md) and [release scenarios](../../HANDOFF.md#acceptance-scenarios) together. No merge, push, production operation or live delivery belongs to these packages.

## 0 · Baseline verified

| Repository | Main baseline | Local worktree relative to ~/orca/workspaces |
| --- | --- | --- |
| Angular | `18f1389` | `uts-dpm-frontend/redesign` |
| Spring Boot | `35e9444` | `uts-dpm/redesign` |

On December 25, 2026, both worktrees started clean. `git rev-parse main origin/main` matched the reviewed refs. Backend `git diff --exit-code origin/main..main -- src` passed. Backend main carries the local bootstrap fix beyond `cd40d56`. No schema version or migration has been applied.

Frontend used Node 22.14.0, Google Chrome and the pinned Playwright Chromium. Run from the frontend root.

```sh
npm ci --legacy-peer-deps
npx playwright install chromium
npm run typecheck
npm run lint
npm run format:check
npm run test:coverage
npm run build:prod
node docs/design-system/check.cjs
```

All checks passed after installing the missing pinned browser. 760 tests passed, 76.45% line coverage. The current production output includes a 28.80 kB design-preview chunk. The existing 7.19 kB edit-dpms stylesheet exceeds the 4 kB warning threshold. Installation reported 84 dependency advisories including 7 critical. Triage separately before release. The lockfile and thresholds are unchanged.

Backend used Temurin 21.0.6, Docker Desktop 29.10.2 and disposable PostgreSQL 16 Alpine containers. The Spring tests supply database URLs through Testcontainers and stub mail and scheduling calls. `./mvnw verify` passed all 95 tests with zero skipped and met the existing JaCoCo threshold.

### Five contract checks on paper

These are expected outcomes. The connected tests await the paired environment in 2C.

| Case | Required result |
| --- | --- |
| Review | Two authorized decisions against the same pending record and balance revision produce one terminal result. An unchanged −1 approval at +4 yields +3. Denial leaves +4. A changed balance invalidates a second preview. |
| Administration | Convert +4 to full-time, close pending and keep the +2 approval. An admin reversal then yields −2. On a separate copy, bulk reset hides the approval and leaves −1 pending. Approving yields −1. Name-only edits preserve a concurrent +6. |
| Interrupted submission | Account B stays selected by ID. Register and freeze before execution. Same-owner replay after a lost response returns one result even after rename. Wrong account gets no details. Rejection is terminal. A deep link targets the authorized record at the inclusive six-month cutoff, then the safe unavailable state after it ages out. |
| Daily batch | Empty and invalid batches reserve nothing. A valid nonempty batch wins once by Eastern day. A replay reads its own receipt before checking the new day. Other submissions receive a day-complete outcome. Existing legacy markers still occupy their dates. |
| Report | Incomplete dates invalidate the preview. The snapshot fixes rows, sort and headings. Reassignment before release blocks the former manager from receiving any workbook bytes. |

## 1 · Foundation work

| Package | Local implementation commits | Evidence |
| --- | --- | --- |
| [1F · Angular](2026-12-25-01-angular-foundations.md) | `dd88d04` and `ef3d6c7` | 12 point cases, 772 Angular tests, four gallery sizes, both themes, login comparison and production bundle check |
| [1B · PostgreSQL](2026-12-25-02-database-baseline.md) | `6632f2f` and `b78b3f7` | Two fresh SQL installs per run, 18 focused tests, 98 backend tests, no skips, JaCoCo check passed |

### Frontend verification

```sh
npm run test:headless -- --include=src/app/shared/pipes/signed-points.pipe.spec.ts
npm run lint
npm run typecheck
npm run format:check
npm run test:headless
npm run test:coverage
npm run build:prod -- --stats-json && node tests/check-gallery-build.cjs
CI=1 npm run e2e -- tests/e2e/foundations.spec.ts --retries=0
node docs/design-system/check.cjs
```

The formatter spec initially failed on the missing import. Added infinity checks to the ten planned cases. Production inspection initially identified `design-preview.component.ts`. Both hosting jobs now check the same artifact they would publish. Neither workflow was triggered. The gallery test initially found no fixture, then exposed a Tailwind reset that rendered the title at weight 400. Explicit 700 in the scoped reference CSS restores the specified heading weight. The test checks headings, the 600 button, tabular amounts, keyboard activation, Source Sans 3, theme isolation and overflow at 320, 390, 768 and 1280 px.

For local inspection use `npm start` and open `/redesign-gallery` or `/design-preview`. A separate Chromium comparison at 390×844 found identical login screenshots in both themes before and after the route change. It checked the old preview, keyboard focus, local toggle, a saved override opposite to the OS preference and return to login. No operational screen has adopted the new pipe or theme yet.

### Backend verification

```sh
./mvnw -Dtest=LegacySqlBaselineTest test
./mvnw -Dtest=UserServiceTest#legacyBalancePaths test
./mvnw -Dtest=LegacySqlBaselineTest,UserServiceTest test
./mvnw verify
git diff --exit-code main -- src/main db_scripts
```

Omitting the fixture load produced the expected missing four rows. Restoring it passed twice on fresh containers. The current SQL bootstrap and the pinned legacy bootstrap use separate databases. All 15 includes resolve. The pinned init file and 14 included scripts match `35e9444` byte for byte. Only the user seed is replaced with synthetic identities and disabled passwords. Keeping the snapshot exact preserves a final blank line in `create_users.sql` flagged by `git diff --check main`.

The balance test initially observed +4 instead of zero with the reset omitted. With both actions present it verifies that conversion closes pending records and retains approved ones, while a bulk reset hides approved records and keeps pending work. Assertions reload persisted balances, employment status and record flags. These tests establish legacy behavior. They do not exercise an upgrade, rollback or live database.

## Next dependency

Prepare the [milestone 2 plans](2026-12-25-redesign-implementation.md#2--build-the-common-behavior-before-switching-screens) against the paired commits above. Review migration and request guarantees before changing persistence. Build the shared Angular controls and a separate local service harness with a controlled clock, mail sink and fake schedule provider. The full connected browser suite depends on that harness. Keep existing operational routes working until a workflow can be switched as a whole.
