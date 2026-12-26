# UTS DPM · release preparation

**HOLD · December 26, 2026.** The paired candidates passed the local checks below. No deployment, hosted preview, production migration, live email or hosting change took place. The later recovery check also used an explicitly approved existing backup in isolation. Keep operational details and raw results out of these public repositories.

This updates the [Milestone 7 decision](milestone-7.md), specifically its startup sequence. The current hold blocks reads too. An operator must verify authenticated reads against an isolated copy. Opening the backend allows workers to act immediately. Treat that startup as the end of the pre-write recovery window.

## Candidates

| Surface | Reference |
| --- | --- |
| Web and CI | `5ba712e2a0c5e7153b0d25b16eb407f3432a91f7` plus the documentation handoff. Browser tree digest `84b97d891f2271ea5bd841dd3b8eb5644ff33d414bbd51438f2244e04ccd97a9` after review fixes. |
| API | `4ac7c81be0e99c3af36b9ddf889d1e986ee139c8` in the backend redesign worktree. Published to the redesign branch after verifying the deployment target. Packaged JAR SHA-256 `780afe9d9b2405b34977394e9ecc75201e8c6b4b031542c2ee5669d8fc2d8dc1` identifies this local build only. |
| Database | Schema 9, 33 SQL inputs. Manifest SHA-256 `38a1e9ed5f40d2aa3e3dcc86f6c6da3b4627bb8a30c9ddcc71e2a54613aa4da2`. Separate backend instructions in `docs/rehearsal/README.md` and `docs/rehearsal/preflight.md`. |
| Production baseline | Remote main commits still match the M7 references. A prior API release references a slug. The current Firebase release is identified. A hosted rollback remains untested. |

### Review follow-up · December 26

The frontend review report described a design-guide worktree at the main baseline. Its changes are separate from the Angular application. This follow-up checked the actual redesign against the updated backend. Neither draft had a review submission on GitHub at the time of inspection. Local checks do not establish independent PR approval.

- The backend fixes cover manual and decision refusals, whitespace around mail addresses, password setup during balance edits, manual storage constraints and password recovery limits. A regression test also reproduced silent replacement of malformed bytes in shift notes. The corrected reader still accepts supported legacy encodings.
- The paired backend had validated schema 9 while reporting 8 to the browser runner. The launcher and the browser now agree on 9. Run migration 014 before starting this API. Recovery and invitation resends require the new column.
- Manual entry rejects invalid characters before creating an uncertain submission. Older rejections remain available for explicit editing without repopulating a cleared or superseded draft. Confirmation stays open when an approval is temporarily blocked. AutoGen retains manually matched people through a directory outage.
- A signed-in admin can resume an interrupted create form from Search or return to a matching profile. Recovery exists only in the same tab. It checks the account and role, requires fresh manager options and rejects stale profile revisions. Confirmations and submissions never resume automatically.
- Local verification passed 319 backend and 984 frontend tests. Both PostgreSQL versions passed the synthetic drill. The packaged application returned 503 with no-store on the upgraded fixture in the absence of a release switch. The optimized browser run covered 89 scenarios with retries disabled, then checked 20 mail renders and five workbook downloads. These checks used the standard fixture and synthetic transports.

