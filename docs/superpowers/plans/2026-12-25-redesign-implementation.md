# UTS DPM redesign implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the existing UTS DPM experience in place while preserving account access, balances, history, assignments and daily submission integrity.

**Architecture:** Keep both repositories. Prove the Angular components and PostgreSQL upgrade path separately, then deliver connected workflows across the UI, service, persistence and mail boundaries. Integrate privately and release a compatible application pair.

**Tech Stack:** Angular 21, CDK, Reactive Forms, TypeScript, Tailwind 4, Jasmine/Karma, Playwright, Kotlin, Spring Boot, Java 21, Maven, PostgreSQL, Testcontainers, FreeMarker, Mailgun, Apache POI, Firebase Hosting and Heroku.

---

**Milestones 0 through 6 verified. Milestone 7 rehearsed locally. Release on hold.** See the [implementation progress](redesign-progress.md) for paired commits, checks and remaining work. This is the cross-repository sequence and acceptance plan. The completed milestones have detailed execution plans. Later milestones specify dependencies, code ownership, fixtures and exit tests. Expand each into its own test-first execution plan against the resulting code before starting that milestone. Do not treat this document as a deployment instruction.

[Authoritative behavior](../../WORKFLOWS.md) · [Visual system](../../DESIGN.md) · [Acceptance scenarios](../../HANDOFF.md#acceptance-scenarios) · [Evidence](../../reviews/2026-12-25-uts-dpm/README.md)

## Sequence at a glance

| Milestone | Prerequisites | Demonstrable result |
| --- | --- | --- |
| 0 · Baseline | Current design handoff and both main refs | Local baseline results, documented legacy behavior and reviewed contracts |
| 1F · [Angular foundations](2026-12-25-01-angular-foundations.md) | 0 | Isolated working example of the real theme and signed amounts, no production gallery |
| 1B · [Database baseline](2026-12-25-02-database-baseline.md) | 0, parallel with 1F | Real SQL starts cleanly and a repeatable populated legacy fixture captures expected behavior |
| 2 · Shared foundations | 1F for controls, 1B for persistence, both for integration | Role-aware shell, stable identities, recoverable requests and versioned balances |
| 3 · First connected workflow | 2 | Submit a DPM, approve it once, open the notification and see the exact event and balance |
| 4 · Account and administrative operations | 3 | Recover an account, manage assignments, reverse, reset and email safely |
| 5 · Catalog and AutoGen | 3, plus assignment contracts from 4 | One verified daily submission based on reviewed shifts and mappings |
| 6 · Reports | 3, plus final identity and status rules from 4 | Preview and download the same authorized records in both workbooks |
| 7 · Release rehearsal | 4, 5 and 6 | Rehearsed migration, tested artifacts, measured storage and rollback decision |
| Optional · Owner visibility | Reliable recorded outcomes, capacity and private configuration | Aggregate information without operational dependence on telemetry |

**First demonstration to prioritize:** a supervisor on a phone chooses the second of two people with the same name, submits an overnight event and loses the response. A manager approves it once. The right driver opens the exact record from a message in the test mailbox. The demonstration must work after a page reload and a service restart. It exercises the highest-risk dependencies before bulk work multiplies them.

## 0 · Establish the starting point

Use separate implementation worktrees from the verified main refs. Keep the current design workspace intact. The design docs and guide may be untracked in this workspace. Include their reviewed versions in the implementation workspace before using relative paths. Do not infer that switching branches or cloning main will bring them along.

| Alias | Root at planning time | Baseline |
| --- | --- | --- |
| F | Frontend repository, currently the stingray design workspace | `18f1389f0b478a65f358eea94c1ba77c1cbe5b00` |
| B | `/Users/tunji/code/uts-dpm/uts-dpm` | Local main `35e94444415c8fb1f2fe78fc121c2680171ed229` includes the bootstrap fix beyond `origin/main` at `cd40d56` |

For paths below, **A** means F’s `src/app/`, **K** means B’s `src/main/kotlin/com/tunjicus/utsdpm/` and **T** means B’s `src/test/kotlin/com/tunjicus/utsdpm/`. New file names are proposals. Run shell commands in the specified repository root. Never use the currently checked-out email experiment or older feature branches as the backend baseline.

- [x] In each repo run `git status --short --branch`, `git rev-parse main origin/main` and `git log -1 --oneline main`. In B, run `git diff --stat origin/main..main` and `git diff --exit-code origin/main..main -- src`. Expect no backend source difference at the recorded refs. Reconcile changed bases before coding. Ensure the bootstrap fix is carried into the integration history.
- [x] Record baseline SHAs and results in F’s new `docs/superpowers/plans/redesign-progress.md`. Track milestone, paired SHAs, schema version, tests, deviations and next dependency. Record no credentials, staff data or live results. Start a separate commit for each verified work package and keep the two SHAs together in the record.
- [x] Run the local baseline commands below. Separate existing failures from new regressions. Resolve a setup problem rather than lowering a coverage threshold. Require an actual executed test count.
- [x] Confirm the baseline tests have isolated dependencies before running them. Keep live mail, WhenToWork and production data disconnected. Never seed a production copy or use the owner's saved connection. Plan the connected environment here and build it in 2C. Neither starting package needs a running service pair.
- [x] Walk through [all five handoff scenarios](../../HANDOFF.md#acceptance-scenarios) on paper with the fixture set below. Record the expected request states, permission checks and balance transitions prior to freezing contracts.

### Commands for the implementation worktrees

F uses Node 22 in `.github/workflows/ci.yml`. Use the lockfile and the same installation mode. Chrome and Playwright Chromium are separate prerequisites.

```sh
npm ci --legacy-peer-deps
npm run typecheck
npm run lint
npm run format:check
npm run test:coverage
npm run build:prod
node docs/design-system/check.cjs
```

B uses Java 21, the Maven wrapper and a running Docker engine. The test profile uses Hibernate create-drop. Passing those tests cannot prove that production SQL can upgrade.

```sh
java -version
docker info --format '{{.ServerVersion}}'
./mvnw -version
./mvnw verify
```

Expect a production Angular build within existing budgets, passing checks and a Maven build with the existing 80% bundle line threshold. Record the formatting baseline separately because frontend CI currently tolerates that command failing. Defer the full `npm run e2e -- --project=chromium --workers=1` suite until the paired environment in 2C. F’s `playwright.config.ts` starts Angular on port 4200, and `src/environments/environment.ts` points to port 8080 under `/api`. It does not start the backend. Do not reuse a server of unknown provenance. A hosted Firebase PR preview currently builds the production configuration. Never use it for mutation tests.

### Shared fixture vocabulary

| Fixture | Exercise | Expected facts |
| --- | --- | --- |
| Alex A and Alex B, different account IDs and authorized labels | Manual entry, import, assignment and export | The second selection remains B at commit even after a rename. An edit to the text alone clears identity. |
| One part-time driver at +4, including one approved +2 and one pending −1 | Independent copies for conversion, reset, reversal and profile edit | Convert then reverse yields −2. Reset then approve yields −1. A concurrent +2 approval and a name correction yield +6. |
| Two reviewers, two submissions for one driver, one stale session | Concurrent decisions and same-account recovery | One terminal decision per event, no stale balance overwrite, no duplicate notice |
| Supervisor, Analyst, Admin, two Managers with disjoint rosters, Driver | Direct requests, bookmarks, deep links, transfers | The [access matrix](../../WORKFLOWS.md#access) holds before and after reassignment. Admin scope can narrow without changing role. |
| Controlled Eastern clock, 20 shifts and a synthetic 120 | Overnight, midnight, late approval, cutoff and DST | Service date, entry time and eligibility remain independent. A committed prior-day receipt is recoverable. |

Use synthetic references throughout. Keep fixtures consistent between suites through a small versioned set of examples in F’s proposed `docs/contracts/redesign/`. Pin the matching version in B’s `src/test/resources/contracts/`. Verify identical example content on each paired change. These files contain contract examples, never real messages or exports.

## 1 · Two independent first packages

- [x] **1F.** Run the [Angular foundations plan](2026-12-25-01-angular-foundations.md). Demonstrate that zero is visible, a missing amount is unavailable and a production build lacks both the old and new demo code. Keep current screens functional.
- [x] **1B.** Run the [database baseline plan](2026-12-25-02-database-baseline.md). Establish a clean SQL boot and an explicit legacy dataset under Testcontainers. Keep a frozen baseline even after bootstrap scripts evolve.
- [x] Record both results. Branch from verified results for each dependent workstream. A passing design guide alone cannot satisfy either package.

## 2 · Build the common behavior before switching screens

See the [completed milestone plan](2026-12-25-03-milestone-2.md) and [verification results](redesign-progress.md#2--shared-foundations). Receipt recovery is proven at the service boundary. Milestone 3 connects it to the operational screens.

### 2A · Persistence and service contracts

**Own in B:** `db_scripts/init.sql`, `db_scripts/scripts/`, new ordered `db_scripts/migrations/` scripts, K’s `entities/User.kt`, `entities/UserDpm.kt`, `repositories/UserDpmRepository.kt`, `services/TimeService.kt` and new request, decision and mail persistence units. Add T’s `RedesignMigrationTest.kt` and `services/SubmissionReceiptTest.kt`.

- [x] Start the populated upgrade from 1B’s frozen schema, synthetic users and records. Use the current scripts separately for clean installation. Prove an empty install and a legacy upgrade yield the same target constraints. Introduce ordered, tracked expansion steps before deploying code that requires them. Keep Hibernate validation for the application. Test interruption, rerun and rollback on disposable databases. Do not run destructive initialization against an existing installation.
- [x] **Preserve occupied AutoGen days.** Preflight every legacy timestamp in America/New_York before creating the uniqueness constraint. In 1B, three markers occupy two dates, including the current day on the controlled clock. Report duplicate dates and unverifiable partial results. Keep the original timestamps and IDs. Reserve each occupied date once and show that details are unavailable. Never infer completeness, invent rows or reopen a day. Stop cutover on unresolved discrepancies. Verify the same dates after restart, rollback and a second upgrade.
- [x] **Expose stable catalog reads now.** Extend K’s `services/DpmService.kt` and `GetDpmGroupDto` with persisted group and type identities, active state, signed value and revision. Seed the same name and amount in two groups. Preserve each identity through lookup and submission. Validate the chosen active type and reviewed revision in the write transaction. Leave the editor for milestone 5.
- [x] Add account and event revisions, immutable source and author facts, original suggestion when known, explicit disposition, timestamped balance effects and decision actor. Keep existing IDs and the stored balance. Preserve an unknown source, reason or suggestion as unknown. Compare all rows, relationships and balances before and after the upgrade. Do not infer decisions from the two legacy flags.
- [x] Specify owner-scoped request registration, frozen payload, unique request key, recoverable in-progress state and atomic terminal receipt. Exercise duplicate delivery, competing IDs, conflicting payload reuse, lost response, delayed execution after rejection, account deletion and restart. Resolve an existing committed receipt before fresh validation. A missing receipt alone never unlocks a second write.
- [x] Use one database transaction per consequential operation. Coordinate account, roster, event and batch changes in a consistent order. Couple state change, receipt, audit facts and a durable mail intent. Dispatch only committed intents with a stable per-recipient reference. Simulate provider timeout after acceptance. Keep unknown outcomes out of automated retries.
- [x] Pause dispatch after commit. Independently change the email, delete the recipient, reverse the approval or hide it through reset before restarting the dispatcher. Recheck account identity, address revision and event visibility at dispatch. Require zero obsolete messages at the sink, a durable held or suppressed outcome and exactly one qualifying reversal notice. Start with service fixtures and repeat through the real admin workflows in 4.
- [x] Replace direct clock reads at decision boundaries with a controllable Eastern clock. Run `./mvnw test -Dtest=RedesignMigrationTest,SubmissionReceiptTest` against real PostgreSQL. Verify races with separate transactions and connections. Include a failure between state update and receipt and check that neither persisted.

### 2B · Angular controls, shell and account boundaries

**Own in F:** `src/index.html`, `src/styles.css`, `src/app.config.ts`, A’s `ui/`, `app.routes.ts`, `dpms/dpms.routes.ts`, `users/users.routes.ts`, `auth/auth.routes.ts`, `auth/auth.guard.ts`, `auth/auth.interceptor.fn.ts`, `services/auth.service.ts` and `services/error.service.ts`. **B:** K’s `security/JwtAuthenticationFilter.kt`, `services/AuthService.kt`, `controllers/AuthController.kt`, `controllers/UserController.kt` and lookup DTOs.

- [x] Add gallery fixtures for input, button, identity lookup, calendar, time, amount, notice, dialog, ledger, paging and keyboard focus. Adapt existing components in that order. Keep theme tokens on the application and overlay root. Use IDs for selection and row tracking. Fix the dialog’s hidden ancestor, focus return and held-key behavior. Do not ship the demo scripts.
- [x] Resolve the authenticated account by durable identity. Recheck current authority server-side. Cover recreated emails, disabled or deleted accounts, role loss and a changed account in another tab. A stored username or role is insufficient proof of identity. Preserve legacy forced-change access until migration.
- [x] Preserve the intended authorized destination and in-memory drafts across expiry. Clear confirmations. Restore no private state across users. Keep outstanding results recoverable after reload. Preserve structured API errors and distinguish unconfirmed, stale, forbidden and rejected responses.
- [x] After 2C is available, test each role landing, direct requests, staff My DPMs, legacy URLs, query state, Back and page-size reflow. Keep unfinished navigation hidden on the integration build. Run `npm run test:headless`, `./mvnw test -Dtest=AuthControllerTest,UserControllerTest` in their respective roots and F’s `npm run e2e -- tests/e2e/navigation.spec.ts --workers=1`. Require a real named modal and readable selection in forced colors.

### 2C · Paired test environment

**Own in B:** new test-only launcher under T, test profile and synthetic seed under `src/test/resources/`. **F:** `playwright.config.ts` and `tests/e2e/` fixtures. Develop alongside 2A and 2B. Use the actual Spring controllers, security and PostgreSQL transactions.

- [x] Start the test API on loopback against an isolated migrated database. Supply a controlled clock, deterministic shift provider and recording mail transport. Keep the database and sink alive through a service restart. Assert that a wrong profile or non-test datasource prevents fixture loading. Keep all controls out of production artifacts.
- [x] Seed the shared identities, existing test logins and role cases. Prove readiness against the expected schema and fixture version. Block unexpected outbound connections. Run one Playwright worker against shared state and restore the fixture between scenarios. Exercise a lost response after commit without mocking the decision itself.
- [x] Record the exact start, reset, restart and teardown commands in the progress file. Run the existing browser suite against the pair before switching screens. Investigate any failing legacy assertions and retain equivalent workflow coverage. Repeat against the new screens, including the deep-link and mobile tests.

## 3 · First connected workflow

**Own in F:** A’s `dpms/dpm-page/`, `dpms/new-dpm/`, `dpms/shared/dpm-form.utils.ts`, `dpms/approvals/`, `dpms/home/`, `services/dpm.service.ts`, `services/approvals.service.ts` and related `models/`. Extend `tests/e2e/dpm-creation.spec.ts` and add `tests/e2e/decision-recovery.spec.ts`. **B:** K’s `controllers/DpmController.kt`, `services/UserDpmService.kt`, `services/EmailService.kt`, `repositories/UserDpmRepository.kt`, `dtos/PostDpmDto.kt`, `dtos/ApprovalDpmDto.kt`, `dtos/HomeDpmDto.kt` and `src/main/resources/templates/dpm-received.ftlh`.

- [x] **Submit.** Prove current full-name submission fails the two-Alex case. Submit by ID with no default type, a dated overnight shift and explicit note audience. Freeze the signed suggestion and descriptive facts. Test manual versus AutoGen duplicate matches and a legitimate repeat. Never let an override bypass an unresolved identical request. Rename or retire the type before a first send and require fresh review. Repeat after commit with a lost response and require the original receipt with its frozen type and amount.
- [x] **Review.** Replace the separate edit write and timer-based removal with a single revision-checked decision. Exercise unchanged, adjusted, denied, sign change, zero and unavailable impact. Hold Enter during a background completion. Show new arrivals separately. Test oldest-first search with equal timestamps, shrinking pages and preserved selection.
- [x] **Return.** Load balance and personal history independently. Cover nonzero balance with no recent records, exact six-month cutoff, delayed entries, hidden records and deep links past page one. Send one approval to the recording sink after commitment. Reopen the linked event through login. Aged-out approvals use the balance destination. Verify the inclusive cutoff and the preceding second.
- [x] Run B’s `./mvnw test -Dtest=UserDpmServiceTest,DpmControllerTest,SubmissionReceiptTest` and F’s `npm run e2e -- tests/e2e/dpm-creation.spec.ts tests/e2e/decision-recovery.spec.ts --workers=1`. Demonstrate the first workflow with a lost response and a restarted service. Inspect the database and sink for one event, one effect and one notification. Do not advance on UI-only success.

## 4 · Account access and administration

- [x] [4A · Setup, reset and account mail](2026-12-25-05-account-access.md) verified against the paired API. See [results and dependency disposition](redesign-progress.md#4a--setup-reset-and-account-mail).
- [x] [4B · Roster and read-only history](2026-12-25-06-roster.md) verified against the paired API. See [results and handoff](redesign-progress.md#4b--roster-and-staff-history).
- [x] [4C · Balance changes and approval reversals](2026-12-25-07-balances.md) verified against the paired API. See [results and handoff](redesign-progress.md#4c--balance-changes-and-approval-reversals).
- [x] [4D · Removal and bulk jobs](2026-12-25-08-admin-jobs.md) verified against the paired API. See [results and handoff](redesign-progress.md#4d--account-removal-and-point-balance-jobs).

Split the following into separate paired changes. Finish the session and authorization work before exposing new data. Keep Admin as a separate permission even when an admin has an assigned roster.

| Package | Primary paths | First failure to demonstrate and result to require |
| --- | --- | --- |
| 4A · Setup, reset and mail | A’s `auth/login/`, `auth/change-password/`, `auth/auth.routes.ts`, `services/auth.service.ts`. K’s `controllers/AuthController.kt`, `services/AuthService.kt`, `services/UserService.kt`, `services/EmailService.kt` and B’s `src/main/resources/templates/` | Requesting a reset must leave the current password usable. Enforce one successful save per link, seven-day setup and one-hour reset with a controlled clock. Never send a password. Keep admin creation and optional setup, equivalent public responses, throttling and return destinations. |
| 4B · Roster and read-only history | A’s `users/users.routes.ts`, `users/users-list/`, `users/user-detail/`, `users/user-form/`, `services/user.service.ts`. K’s `controllers/UserController.kt`, `controllers/DpmController.kt`, `repositories/UserRepository.kt`, `services/UserService.kt` | Manager direct access to a different roster fails. Add a scoped read endpoint and reuse the history list without admin controls. Keep admin profile routes protected. Test transfer of one, a selected subset and all remaining reports when review rights end. Recheck outstanding work before commit. |
| 4C · Reversal, conversion and adjustments | A’s `users/user-detail/`, `users/user-form/`, `users/balance/`, `users/staff-history/`, `services/balance.service.ts`. K’s `services/BalanceService.kt`, `services/BalanceOperations.kt`, `services/SubmissionReceiptService.kt`, `services/UserService.kt`, `repositories/UserDpmRepository.kt`. B’s `src/main/resources/templates/dpm-reversed.ftlh` | A simultaneous name edit cannot overwrite an approval. Use the [balance table](../../WORKFLOWS.md#balances-and-history) for conversion and correction arithmetic. Confirm changes against the last displayed revisions. Restore no pending row on reversal. Assert one inverse adjustment and one correction email. |
| 4D · Removal and bulk jobs | A’s `users/`, `users/point-balances/` and `services/admin-job.service.ts`. K’s `controllers/AdminJobController.kt`, `services/AdminJobService.kt`, `services/AdminImpactService.kt`, `services/BalanceMailWorker.kt`, `services/EmailService.kt` | Block self-delete. Preview typed email and exact effects. Remove the recipient’s records and links without rewriting other events’ authorship or leaving stale private copies. Keep the historical author ID and name on surviving records. Show the correct reset counts, including records outside the six-month list. Separate email audience from directory filters. |

- [x] Replace side-effecting GET paths for email and reset with explicit commands in the new contract. During cutover, disable obsolete commands that would still send temporary passwords, bypass previews or double-send. Test link visitation without consumption, address changes, token reuse and the legacy required-change path.
- [x] Verify targeted email, all accounts, both employment groups and zero balances. Interrupt a job after mixed results. Reopen it and retry only proven failures. Confirm no other message is queued twice. Exercise each of the five templates in HTML and plain text through the sink.
- [x] Run B’s `./mvnw test -Dtest=UserServiceTest,UserControllerTest,AuthServiceTest,AuthControllerTest,UserDpmServiceTest`. Extend F’s `tests/e2e/login.spec.ts` and add `tests/e2e/administration.spec.ts`. Run `npm run e2e -- tests/e2e/login.spec.ts tests/e2e/administration.spec.ts --workers=1`. Verify the former manager loses access from a saved link after reassignment. Preserve broader admin rights. Repeat the delayed-dispatch tests from 2A. Pass [handoff scenario 2](../../HANDOFF.md#2-a-balance-survives-administrative-changes).

## 5 · Catalog and AutoGen

[Execution plan](2026-12-25-09-catalog-autogen.md) · [Paired verification](redesign-progress.md#5--catalog-and-autogen)

**Own in F:** A’s `dpms/edit-dpms/`, `dpms/autogen/`, `services/dpm.service.ts` and `services/autogen.service.ts`. **B:** K’s `services/DpmService.kt`, `services/AutogenService.kt`, `services/RealShiftProvider.kt`, `services/MockShiftProvider.kt`, `models/Shift.kt`, `models/AutogenDpm.kt`, `entities/AutoSubmission.kt`, `controllers/AutogenController.kt` and related DTOs and repositories. Start catalog work after 3. Integrate assignment and recipient links after 4B.

- [x] Extend the 2A identity and revision contract to staged catalog saves. Reuse the same-name, same-amount fixture across groups. Validate whole numbers in both layers, including nested DTOs. Preserve order, mapping through moves and event snapshots through rename and retirement. Review lost mappings explicitly. A stale second editor cannot overwrite the first.
- [x] Model the source IDs, confirmed employee links, signed proposals, explicit notes, configuration problems and excluded counts from the [batch rules](../../WORKFLOWS.md#autogen). Verify equivalent field handling in real and mock adapters using synthetic response bodies. Never use a live feed in a test. Test the same person under a new name, the same name with a new ID, duplicate shift identity, malformed braces and an empty result after removing the last mapping.
- [x] Preview and compare changes outside the write transaction. Revalidate source and reviewed assignments immediately before committing. Check database revisions and Eastern day under the write boundary. Document that a remote feed cannot share the database transaction. Show the committed snapshot and time, never a regenerated result. Do not convert a legacy submission marker into an invented snapshot.
- [x] Replace per-shift catch-and-continue writes and the process-local success list. Prove no partial DPMs, no daily marker on empty input or failure, and one complete immutable batch on a concurrent same-day send. Preserve day uniqueness beyond the current cleanup window for successful batches. Reconcile a previous-day replay before applying today's checks.
- [x] Extend B’s `DpmServiceTest`, `AutogenDpmTest`, `AutogenServiceTest`, `AutogenControllerTest` and `MockShiftProviderTest`. Add F’s `tests/e2e/catalog-autogen.spec.ts`. Run `./mvnw test -Dtest=DpmServiceTest,AutogenDpmTest,AutogenServiceTest,AutogenControllerTest,MockShiftProviderTest` and `npm run e2e -- tests/e2e/catalog-autogen.spec.ts --workers=1`. Use both row counts and all failures from [scenario 4](../../HANDOFF.md#4-a-daily-batch-is-fully-accounted-for).

## 6 · Authorized Excel reports

[Execution plan](2026-12-25-10-exports.md) · [Paired verification](redesign-progress.md#6--authorized-excel-reports)

**Own in F:** A’s `dpms/datagen/`, `services/datagen.service.ts` and new F test `tests/e2e/exports.spec.ts`. **B:** K’s `controllers/DataGenController.kt`, `services/DataGenService.kt`, `models/excel/`, `repositories/UserDpmRepository.kt`, T’s `controllers/DataGenControllerTest.kt` and new `services/DataGenWorkbookTest.kt`. Can proceed alongside 5 once 4B–4D have fixed identity and status semantics.

- [x] Reproduce the unfinished From year with a stale preview. Verify no file request and no wider range. Cover single bounds, explicit All dates, invalid order, DST boundaries and late entries. Test both date bases, interpreting created timestamps in Eastern time.
- [x] Bind complete authorized results, count and five-row sample to one expiring snapshot. Invalidate it on changed filters, role, membership or relevant deletion. Never hold an open database transaction while someone studies a preview. Expire and remove temporary artifacts.
- [x] Serialize the final authorization and release of the prepared file with changes to the account, role and roster. Pause between generation and release. Commit a reassignment or demotion on another connection, then resume. Expect a stale or forbidden response with zero workbook bytes. Reject snapshot-free downloads at both legacy GETs, `/api/datagen/dpms` and `/api/datagen/users`. Test both directly and through stale tabs.
- [x] Use POI to read generated bytes back. Assert exact [sheet names and header positions](../../WORKFLOWS.md#exports), 15 and five columns, stable references, formula-like notes preserved as text, text times, numeric points, status mapping, panes and filters. Include a duplicate outside the first five. Verify no unauthorized rows or private identity columns.
- [x] Run `./mvnw test -Dtest=DataGenControllerTest,DataGenWorkbookTest` and `npm run e2e -- tests/e2e/exports.spec.ts --workers=1`. Open the generated synthetic workbooks in a native reader. Report any compatibility issues with appended columns or numeric amounts before release.

## 7 · Paired rehearsal and release decision

[Rehearsal plan](2026-12-25-11-rehearsal.md) · [Original rehearsal](../../release/milestone-7.md) · [Current release hold and revised startup order](../../release/preparation.md)

Local tests passed. Open items below have partial evidence. They still require hosted controls, prior artifacts, operator confirmation or checks with actual devices and clients.

**Proposed rollout.** Keep unfinished work off the production branches. Prefer a short, rehearsed write pause for a coordinated cutover over two active writers with different balance and daily-batch rules. Choose the window with operations. No deployment, production access, destructive action or merge is part of this planning task.

- [ ] Prepare a manifest of candidate frontend and backend SHAs, schema scripts with checksums, prior artifacts, feature exposure, support contact, rollback owner and verification results. Check actual Heroku deploy settings independently. A push to F’s main triggers `.github/workflows/firebase-hosting-merge.yml`, separately from CI. Do not use a merge to discover whether a release works.
- [ ] Repeat the baseline checks and all five integrated scenarios on the exact paired candidate in isolation. Run `npm run build:prod -- --stats-json && node tests/check-gallery-build.cjs`. Verify the development gallery and sample data are absent. Confirm login, password reset, redirects and old bookmarked routes on a production-like build pointed exclusively to isolated services. Test actual Angular controls, both themes, forced colors, keyboard, screen readers, short landscape and on-screen keyboards. Check HTML and plain-text mail renderings with test inboxes.
- [ ] Rehearse clean install and populated upgrade, measuring elapsed time, peak storage, relationships, balances, status counts, pending assignment coverage, prior batch dates and mail suppression. Reconcile all occupied dates after rollback and restart, including duplicate markers on the same Eastern day. Include both the current Testcontainers major and the production PostgreSQL major. Restore a disposable backup and compare facts before accepting the recovery procedure. Retain old structures through the agreed recovery period.
- [ ] Exercise the release order in rehearsal. Pause mutations and scheduled jobs, drain active writes and mail, reconcile uncertain outcomes, take a verified recovery point, run expansion and backfill, then start the candidate service with new writes still closed. Verify existing reads or an explicit refresh response. Publish the paired web artifact in the rehearsal environment. Reject stale clients’ incompatible writes server-side, including legacy reset and mail GETs. Confirm old direct report links cannot bypass the snapshot check. Verify role and routing smoke cases. Resume only after agreement on the paired state.
- [ ] Stop on changed balances, missing records, duplicate events, access leakage, an unverified backup, failed authorization, inconsistent batch days or insufficient capacity. Before accepting new writes, restore the prior artifact pair with a compatible schema or the verified recovery point as rehearsed. After accepting writes, pause again and preserve receipts and transactions. Reconcile forward or use a proven lossless reverse migration. Never restore an older dump over accepted work or replay ambiguous mail.
- [x] Record actual evidence and deviations. Keep deployment and any removal of compatibility structures as separate owner decisions. A historical Impeccable score, mock response or isolated component screenshot is not a release result.

### Optional follow-up · Owner-only visibility

Start with the [existing aggregate check](../../reviews/2026-12-25-uts-dpm/usage.sql) on the legacy schema. Reconcile it against new dispositions before using it on an upgraded database. Keep the regular product free of a dashboard. If owner visibility is built, use the [private owner and bounded measurement policy](../../WORKFLOWS.md#owner-visibility). Test a non-owner admin, direct URL, deleted and recreated email, address change, absent configuration, unknown capacity and disabled counters. Measure physical storage including indexes. The operational app must continue working when optional statistics are unavailable.

## Progress and handoff

For each independent package, first write a focused failing case, verify the expected failure, make the smallest coherent change and rerun the case and surrounding suite. Review both sides before marking a cross-repository outcome complete. Publishing the two `airfork/redesign` branches is authorized. Keep deployment, previews and merges separate. Record tested SHAs, exact commands, results and rollback evidence in the progress file. Keep next-step plans specific to the actual preceding revisions.
