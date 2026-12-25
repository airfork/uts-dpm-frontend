# Redesign implementation progress

Both repositories use local `airfork/redesign` worktrees. The implementation plan and frozen design references were carried forward in frontend `9f6d171`. Keep the [workflow specification](../../WORKFLOWS.md), [program plan](2026-12-25-redesign-implementation.md) and [release scenarios](../../HANDOFF.md#acceptance-scenarios) together. Publication is limited to the two `airfork/redesign` branches. Keep preview PRs, merges, deployments, production migrations and live delivery separate.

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

## 2 · Shared foundations

The [milestone 2 plan](2026-12-25-03-milestone-2.md) started from Angular `c1a0262` and Spring Boot `b78b3f7`. The tested implementation pair is Angular `ff52299` and Spring Boot `70008a1`. Both are local on `airfork/redesign`. The operational forms remain in place while the redesign components run in the development gallery.

### 2A · Database and service contracts

- Version 1 installs through the same scripts on a blank database and the populated legacy fixture. The upgrade runs in a serialized transaction. Ambiguous legacy days require explicit reconciliation. Three original markers survive as two occupied Eastern dates. A late concurrent insert cannot escape the bridge. Cleanup cannot free a day. A losing concurrent batch rolls back and returns the existing conflict. The compatibility screen identifies missing batch details and can recheck status without replaying a send.
- The migration preserves balances, relationships and original flags. It captures the submitter identity available at migration and keeps missing historical details unknown. Database triggers protect those facts and advance account, email, event and catalog revisions. The catalog service validates the reviewed group, type and both revisions under lock. Old clients omitting all selection revisions can still choose an active type.
- Internal decision examples on real PostgreSQL exercise registration, terminal rejection, replay, concurrent decisions, reversal, transaction faults, audit effects and mail intent. A verified owner can recover both pending and completed results without retaining the request ID. Acknowledging a result removes it from the recovery list and retains replay protection. Removing an event or recipient erases private receipt content while reserving the owner's request ID.
- A committed intent is claimed before provider contact. The dispatcher checks current address revision and event visibility under lock. Changed address, deletion, reset and reversal tests suppress stale mail. Ambiguous provider acceptance stays unconfirmed. A local recording sink received one eligible correction notice.

### 2B · Web and account boundaries

- Tokens bind to an account ID. A legacy token without an ID requires a new sign-in. The session endpoint verifies the current account and permissions, including the forced password path. The five role landings, cross-account changes, API denials, staff My DPMs, admin bookmarks, query navigation, Back and sign-out run against the pair.
- Unsent manual entries stay in tab memory. Same-account recovery rechecks the catalog and requires a fresh recipient choice because the legacy form uses a label. A late successful response clears only the matching attempt. A lost response leaves a read-only warning. Definite rejection permits edits after verified return. Account changes and loss of entry permission discard private work.
- The guide and Angular shell share the theme and local font. The development gallery exercises identity lookup, service date, time and signed amounts, notice and decision states, modal focus, ledger selection and responsive paging. Chromium screenshots inspected at 320, 390, 768 and 1280 px showed no document overflow. The light and dark gallery, desktop approvals, compact task and account menus and tablet entry page were checked. The legacy forms still have their original visual treatment. No assistive technology speech testing was performed.

### 2C · Reproduce the pair

Use Java 21, Docker, Node 22.14.0 and the installed Playwright Chromium. Use a separate backend checkout for the launcher because Maven clean removes its control socket. Verification used a temporary copy of the same backend files. See backend `docs/paired.md` and [the browser guide](../../../tests/e2e/README.md). The launcher binds to loopback and owns a disposable PostgreSQL 16 container. A fixed Eastern clock, synthetic identities, schedule double and in-memory mail sink keep this work separate from live operations.

In the backend test checkout run `./paired.sh start` in the foreground. From a second shell in the frontend root set `DPM_PAIR` to the absolute backend test checkout path.

```sh
"$DPM_PAIR/paired.sh" ready
"$DPM_PAIR/paired.sh" reset
CI=1 npm run e2e -- --project=chromium --workers=1 --retries=0 --reporter=line
"$DPM_PAIR/paired.sh" restart
"$DPM_PAIR/paired.sh" stop
```

Readiness reports schema 1 and fixture 1. Reset rebuilds the database and rotates credentials. Restart preserves the signing key, data and mailbox. Each connected test uses the local control socket, resets the fixture and blocks external browser traffic. The untouched milestone 1 browser suite passed 28 with three existing skips for field validation, autocomplete and creation. The updated suite passed 48 with zero skips, including all three cases. Lost-response tests let the real POST commit, dropped the reply and verified one pending manual row after restart or an occupied AutoGen day with one POST.

### Verification and review

Backend commands from its implementation root

```sh
./mvnw test -Dtest=RedesignMigrationTest,SubmissionReceiptTest,DpmServiceTest,AuthControllerTest,UserControllerTest
./mvnw clean verify
git diff --cached --check
```

The focused run passed 50 tests. The full run passed 148 with no skips and met the existing JaCoCo gate. Inspection of the packaged jar found no paired launcher or fixture. The clean install, populated upgrade, interrupted upgrade, rehearsal rollback, restart, rerun and concurrent scenarios used disposable PostgreSQL only. No upgrade has run on a shared or production database.

Frontend commands from its implementation root, in addition to the browser suite above

```sh
npm run typecheck
node_modules/.bin/tsc --noEmit --skipLibCheck --moduleResolution bundler --module esnext --target es2022 --strict tests/e2e/*.spec.ts
npm run lint
npm run format:check
npm run test:headless
npm run test:coverage
npm run build:prod -- --stats-json
node tests/check-gallery-build.cjs
node docs/design-system/check.cjs
cmp docs/design-system/OFL.txt dist/uts-dpm/browser/assets/source-sans-3/OFL.txt
git diff --cached --check
```

All passed. 787 Angular tests ran with 70.89% line coverage. The milestone 0 baseline was 76.45%. Browser tests are separate from this percentage. The existing 7.19 kB editor stylesheet still exceeds the 4 kB warning level. No budget was raised. Production excludes the gallery. Both guide themes passed at nine widths, including contrast checks, forced colors, 2× text, embedded and offline use.

Independent plan and implementation reviews led to explicit late-write protection, durable request reservations, current-account checks during password setup, mutually exclusive legacy decisions, draft isolation and dismissal of editor confirmations on Back. Real HTTP checks also found a servlet error dispatch changing 403 into 401. The suite now asserts the distinction. Delayed directory data, lost and late replies and definite rejection during session interruption have regression coverage.

## 3 · First connected workflow

The [connected workflow plan](2026-12-25-04-connected-workflow.md) started at frontend `01efee9` and backend `70008a1`. The tested code pair is Angular `3ba3fc5` and Spring Boot `58091fd`. Use both redesign branches together. The paired environment now requires schema 2 and fixture 2.

### What changed

- Entry resolves people by ID, revalidates catalog revisions and requires a deliberate type selection. Undo, warnings and recovery preserve the intended shift. Retrying a lost cancellation cannot submit a DPM. A competing request needs separate review.
- The server records the author, type and group labels. Earlier events retain the labels available at migration and unknown suggestions remain unknown. A regression test reproduced a rename changing the displayed event, then verified original labels in compatibility views and the existing spreadsheet mapper.
- Managers see the oldest submissions in their current roster. Admins can narrow the whole queue to their reports. Search runs before pagination. Decisions verify the event, balance and history cutoff at commit. A changed amount or denial requires confirmation. Recovered registrations require review before retry, including after another tab registered the opposite action.
- The queue refreshes every minute while visible. Selecting a record or using Forward rechecks scope before exposing details. Refresh also checks outstanding receipts. Browser tests reassigned a synthetic driver through the admin API and verified the previous manager lost the detail link and the private receipt.
- Balance and recent history load independently. An authorized email link opens the exact event even beyond page one. History uses an inclusive six-calendar-month Eastern cutoff on entry time. Older approvals link to the balance. The queue shortcut uses seven days without implying a deadline. A second date appears on the history row for entry more than one Eastern calendar day after the shift, allowing routine overnight submissions.
- The old manual POST and decision PATCH are retired. Read compatibility remains. Pending records in the admin profile link to the review queue. Admin-only reversal belongs to 4C. AutoGen retains its earlier identity handling until milestone 5.

### Verification

The overnight case selected the second Alex Kim, account 10, entered 2315–0130, lost the committed submission response, restarted Spring and reloaded. It found one pending event, zero effects and zero accepted notices. The assigned manager approved +2. After a second lost reply, restart and reload, the database and local mailbox showed **one event, one decision effect and one accepted approval**. Only account 10 received mail. HTML and plain text omitted the note. Login through the link opened the matching event with the note and a +2 balance. A separate denial produced no mail. Twelve additional equal-time submissions exercised ordering, filters and automatic selection after a decision.

Run in the backend implementation root with Java 21 and Docker.

```sh
./mvnw test -Dtest=UserDpmServiceTest,DpmControllerTest,SubmissionReceiptTest
./mvnw clean verify
python3 - <<'PY'
import glob,zipfile
assert not [n for n in zipfile.ZipFile(glob.glob("target/*.jar")[0]).namelist() if 'paired' in n.lower()]
PY
git diff --cached --check
git diff --check 70008a1..HEAD
```

40 focused tests and 173 total passed with zero skips. JaCoCo met its configured thresholds. The release jar contained no paired files. Migration tests used fresh and populated disposable databases, including a version 1 receipt surviving the upgrade. No shared database was touched.

Run in the Angular implementation root on Node 22.14.0.

```sh
npm run typecheck
node_modules/.bin/tsc --noEmit --skipLibCheck --moduleResolution bundler --module esnext --target es2022 --strict tests/e2e/*.spec.ts
npm run lint
npm run format:check
npm run test:headless
npm run test:coverage
npm run build:prod -- --stats-json
node tests/check-gallery-build.cjs
node docs/design-system/check.cjs
cmp docs/design-system/OFL.txt dist/uts-dpm/browser/assets/source-sans-3/OFL.txt
git diff --cached --check
git diff --check 01efee9..HEAD
```

751 Angular tests passed with 74.65% line coverage. Tests for retired forms were replaced. The existing editor stylesheet warning remains at 7.19 kB against 4 kB. Budgets are unchanged. The build excludes the gallery. Guide checks and the font license comparison passed. Inspected Chromium at 320, 768 and 1280 px across light and dark appearances. A 320 px regression checks that field backgrounds change with text during theme switching. No screen reader speech or physical device testing was performed.

Follow the separate backend checkout instructions in 2C above. Run `./paired.sh start` there. Use the backend test checkout as DPM_PAIR from the frontend root.

```sh
export DPM_PAIR=/absolute/path/to/backend/test-checkout
"$DPM_PAIR/paired.sh" ready
CI=1 npm run e2e -- tests/e2e/dpm-creation.spec.ts tests/e2e/decision-recovery.spec.ts --workers=1
CI=1 npm run e2e -- --project=chromium --workers=1 --retries=0 --reporter=line
"$DPM_PAIR/paired.sh" stop
```

12 focused cases and 58 total passed. The full run had zero retries and zero skips. The disposable launcher was stopped after verification.

## Next dependency

Prepare [4A · Setup, reset and mail](2026-12-25-redesign-implementation.md#4--account-access-and-administration). Prove that requesting a reset leaves the current password usable and that only one save can consume a link. Continue with the roster and read-only history before adjustments, reversal and administrative jobs.

**Release boundary.** Coordinate the schema upgrade and frontend/backend cutover. Before release configure `APP_EMAIL_SUPPORT` with a staffed address for approvals without a usable manager contact. Without a contact the outbox holds delivery as unconfirmed. Reconcile uncertain deliveries before any resend. Only the local recording transport was used. No production migration, live provider delivery, preview, merge or deployment was performed.