**Next gate is hands-on acceptance.** Use [the optional dataset](https://github.com/airfork/uts-dpm/blob/4ac7c81be0e99c3af36b9ddf889d1e986ee139c8/docs/paired.md#optional-walkthrough-data) in a different disposable checkout from the browser suite. Use the regular pinned browser server below. Sign out between roles or use separate browser profiles. The accounts share the test password `testAccount`.

| Start here | What to check |
| --- | --- |
| `supervisor@example.invalid` | Search for both Alex Kims. Then record a +2 voluntary assessment for Ray Test with a new block and a clear note. |
| `manager@example.invalid` | Search Ray in the assigned queue. Approve the new assessment. Confirm the other pending item remains separate. |
| `driver@example.invalid` | Verify the new note, service time and change from +4 to +6. Check the pending item stays private. |
| `test@account.com` | Try the full queue, roster filters, admin-only reversal, catalog and AutoGen. Review scope before confirming anything. |
| `analyst@example.invalid` | Compare service and creation dates. Check the balance export for 150 accounts. |

Record role, viewport, step, expected and observed behavior with synthetic examples. Resolve material workflow problems first. Then complete the remaining conditions below, including a staffed `app.email.support` address and verification of the router configuration for per-client limits. Do not merge either draft until the publication freeze and cutover are separately authorized.

### December 25 evidence for the earlier pair

- The redesign removes both Firebase publishing workflows. CI builds with stats and checks for missing icons and development gallery leakage before uploading the artifact. Stats are excluded from the upload. Current main still has the live push publisher. The remote PR publisher was disabled at inspection. Recheck queued jobs, prior runs and existing previews independently. No workflow was manually triggered.
- Production starts closed unless the sole profile is `prod` and the process environment explicitly permits opening. A valid held application returned 503 with no-store for all four JAR probes after a populated upgrade. The earlier JAR lacked that behavior. Fresh test contexts with held configurations registered zero scheduled tasks, preserved the pending outbox through shutdown and left all tables and sequences unchanged. An open test context registered four tasks and delivered once through a fake transport. The running legacy service lacks this gate. The candidate cannot drain it.
- Legacy preflight completed in read-only repeatable read and rolled back. Preserve the archive separately, including unresolved historical references. Report any unresolved **current** reference, order, assignment or sequence issue as a stop. Reconcile the foreign key difference before upgrading. The unchanged installer leaves a missing event-to-type constraint absent. Separate isolated tests validated the intended key on clean records and rejected a synthetic orphan. No automatic correction was added. Keep any occupied service day reserved. A timestamp cannot confirm batch completeness.
- The updated synthetic PG17 drill compared all ten original tables, nine sequence states, review scope, reserved days, marker identities and timestamps. It tested refusal, rollback, commit and restoration to a separate database. The run used 20,004 current-table events and 5,000 separate archive rows. Sampled database size reached 37,639,859 bytes after rollback and commit. This is an observation on a disposable cluster with repetitive data. Hosted backup storage, transient space and restore time require independent verification.
- All 311 backend tests passed without skips and coverage checks passed. Optimized Chromium passed 88 tests with retries disabled on the changed pair. The check read back five downloads and confirmed 20 render captures. The normal M7 development and unit results remain historical evidence. The application source and public web files are unchanged.
- **Excel for Mac 16.118.1** opened both M7 analyst files without a repair prompt. The balance sheet showed 11 data rows, five headers including User ID, signed positive values and plain zero. The DPM sheet showed 14 data rows, filter controls, dates, negative points and 0015 for 12:15 a.m.. Excel marked numeric-looking text with green indicators. Retain text for identifiers and HHMM. Validate any downstream import with the appended IDs and numeric points before release.
- A disposable PG16 API exercise exported 4,015 and 20,015 rows while issuing concurrent account updates. Both returned complete worksheet row counts. Sampled POI temporary files returned to zero. See the backend rehearsal notes for timings and JVM samples. A fast reading client can miss contention during the final flush. A target capacity and slow-reader test remains open.
- The M7 development-only npm advisory remains open. Track backend default-branch advisories separately from this candidate. No dependency changes were made in this pass.

## Hosting and recovery verification · draft review

Both redesign candidates are now published for review in [frontend #35](https://github.com/airfork/uts-dpm-frontend/pull/35) and [backend #17](https://github.com/airfork/uts-dpm/pull/17). These draft PRs supersede the earlier instruction to withhold PR creation. Keep both unmerged and automatic merge off.

| Check | Verified | Still required |
| --- | --- | --- |
| Backend hosting | The Heroku dashboard confirms automatic deployment from main. The app has no pipeline coupling. Its current successful release still matches the M7 production baseline. The redesign push did not change that release. | Freeze auto-deploy independently before merging. Reconfirm the precise prior release, artifact availability and database binding at cutover. |
| Web hosting | The Firebase console identified the current live release by its displayed hash, timestamp and file count. The prior release menu offered rollback. No active preview channel was shown. The PR workflow is disabled on GitHub and these candidates contain no Firebase publishers. | Preserve the current release in history. Recheck the target immediately before cutover. Freeze main publication independently. A displayed Firebase hash identifies a hosting release in the console and must not be used as a Git SHA. |
| Database recovery | With separate approval, the existing logical backup was streamed into isolated local PostgreSQL 17 and restored twice into different empty databases. All ten public tables matched across restores by row count and content digest. All nine legacy sequence states matched. The archive and both restored copies were ephemeral. Removal was verified. No migration or service ran on this data. | This backup predates work observed in the later preflight. It is unsuitable as a cutover recovery point. After external drain, take a fresh approved backup and verify a separate restore against the paused source, including privileges and hosted routing. |

The restore used a local-only Docker context, an immutable PG17 image, no network, no TCP, no host mounts and memory-backed data storage. The two restores used `pg_restore --no-owner --no-privileges --exit-on-error --single-transaction` and the reviewed read-only preflight. This verifies repeatability of the logical data. It cannot establish original role ownership, managed service configuration or end-to-end recovery. Operational identifiers and detailed results remain private.

[Firebase release history](https://firebase.google.com/docs/hosting/manage-hosting-resources) provides a route back to retained site versions. [Heroku rollback](https://devcenter.heroku.com/articles/releases#rollback) creates another release and can restore old configuration values, including database settings. Verify that a recovered service points at the intended compatible database **before** allowing any process to run. Never assume an application rollback restores database contents. No rollback, branch-setting change, production backup creation or deployment was performed.

The frontend draft passed lint, typecheck, test and build at `c70df69`. GitHub had disabled the separate CodeQL workflow for inactivity. It has been re-enabled. Check the latest PR head with `gh pr checks 35 --repo airfork/uts-dpm-frontend` and verify the reported merge state. Keep the original rules intact. GitHub lists a separate code quality rule, but [GitHub Code Quality requires organization ownership](https://docs.github.com/en/code-security/how-tos/maintain-quality-code/enable-code-quality). This repository is personally owned. Check actual results before inferring a separate missing job from the rule. There are no backend GitHub Actions checks configured. Refer to the local API verification below.

## Remaining conditions for release

| Decision | Evidence required to proceed |
| --- | --- |
| Hosting | Reconfirm current release identities and verify a coordinated publication freeze on both services before merging. [Heroku GitHub integration](https://devcenter.heroku.com/articles/github-integration) can release branch pushes independently of repository workflows. |
| Recovery | Confirm an operator can recover the prior site, slug, matching configuration and database. A backup listed as completed predates the intended pause. Restore a fresh paused recovery point into a separate empty target. Reconcile schema, extensions, every table including archives, serial state, balances, roles, pending coverage and reserved days before migration. Determine recovery time and capacity with the actual provider. Keep any real data in approved environments only. |
| Staff and timing | Record a named incident lead with stop authority, database and rollback operator, available reviewer, and monitored recovery contact in the private operational record. Confirm a quiet UTS window, support coverage, approved fallback address and a reschedule plan. Do not assume technical ownership implies coverage. |
| Configuration and access | Verify effective profile, database target, validation mode, allowed origin, account return URLs, stable company and employee identifiers, time parsing, recipient policy, sender and support routing. Review key material privately. No live provider requests or messages were used for these checks. Confirm actual reviewer access in isolation. |
| Client checks | On a real phone test keyboard occlusion, draft retention, duplicate submission recovery and rotation. With a screen reader check the review dialog, target identity, announcements and return focus. Check browser zoom and supported browsers. Use test inboxes for real-client color inversion and links. Confirm the analyst's actual Excel import, leading zeros, IDs and numeric points. |
| Operating load | Rehearse on target-equivalent resources with slow downloads, cancellation, running jobs and concurrent user writes. Record total process memory, temporary disk, response latency and receipt recovery. Include cache misses between instances. |

## Operator sequence for a separately authorized window

1. Confirm both references, checksums and current branch settings again. Resolve any change in build inputs or evidence. Notify users and close old tabs. Freeze publication. Obtain an explicit go decision before any production action.
2. Close external admission. Record process counts and rule out release overlap. Drain active mutations, legacy mail and scheduled cleanup. Verify no other process or one-off job can write. Reconcile uncertain replies and deliveries. [Maintenance mode](https://devcenter.heroku.com/articles/maintenance-mode) controls routing. [Preboot](https://devcenter.heroku.com/articles/preboot) can overlap processes. Neither proves a drain.
3. Verify the recovery point and repeat the preflight under the pause. If a key is missing, require a separately reviewed correction after verifying zero orphans. Reconcile reserved Eastern days with operations. Never acknowledge automatically. Use only the migration entry point on an existing installation. Compare every required fact again.
4. Require isolated functional verification with fake delivery. Confirm the hosted candidate can start held, using direct application evidence distinct from the upstream maintenance response. Require unchanged queues and the agreed web artifact. Keep the prior pair available. An upstream 503 alone proves nothing about application state.
5. Treat approval to open as a separate decision. Once an open process may have run, presume worker transactions have begun. Verify roles, links and first receipts before resuming general traffic. Watch the queues, outstanding submissions and deliveries. Send the all-clear only after both services are confirmed.
6. Stop on any mismatch, uncertain drain, missing capacity or recovery evidence, unauthorized access or unexpected effect. Before opening, recover the previous pair against the verified compatible schema or a separate verified restore. After any possible new work, pause, preserve the current database, job states and receipts and reconcile forward. Never restore an older snapshot over accepted work, silently erase an occupied day or resend uncertain mail.

### Draft messages · unsent

**Before the window** — UTS DPM will pause during the announced maintenance window. Finish your work before the pause. If you are unsure whether a submission went through, record what happened and contact the duty manager before trying again. Close UTS DPM on all devices. Wait for the all-clear before reopening it.

**After verification** — UTS DPM is available again. Open a fresh tab and sign in. Check recent submissions and balances before re-entering anything. Contact the duty manager about missing records or unexpected points. Use the announced recovery contact if you cannot sign in.

## Verification commands

From the backend root with Java 21, Docker and cached PG16 and PG17 images. For the optional export measurement use the separate disposable checkout described in the backend rehearsal notes.

```sh
python3 -B docs/rehearsal/drill.py
python3 -B docs/rehearsal/preflight-test.py
python3 -B -u docs/rehearsal/observed.py
shasum -a 256 -c docs/rehearsal/schema.sha256
./mvnw -Dkotlin.compiler.daemon=false -Dtest=ReleaseStartupTest,PairedServerTest,CutoverDrillTest,SessionSecurityTest,AuthControllerTest test
./mvnw -Dkotlin.compiler.daemon=false clean verify
python3 -B docs/rehearsal/held-jar.py
jar tf target/uts-dpm-1.3.0.jar
shasum -a 256 target/uts-dpm-1.3.0.jar
git diff --check 0536e74..HEAD
```

From a separate disposable backend checkout with the candidate sources, run `MAVEN_ARGS='-Dkotlin.compiler.daemon=false' ./paired.sh start` in a dedicated terminal. Use the frontend checkout with Node 22.14.0 and Playwright Chromium. Set DPM_PAIR to the disposable backend path. Verify the digest before running Chromium. Stop the launcher even if a check fails.

```sh
npm run build:prod -- --stats-json
node tests/check-gallery-build.cjs
node tests/rehearsal/server.cjs --digest
export DPM_PAIR=/absolute/path/to/disposable/backend/checkout
"$DPM_PAIR/paired.sh" ready
export DPM_WEB_SHA256=84b97d891f2271ea5bd841dd3b8eb5644ff33d414bbd51438f2244e04ccd97a9
CI=1 npm run e2e -- --project=chromium --workers=1 --retries=0 --reporter=line --config tests/rehearsal/playwright.config.ts
python3 tests/rehearsal/check-results.py
"$DPM_PAIR/paired.sh" stop
git diff --check 1a29ff8..HEAD
! git grep -iE 'firebase|deploy|hosting' -- .github/workflows
```

The production preflight used the reviewed backend file `docs/rehearsal/preflight.sql` with SHA-256 `19f6e36e5763ebd111b1ad38908ce6f636b3074e71e6617f3be337d89bc8f431` and separate read-only metadata checks. Operator-only results and hosted invocations are kept outside source control. Repeating a production check requires appropriate access and scope.
