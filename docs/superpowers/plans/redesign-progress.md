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

## 4A · Setup, reset and account mail

The [account access plan](2026-12-25-05-account-access.md) starts at frontend `06ceaf0` and backend `58091fd`. Use Angular `4c3ba94` and Spring Boot `2a557e2` together. The paired launcher requires schema and fixture 3.

### Access behavior

- The login screen leads to a public request form. Unknown, disabled, ambiguous and throttled addresses receive the same response. Requests have a 75 ms minimum response time, with delivery handled separately. Public and admin resends each have a sliding allowance of three per normalized address and 100 total per hour. Each pool is independent to preserve admin capacity. Initial invitations are outside the resend limits. These values are implementation defaults. They should be reviewed against operational volume.
- Creating a user queues optional setup in the same transaction. Admins can resend the appropriate invitation or reset link. The obsolete reset GET and temporary-password templates are gone. The signed-in profile uses account ID for self checks. Profile edits submit only changed fields. An address edit must carry the original address revision. A stale or missing revision returns 409 and preserves the draft. This matters because a stale form previously restored the wrong recovery mailbox.
- The worker rechecks the current enabled account, purpose, address and credential revisions. A link expires seven days after setup dispatch or one hour after reset dispatch. A pending job already past its window cannot be revived. A visit consumes nothing. Multiple valid links can coexist within the limits. One successful save invalidates every alternative, including jobs in flight, and all prior sessions. Normalized legacy collisions are preserved for reconciliation and blocked for recovery. Exact sign-ins remain possible. A fallback sign-in requires a unique normalized match, including disabled rows in the count.
- The browser removes the link fragment before routing. The server stores a digest. Provider tracking is disabled on access mail. A send with uncertain acceptance stays unconfirmed and is never automatically retried. Expired link material is pruned by the worker. Opening the link while signed in requires an explicit choice with a warning about edits in other tabs.
- Only an allowlisted internal bookmark, expiry and optional owner ID survive a same-tab reload for up to 30 minutes. Private drafts remain in memory. In another tab the original destination stays with the original tab. Legacy users still on a temporary password must change it, then sign in again. Prior JWTs without the credential revision also require sign-in at cutover. New passwords must be nonblank, at least eight characters and fit the BCrypt 72-byte input limit.

### Dependency disposition

- The two [pgJDBC](https://github.com/advisories/GHSA-98qh-xjc8-98pq) [alerts](https://github.com/advisories/GHSA-j92g-9f8w-j867) are addressed by 42.7.15. [JJWT has no patched version listed](https://github.com/advisories/GHSA-j78m-9g88-c867). Nimbus JOSE+JWT 10.11.1 replaces it with signed-only verification. The dependency tree and final jar were checked. These checks cover the reported Maven coordinates. Other transitive dependencies have not undergone a full security audit.
- Thirteen more open GitHub alerts, including all seven flagged critical, refer to `golang.org/x/crypto` at `go.mod`. GitHub’s dependency graph SBOM lists Go packages. The GitHub main tree and both local branches have no Go source, module or checksum files. The main commits API returns no history for that path. There is no matching artifact to upgrade in this Maven project. The origin of the graph entries is unresolved. No alerts were dismissed. Branch changes do not update default-branch alerts.
- Frontend Dependabot is disabled. The npm audit went from 89 affected packages including seven critical to one development-only high package. The production audit reports zero. Angular stays on 21. The remaining `tar@7.5.24` is used by Angular CLI via pacote and node-gyp. A [patched major](https://github.com/advisories/GHSA-9239-v992-p74f) removes the extraction stream API used by pacote. Do not force it. Avoid untrusted archives and recheck when compatible CLI tooling is available. Revisit package overrides with the next toolchain update.

### Reproduction

Use Node 22.14.0, Java 21 and Docker as in 2C. Use a separate copy of the same backend files for the paired server because Maven clean removes its control socket.

```sh
# Backend
./mvnw test -Dtest=UserServiceTest,UserControllerTest,AuthServiceTest,AuthControllerTest,UserDpmServiceTest
./mvnw clean verify
./mvnw dependency:tree '-Dincludes=org.postgresql:postgresql,com.nimbusds:nimbus-jose-jwt,io.jsonwebtoken:*'
git diff --cached --check
git diff --check 58091fd..HEAD

# Frontend
npm ci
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
npm ls --all
npm audit --omit=dev
npm audit --json
git diff --cached --check
git diff --check 06ceaf0..HEAD

# After ./paired.sh start in the separate backend checkout
export DPM_PAIR=/absolute/path/to/backend/test-checkout
"$DPM_PAIR/paired.sh" ready
CI=1 npm run e2e -- tests/e2e/login.spec.ts tests/e2e/administration.spec.ts --workers=1
CI=1 npm run e2e -- --project=chromium --workers=1 --retries=0 --reporter=line
"$DPM_PAIR/paired.sh" stop
```

52 focused backend tests and 191 total passed with zero skips. JaCoCo passed. The final jar excludes paired code, retired access templates and JJWT. The Angular suite passed 790 tests with 78.23% line coverage. Type checks, lint, formatting, package tree, guide, license comparison, production build and gallery exclusion passed. The existing 7.19 kB editor stylesheet exceeds the 4 kB warning level. No budgets changed. The full npm audit exits 1 for the development dependency above. The paired tests passed all 11 focused scenarios and all 63 Chromium cases, with retries disabled on the full run. The launcher was stopped.

The paired tests use PostgreSQL, real sign-in and a recording transport. They cover optional setup, mailbox scanner visits, two valid alternatives, pre-save sign-in, expiry at the exact hour, service restart, reauthentication, address conflicts in two tabs, old mailbox links and revocation of existing bearers. Backend tests also cover the seven-day boundary, simultaneous saves, quota isolation, stale dispatch, disabled accounts and ambiguous delivery. Reviewed rendered forms in Chromium at 320, 768 and 1280 px across both appearances and rendered both emails at 320 and 768 px. Email content uses explicit light surfaces. Physical devices, screen reader speech and live inbox clients remain release checks.

## 4B · Roster and staff history

The [roster plan](2026-12-25-06-roster.md) starts at Angular `3af5df3` and Spring Boot `2a557e2`. Pair Angular `9a501f2` with Spring Boot `0de609a`. The paired launcher requires schema 4 and fixture 4.

### What changed

- Managers use My Drivers at `/drivers`. Search and open only current assignments, including staff, and read all historical DPMs and statuses. Driver-facing history retains the personal visibility and six-month rules. Admins have Users, Assigned to me, account management and the same individual ledger with pending links to Approvals. Profile editing, transfer and account actions stay admin-only.
- People with matching names carry account numbers. New profiles require an explicit eligible manager ID. Server reads check current membership and role in one snapshot. Search, restored views, history paging and deep links recheck access. When a demoted admin retains an assignment, even a successful manager history response must remove the private editor.
- From an individual profile choose Change manager. From a reviewer choose Reassign drivers to move a subset or all remaining assignments. Ending review rights moves all reports, including self-assignment, in the same transaction. A reviewer staying in role may manage themselves. A departing reviewer cannot receive the transfer. An ordinary edit cannot bypass this flow. Deletion is blocked with remaining reports until 4D.
- Schema 4 advances account revisions on role changes and stores a private transfer receipt with the reviewed assignment IDs, revisions, pending counts and frozen names. Registration has no assignment effect. Confirm executes the saved request once. Recover it by reopening the source transfer page. A restored registration needs explicit review. Acknowledgement removes a result from the outstanding list and retains replay evidence. The affected people keep their balances and history. Obsolete reviews reject atomically. AutoGen waits for roster writes after retrieving shifts.
- Independent plan review led to durable registration and role revision checks. Implementation review added tests for stale profile access, paging after reassignment, wrong-recipient draft restoration, blank legacy names and pending work arriving while a writer waits. A test with a real mock shift provider and a concurrent role change confirmed the existing account check rejects a stale AutoGen submitter.

### Verification

Use Java 21, Docker and Node 22.14.0. Run the launcher in a separate clean copy of the backend at the same revision. The browser runs use Chromium, a disposable PostgreSQL database and the recording mail transport.

```sh
# Spring Boot
./mvnw test -Dtest=UserServiceTest,UserControllerTest,AuthServiceTest,AuthControllerTest,UserDpmServiceTest
./mvnw clean verify
jar tf target/uts-dpm-1.3.0.jar
git diff --cached --check
git diff --check 2a557e2..HEAD

# Angular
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
npm ls --all
npm audit --omit=dev
git diff --cached --check
git diff --check 3af5df3..HEAD

# After ./paired.sh start in the separate backend copy
export DPM_PAIR=/absolute/path/to/backend/test-checkout
"$DPM_PAIR/paired.sh" ready
CI=1 npm run e2e -- --project=chromium --workers=1 --retries=0 --reporter=line tests/e2e/roster.spec.ts tests/e2e/administration.spec.ts tests/e2e/login.spec.ts
CI=1 npm run e2e -- --project=chromium --workers=1 --retries=0 --reporter=line
"$DPM_PAIR/paired.sh" stop
```

52 focused and 210 total backend tests passed with zero skips. JaCoCo passed. The suite covers upgrades from populated earlier versions, rehearsal rollback, repeat installation, two reviewers, concurrent writes, changed membership, role round trips, lost replies, restarts and both newly generated workbooks before and after a transfer. Angular passed 870 tests with 85.35% line coverage. Type checks, formatting, lint, gallery exclusion, guide, license, dependency tree and production build passed. Production npm audit reported zero vulnerabilities. The existing 7.19 kB DPM type editor stylesheet warning remains. No package changes were made in 4B. See 4A for the development dependency and unresolved dependency graph findings.

The paired tests passed 19 focused cases and all 71 Chromium cases with retries disabled. The paired launcher was stopped. Scenarios include restoring keyboard focus and search on Back, finding a hidden record after reflow, losing access between pages, retaining a manager assignment after losing admin access, ID-based profile creation, losing both transfer responses, a service restart and a competing reassignment. Inspected local Chromium screenshots of the directory, staff history, profiles, transfer and confirmation at 320 px and larger widths up to 1200 px, including dark history. No physical device or screen reader speech test was run.

## 4C · Balance changes and approval reversals

The [balance plan](2026-12-25-07-balances.md) starts at Angular `8891461` and Spring Boot `0de609a`. Pair Angular `1ee05f7` with Spring Boot `009e25e`. Use schema 5 and fixture 5 together.

### What changed

- Admins use **Users → Info** to adjust the stored balance with a reason or to change employment. Each action shows the person, before, signed change and result before confirmation. Balance history records the actor, time and effect. A profile PATCH cannot change points or employment, even alongside valid edits. Account creation still accepts employment. Draft profile edits survive a balance refresh. Conflicting role or address edits require review.
- Part-time to full-time resets points to zero, closes pending DPMs across all dates with the actor and time, keeps approvals visible and allows new points to accrue. Returning to part-time preserves the current balance and DPMs. Neither direction nor an ordinary adjustment sends mail.
- Admins use **Users → DPMs → Reverse approval** for an eligible approved record, including an older or zero-point record. A reversal subtracts the recorded amount from today's balance exactly once. It hides the record from the driver, leaves it in staff history and never returns it to Approvals. The transaction queues a correction with the actual signed adjustment and a link to My DPMs. The mail worker checks the destination again. Managers retain read-only history. Staff history, the legacy list and the existing Excel export now distinguish Closed, Reversed and Denied. Ambiguous historical flags remain neutral.
- Registration reserves one outstanding review per admin and recipient. The server rechecks current permissions, revisions, amounts and the exact pending set under lock. On a lost response reopen the same profile and check the original request. Registered work needs explicit review again. Done acknowledges a terminal result. On a failed refresh, retry the profile before making another change. A missing request alone cannot establish failure.
- Independent reviews led to consistent lock ordering across transfers and resets, explicit recovery of another tab's receipt, protection against stale profile fields, and matching export labels. A responsive regression test verifies that the review retains focus through reflow. Existing reset operations take the shared lock to avoid splitting the balance and visibility updates across an employment change.

### Verification

Run with Java 21, Docker and Node 22.14.0. The launcher uses a separate copy of the same backend sources, disposable PostgreSQL and a recording mailbox.

```sh
# Spring Boot
./mvnw clean verify
./mvnw test -Dtest=UserServiceTest,UserControllerTest,AuthServiceTest,AuthControllerTest,UserDpmServiceTest
jar tf target/uts-dpm-1.3.0.jar
git diff --cached --check
git diff --check 0de609a..HEAD

# Angular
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
npm ls --all
npm audit --omit=dev
git diff --cached --check
git diff --check 8891461..HEAD

# Run ./paired.sh start in the separate backend checkout first
export DPM_PAIR=/absolute/path/to/backend/test-checkout
"$DPM_PAIR/paired.sh" ready
CI=1 npm run e2e -- --project=chromium --workers=1 --retries=0 --reporter=line tests/e2e/administration.spec.ts tests/e2e/login.spec.ts tests/e2e/balances.spec.ts
CI=1 npm run e2e -- --project=chromium --workers=1 --retries=0 --reporter=line
"$DPM_PAIR/paired.sh" stop
```

Spring Boot passed 229 tests with no skips, including the 52 repeated in the focused run. JaCoCo passed. The packaged JAR contains the balance controller and correction template and excludes the paired harness. Checks covered populated upgrades, rollback, repeat installation, changed pending sets with unchanged counts, simultaneous admins, replay, cancellation, zero and extreme values, access changes and atomic rollback of a reversal and notification.

Angular passed 899 tests with 86.37% line coverage. Both type checks, lint, formatting, production build, gallery exclusion, design guide, font license, dependency tree and production audit passed. The production audit found zero vulnerabilities. No dependency changes in 4C. The previous 7.19 kB DPM type editor CSS warning and the 4A development dependency follow-up remain.

The 16 focused browser tests passed with retries disabled. All 76 Chromium tests passed in the full run, also with retries disabled. The paired launcher was stopped. The +4 fixture reached zero with one administrative closure, then −2 after reversing the earlier +2. The recording mailbox received one correction. A name edit after a concurrent +2 approval preserved +6 and the stale adjustment did not apply. The suite also covered lost replies at both write boundaries, restart, another tab recovering a conversion during a profile outage and returning to part-time with +67. Inspected local Chromium renders at 320, 768 and 1280 px, including dark mode and correction email previews. No physical device, screen reader speech or live inbox testing.

## 4D · Account removal and point balance jobs

The [admin jobs plan](2026-12-25-08-admin-jobs.md) starts at Angular `939a99d` and Spring Boot `009e25e`. Pair Angular `c7a5c57` with Spring Boot `c682b57`. Use schema 6 and fixture 6 together.

### What changed

- **Administration → Point balances** opens `/users/point-balances`. Users directory filters cannot narrow the audience. Select All users (default), Part-time users or Full-time users. Use **Actions → Email balance** on a profile for an individual. Mail includes enabled accounts with zero points. Amount and Eastern snapshot time come from the same transaction.
- **Review reset** shows part-time accounts including those already at zero, changed balances, newly hidden approvals across all dates, the recent subset and surviving pending work. Search filters only the read-only impact list. Type `RESET` to apply. The result records the admin and time against the account and each hidden record. No email. Earlier records with unknown reasons remain unlabeled beyond their status.
- **Actions → Delete account** requires the displayed email and a replacement reviewer when reports will survive. The departing account cannot be the replacement. Self-deletion is blocked. A blank legacy address must be repaired before deletion. Recheck the exact scope, transfer reports, remove recipient history and private data, and detach live creator links in one transaction. The immutable name and ID remain on other people's records. No recovery or rewrite to the acting admin. Legacy direct deletion, reset and email routes were removed.
- Recover work through **Recent jobs**. A review cannot apply after its membership or revisions change. Registration reserves a scope per admin. Revalidation resolves stale work durably. Done acknowledges the result. The newest 25, unacknowledged jobs and mail jobs with unresolved recipients remain discoverable. Acknowledgment cannot reopen an applied operation. Destructive confirmations do not survive navigation.
- Each mail recipient has a stable reference. Unattempted work resumes after interruption. The worker commits a claim before contacting the provider, then rechecks account, address and contact. Acceptance does not prove delivery. A lost reply stays unconfirmed. Only an explicit rejection enables a retry of that specific attempt. Held recipients need investigation. A scheduled pass takes one recipient so access and approval notices can run between sends. The paired harness can drain the queue immediately. One slow provider request can still delay the next scheduled task.
- Independent review changed the lock order for deletions, manual entry and access requests, isolated outstanding work by scope and added tests for restored manager selection, late mail results and blank addresses. There is no external reconciliation service. Check unconfirmed references before initiating another send.

### Verification

Use Java 21, Docker, Node 22.14.0 and the installed Chromium. The paired launcher and focused Maven run used separate disposable copies of the backend. The Kotlin compiler daemon intermittently exited during parallel builds, so verification used in-process compilation.

```sh
# Spring Boot
./mvnw -Dkotlin.compiler.daemon=false clean verify
./mvnw test -Dtest=UserServiceTest,UserControllerTest,AuthServiceTest,AuthControllerTest,UserDpmServiceTest,AccessTest -Dkotlin.compiler.daemon=false
jar tf target/uts-dpm-1.3.0.jar
git diff --cached --check
git diff --check 009e25e..HEAD

# Angular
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
npm ls --all
npm audit --omit=dev
git diff --cached --check
git diff --check 939a99d..HEAD

# In a separate backend checkout
MAVEN_ARGS='-Dkotlin.compiler.daemon=false' ./paired.sh start

# From Angular
export DPM_PAIR=/absolute/path/to/backend/test-checkout
"$DPM_PAIR/paired.sh" ready
CI=1 npm run e2e -- --project=chromium --workers=1 --retries=0 --reporter=line tests/e2e/login.spec.ts tests/e2e/administration.spec.ts tests/e2e/admin-jobs.spec.ts tests/e2e/navigation.spec.ts
CI=1 npm run e2e -- --project=chromium --workers=1 --retries=0 --reporter=line
"$DPM_PAIR/paired.sh" stop
```

Spring Boot passed 258 tests with zero skips and JaCoCo passed. The focused run passed 54 tests, including the final synchronization adjustment to the access race fixture. Migration checks included a populated version 5 upgrade, rollback and repeat installation. The application JAR contains the controller and mail template and excludes the paired harness.

Angular passed 918 tests with 87.1% line coverage. Type checks, lint, formatting, production build, gallery exclusion, guide, license, dependency tree and production npm audit passed. No dependencies changed. The previous 7.19 kB DPM type editor stylesheet warning and 4A development dependency follow-up remain.

All 28 focused and 80 full Chromium scenarios passed without retries. Local PostgreSQL and the recording mailbox verified these cases.

- Searching for Ray still reset all ten part-time accounts, with two changed balances, eight already at zero and 13 newly hidden approvals. One pending DPM survived. Its −1 approval then changed Ray's balance from zero to −1.
- Removing a reviewer transferred two accounts, preserved the pending record and kept both submitted DPMs attributed to their original author. HTTP checks also verified recipient data cleanup and XLSX attribution.
- A lost individual email response followed by a restart yielded one message. For all 11 recipients the sink rejected one before acceptance and lost another reply after acceptance. Only the failed recipient could be retried. After retry, the sink had 11 distinct recipients and 11 messages. The uncertain result remained unconfirmed.
- Inspected light and dark screens at 320, 768 and 1280 px. Rendered all five email types from the sink at 320 and 1280 px with no horizontal overflow. The messages retain a light surface in Chromium with a dark preference. Physical devices, screen reader speech, real provider behavior and inbox rendering remain release checks.

## 5 · Catalog and AutoGen

[Execution plan](2026-12-25-09-catalog-autogen.md) · Angular `e206c86` · Spring Boot `fb92e8f` · schema and paired fixture 7.

### What changed

- Admins can stage, move, reorder and undo group and type changes on phones and desktops. The review calls out sign changes, retirements and lost mappings, including the last mapping. A server-verified original travels with each registration. Concurrent changes require comparison and a fresh review. Reapplying preserves unrelated work and the latest children of a conflicting group. Only changed type and group facts advance their individual revisions. History retains its recorded suggestion and labels.
- AutoGen reviews a single Eastern day. Published block assignments use active color mappings. Unmapped colors count as exclusions. Broken or conflicting configured targets, malformed notes, duplicate shift IDs and invalid dates require correction. Exact names only suggest matches. A confirmed employee ID can follow a name change. Only an admin can replace a saved link. New and changed links take effect with the batch. A source reassignment requires review, including when the new recipient already has a link.
- Registration and execution re-fetch the feed outside the database transaction. A remote change after that response is possible. The service then checks current authority, roster, mappings, reviewed data and service day inside the write boundary. One transaction saves links, pending DPMs, company-scoped shift claims, the day, the shared snapshot and the private receipt. Later edits cannot regenerate a submitted batch. A date change cannot resubmit a known shift. A pre-upgrade marker has no invented shift IDs or snapshot.
- A lost response can be reconciled by the original request ID. A retry of a completed submission checks the receipt before the day or feed. Another account can see the committed batch without the owner's private request. Recipient deletion removes dependent copies, including the shared snapshot, and preserves the day and shift claims. Deleting just the submitter preserves other people's batch history. Failed registration creates no executable request. A failure during execution leaves the registered review available for recovery.
- Independent reviews prompted baseline retention, stable comparisons despite JSON property ordering, restoration of unrelated tab edits, rechecking stale employee choices, source-ID reservations across dates and exclusion of suggestions from committed results. Regression tests include an insert silently skipping a row, a midnight change during execution and a timestamp just below PostgreSQL's rounding boundary.

### Verification

Java 21, PostgreSQL 16 containers, Node 22.14.0 and Chromium. Separate disposable backend copies were used for the focused suite, final full suite and paired launcher. Compared the tested source and migration directories with the worktree. All shift data and inboxes were synthetic.

```sh
# Spring Boot
./mvnw -Dkotlin.compiler.daemon=false clean verify
./mvnw test -Dtest=DpmServiceTest,AutogenDpmTest,AutogenServiceTest,AutogenControllerTest,MockShiftProviderTest -Dkotlin.compiler.daemon=false
jar tf target/uts-dpm-1.3.0.jar
git diff --cached --check
git diff --check c682b57..HEAD

# Angular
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
npm ls --all
npm audit --omit=dev
git diff --cached --check
git diff --check 0030e86..HEAD

# In a separate backend checkout
MAVEN_ARGS='-Dkotlin.compiler.daemon=false' ./paired.sh start

# From Angular
export DPM_PAIR=/absolute/path/to/backend/test-checkout
"$DPM_PAIR/paired.sh" ready
CI=1 npm run e2e -- --project=chromium --workers=1 --retries=0 --reporter=line tests/e2e/catalog-autogen.spec.ts tests/e2e/continuity.spec.ts tests/e2e/navigation.spec.ts tests/e2e/dpm-creation.spec.ts
CI=1 npm run e2e -- --project=chromium --workers=1 --retries=0 --reporter=line
"$DPM_PAIR/paired.sh" stop
```

35 focused and 276 full backend tests passed without skips. JaCoCo passed. The packaged JAR contains the production services and excludes the paired harness. Verified migration rehearsal rollback from schema 6, repeat upgrade, unchanged records and the older populated fixtures. The PostgreSQL race tests verified a single winner, no partial writes after a failed or skipped row, no duplicate effect after a lost reply and no second claim for a shift moved to another day.

954 Angular tests passed with 91.75% line coverage. Type checks, lint, formatting, production build, gallery exclusion, component guide, license, dependency tree and production audit passed. The editor stylesheet budget warning is gone. No dependency changes. The 4A development dependency follow-up remains.

All 32 focused and 89 full Chromium scenarios passed without retries. The connected checks cover deliberate sign confirmation, a new group and type after a lost reply, competing edits, removing the last mapping during a review, stale source time and recipient changes, and a feed outage during execution. The 120-row case includes overnight work, a zero proposal, negative points, three distinct exclusions and an explicit choice between two accounts named Alex Kim. It reloads the committed result after restarting the server with the feed unavailable.

The first full run exposed rapid native field changes arriving before Angular re-rendered. Staging now reads the latest editor, and a synchronous test exercises the original failure. A second regression test keeps a newer in-tab match when an earlier cancellation was never acknowledged. Updated the old Back-navigation test to use the new inline discard confirmation and follow both drafts through Back and Forward.

Inspected local Chromium captures at 320, 768 and 1280 px in light and dark modes. The editor and daily review fit the phone width, the tablet and desktop have a scrollable batch, and the confirmation repeats the day and counts. Also checked that the account picker states when one match affects multiple shifts. Native devices, screen reader speech and live provider behavior remain release checks.

### Release considerations

- Use a coordinated cutover. Retire old writers, including `PUT /api/dpms/list` and `POST /api/autogen/submit`. Rehearse the populated upgrade, legacy-day review and rollback. Keep `app.w2w-company` stable for the same WhenToWork company. It defaults to `uts`. Confirm actual provider date, time and ID formatting before release. No live feed, hosted preview, production data change, mail delivery, merge or deployment in milestone 5.
- An isolated PostgreSQL sample measured the applied command plus shared snapshot at 3,885 bytes for 20 synthetic rows and 11,051 bytes for 120. The DPM rows added 3,724 and 22,425 bytes respectively. These are compressed row samples with repetitive values. They exclude shift claims, links, other attempts, indexes, table and TOAST overhead, and bloat. Measure physical growth across all tables against the 1 GB limit before release. Do not use these samples as a capacity guarantee.

## 6 · Authorized Excel reports

[Execution plan](2026-12-25-10-exports.md) · Angular `dddac99` · Spring Boot `297cb86` · schema and paired fixture 8.

### What changed

- Exports keeps the `/datagen` bookmark. Admin and Analyst see all users. Manager sees their roster at review and release. Other roles cannot use the endpoints. Old GETs cannot produce a file. A typed date, calendar choice or preset changes the preview. Dates use Eastern calendar days including both endpoints. Created is the default. A late entry can fall into a different service period.
- The preview shows the interpreted range, snapshot time, scope, count, first five rows, file name, exact column order and status wording. Same-name detection includes rows beyond the sample. Switching to balances hides date inputs. Expiry, navigation and sign-in preserve settings for the same authorized account within the tab. A stale preview requires a new review and deliberate download.
- The server captures the complete ordered result in one repeatable-read transaction. It caches immutable values in process memory for up to five minutes. The database transaction closes before review. No preview rows are stored on disk. A point edit or new DPM leaves that snapshot intact. Schema 8 increments a report revision on changes to assignment, credentials, role, access or erasure, even if changes are later reversed.
- Downloads require the original account, credentials, snapshot ID and filters. Authorization runs before generation and again after it. The final transaction takes the roster advisory lock and a users table SHARE lock before checking current membership, session validity and expiration. It holds those locks through servlet flush. A transfer committed first yields no file. A transfer ordered after release must wait. No transaction spans POI generation.
- POI streams one filtered table per workbook. The first row and DPM names stay frozen. Account IDs and four-digit times are text. Points are numbers, missing values are blank and user-entered notes are literal. Pending is “Not looked at” in the workbook. The DPM report includes all dispositions, so summing those rows does not give a current balance. The browser uses native downloads. Removed `file-saver`, its types and the CommonJS exception.

### Verification

Java 21, PostgreSQL 16 containers, Node 22.14.0 and Chromium. All identities, records and inboxes were synthetic. Ran the full backend suite in the worktree and the focused suite and launcher in separate disposable copies with matching source and migration directories. The frontend commit hook reformatted one local Markdown guide. Executable files matched the tested tree.

```sh
# Spring Boot
./mvnw -Dkotlin.compiler.daemon=false clean verify
./mvnw test -Dtest=DataGenControllerTest,DataGenWorkbookTest -Dkotlin.compiler.daemon=false
jar tf target/uts-dpm-1.3.0.jar
git diff --cached --check
git diff --check fb92e8f..HEAD

# Angular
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
npm ls --all
npm audit --omit=dev
git diff --cached --check
git diff --check 106e064..HEAD

# In the separate backend checkout
MAVEN_ARGS='-Dkotlin.compiler.daemon=false' ./paired.sh start

# From Angular
export DPM_PAIR=/absolute/path/to/backend/test-checkout
"$DPM_PAIR/paired.sh" ready
CI=1 npm run e2e -- --project=chromium --workers=1 --retries=0 --reporter=line tests/e2e/exports.spec.ts tests/e2e/navigation.spec.ts
CI=1 npm run e2e -- --project=chromium --workers=1 --retries=0 --reporter=line
"$DPM_PAIR/paired.sh" stop
```

22 focused and 308 full backend tests passed without skips. JaCoCo passed. The JAR includes ReportWorkbook and excludes the paired harness. Verified clean install, populated schema 7 rollback rehearsal, repeat upgrade to 8, unchanged legacy facts, and revision tracking across transfers, role changes and erasure. Also exercised DST transitions, midnight boundaries, status history, missing authors, same names, literal strings, workbook limits and temporary file cleanup.

A review found that an extra row lock after the SHARE table lock could deadlock an approval or password update. A regression returned 503 before the fix. It now returns 200 while the writer holds only its row lock. A genuine writer timeout returns 503 and the same preview can be retried. Tests pause after rendering and during servlet flush, including a role change, a new member, a dropped client, expiry and a transfer.

969 Angular tests passed with 94.27% line coverage. Both TypeScript checks, lint, formatting, production build, gallery exclusion, design guide, license, dependency tree and production audit passed. The production initial bundle was 943.86 kB. The production dependency audit found zero vulnerabilities. The separate development dependency follow-up from 4A remains.

19 focused and 95 full Chromium scenarios passed without retries. Covered both downloaded files, the partial-year regression on a phone, single bounds, inverted and empty ranges, a delayed response, a real manager transfer between preview and download, an expired snapshot and same-account return. Angular regressions cover changes without input events during preview and download. Preview age uses server lifetime and elapsed browser time so a device clock set ahead cannot immediately expire a fresh result.

Inspected the rendered reports and custom date controls at 320, 768 and 1280 px in light and dark themes. The narrow table groups type, status and points under the driver and keeps both date columns visible. The wider table separates those details. The final browser files were compared with the reader inputs by ZIP member, including worksheet XML, tables and styles. Only docProps/core.xml differed in each pair.

### Workbook compatibility and release checks

- From the isolated API, opened the all-dates DPM and current balance workbooks with LibreOffice Calc 26.8.3.1 in a disposable container using `libreoffice --headless --convert-to csv UTS6-DPMS.xlsx UTS6-USERS.xlsx`. Both imported. The extracts retained the expected headers, 15 and 11 data rows, the leading zero in 0015, negative and zero amounts and the last historical row. Also rendered both with `qlmanage -p -o "$OUT" UTS6-DPMS.xlsx UTS6-USERS.xlsx`. Quick Look showed all 15 and five columns and the expected ID and status values. It displayed numeric zero as +0. CSV conversion dropped the positive plus sign. POI read-back checked the actual cell types, formats, filters, panes and literal text.
- Microsoft Excel automation and the desktop session timed out. Confirm appearance and no repair prompt in the target Excel version at rehearsal. Existing 13-column and four-column imports need to tolerate appended IDs. Check any downstream parsing that assumes points are strings. No real analyst workbook or downstream importer was available here.
- The preview cache is per process. Keep requests on the same process or expect a refresh after a miss. It allows 128 entries with estimated limits of 32 MiB per report and 64 MiB combined. Two captures and one download may run concurrently per instance. The workbook limit is 16 MiB. These limits do not predict peak heap use. Measure peak memory, temporary storage and user-write latency at target scale. The final lock timeout is five seconds per statement. There is a ten-second check between writes and a server-wide ten-second Tomcat connection timeout. Test slow networks and other endpoints during rehearsal.
- No production data, live provider, hosted preview, live mail, merge or deployment was involved.

## 7 · Paired rehearsal complete locally, release on hold

See the [plan and review amendments](2026-12-25-11-rehearsal.md) and [release manifest, exact commands, evidence and recovery rules](../../release/milestone-7.md). The tested candidates are frontend `0f1b26da696f1eae6fdd6c90fa790a315595d5b7` and backend `0536e742dcc01937546e68c5cf64f1e7942f6b73`. The subsequent frontend documentation commit records those identities. Both branches remain separate from main.

- Retired two incompatible GETs with refresh guidance and moved the new reads to /api/users/{id}/profile and /api/autogen/preview. The paired app still uses the existing page URLs. Fixed missing production icons and differing CSS between clean and working builds.
- Angular passed 969 tests with 94.27% line coverage. Development passed 95 Chromium checks before the final backend retired-route adjustment. The optimized pair passed 88 checks without retries, plus output validation for 20 email captures and five downloads. Production npm audit was clean. The development-only tar advisory remains open.
- Spring Boot passed 310 tests with JaCoCo. PostgreSQL 16 and 17 completed the isolated populated migration, rollback and two restores. The prior release bootstrap failed on both. Inspect the actual schema separately. A smaller PG17 test demonstrated closed admission, drain, restart and preservation of one balance effect and one uncertain mail attempt. Its controls are test-only.
- No production data access, live mail, hosted preview, merge, migration of an existing database or deployment. The local launcher was stopped.

## Release preparation · HOLD

Read the [release preparation record](../../release/preparation.md) and [plan](2026-12-25-12-release-preparation.md). Frontend 59d5004 removes both publisher workflows from the proposed source and retains the production checks in CI. Backend 3664bc6 was initially held locally, then published for draft review. It starts production closed by default. Opening starts scheduled jobs even if upstream traffic is blocked. The earlier hosted read-smoke sequence is superseded.

Read-only checks completed. Keep the operator evidence private. Rehearsed the additional historical archive, renamed sequence and missing event type key in a disposable cluster. Verified rollback, restoration, rejection of orphans, validated correction in isolation and closed startup of the packaged JAR. All 311 backend tests, 88 optimized browser checks, download validation and synthetic export measurement passed. Both M7 synthetic analyst files opened in Excel for Mac without repair prompts. No deployment, hosted preview, merge, live delivery, backup operation or production change occurred.

## Hosting and recovery · drafts open, release on hold

[Frontend #35](https://github.com/airfork/uts-dpm-frontend/pull/35) and [backend #17](https://github.com/airfork/uts-dpm/pull/17) target main. The owner authorized draft review and an isolated restore of an existing backup. The signed-in hosting dashboards confirmed main-only Heroku deployment and identified the current Firebase release and previous release controls. The production baseline was unchanged. See the [updated handoff](../../release/preparation.md#hosting-and-recovery-verification--draft-review). Two clean restores agreed. The older backup cannot cover all later work. Cleanup was verified. No deployment or change to hosted settings was made.

## Next dependency

Keep both PRs in draft. The existing CodeQL workflow was re-enabled after inactivity. Confirm CI and CodeQL on the latest PR head. Preserve the main rules and consult the [release handoff](../../release/preparation.md) for the separate Code Quality prerequisite. Require a coordinated freeze, tested drain, fresh verified recovery point, staffed support path, agreed window and remaining client and load evidence before any release decision. Production changes require separate authorization.

## December 26 · hands-on review

Use [the updated candidate pins, local walkthrough and remaining release gates](../../release/preparation.md). Frontend 5ba712e and backend 4ac7c81 use schema and paired fixture 9. The automated suite requires the small seed. Use a second disposable backend checkout with the optional `docs/paired-preview.sql` for exploring all roles. The app remains on release hold. Do not merge or deploy.
