# UTS DPM · Milestone 7 release decision

**HOLD · December 25, 2026.** The local rehearsal supports further release preparation. It does not authorize a merge, hosted preview, maintenance window, migration, email delivery or deployment. No live records were read or changed. Hosting checks used nonsecret release and service metadata. The optional owner status page and measurement tables remain out of scope.

## Candidate manifest

| Item | Rehearsed identity and evidence |
| --- | --- |
| Angular | `0f1b26da696f1eae6fdd6c90fa790a315595d5b7` on `airfork/redesign`. Subsequent changes to this manifest and the progress log are documentation only. |
| Spring Boot | `0536e742dcc01937546e68c5cf64f1e7942f6b73` on `airfork/redesign`. Java 21. Testcontainers exercised Spring from compiled classes with test providers. |
| Web artifact | `dist/uts-dpm/browser` · SHA-256 manifest `30a5ba9fbdd309af7a0539a431ff49f5b6f6d2b6ca56c7dba3c34ee0aeb9e363`. Hash the sorted list of URL path and SHA-256 pairs using `node tests/rehearsal/server.cjs --digest`. The clean install and the development workspace produced identical public files. |
| Local JAR | `target/uts-dpm-1.3.0.jar` · SHA-256 `3b488aa4e2c8b5b75533b663d53c8d25a9221d9fed6632ef01e8365db8645557`. This identifies the local build. Record the digest again if rebuilt. The paired launcher is absent. No hosted build was exercised. |
| Database | Version 8, paired fixture 8. All 32 SQL inputs are pinned in [schema.sha256](https://github.com/airfork/uts-dpm/blob/0536e742dcc01937546e68c5cf64f1e7942f6b73/docs/rehearsal/schema.sha256). The checksum file itself hashes to `57aedc5ebbe895097541211d554502de6446abcb19cc78568cb6cd217f0133d8`. Production upgrade uses the migration entry point, never the clean bootstrap or test identities. |
| Prior web | GitHub main `18f1389f0b478a65f358eea94c1ba77c1cbe5b00`. The active Firebase live workflow runs on push to main. The PR hosting workflow was disabled at inspection. No verified Firebase version ID or archived prior site was available. |
| Prior API | Heroku v178 and GitHub deployment metadata both identify `cd40d563eedd7a67356912e76f1ae0231b566795`. Remote main matches. Local main `35e94444415c8fb1f2fe78fc121c2680171ed229` has bootstrap differences. No changes under src between those baseline commits. Confirm the prior slug is available and restorable. |
| Exposure | One paired cutover for account access and email, manual entry, review, My DPMs, roster and balances, administration, catalog, AutoGen and Excel. No partial rollout with two active writers. The age of an open browser tab is independent of the server release. |

## Release blockers

1. **Database and recovery.** The bootstrap in the deployed source failed in both fresh databases because it creates types before their groups. The release source also differs on ordering and the event type foreign key. An existing hosted database may have been assembled differently. Compare its schema, constraints, collations, extensions, data invariants and occupied days under separate authorization. Rehearse with a representative sanitized copy, verify a restorable recovery point, confirm exact prior artifacts and prove routing back to them. Check physical headroom including bloat, indexes, backup and transient space against the 1 GB plan. Rehearsal rollback alone grew the local allocation.
2. **Traffic and workers.** Verify the Heroku dashboard's current GitHub branch and automatic deployment settings before any release action. CLI metadata and GitHub deployment history establish past releases only. Confirm protection against independent Firebase publication and rehearse coordinated admission, draining and restart on the real hosting topology. Test-only holds are absent from production. Check profile, stable provider company and employee IDs, real provider time formats, callback origin, sender, override, recipient and mail settings without storing credentials here.
3. **People and timing.** No staffed recovery address, named rollback operator, incident lead or agreed UTS window has been confirmed. The technical owner is not assumed to staff recovery. Confirm the manager escalation path, fallback support address (`app.email.support`), person empowered to stop the cutover and communications plan. Tell every signed-in user to finish work, reconcile uncertain submissions, close old tabs and reload. The old Angular client can hide the server's refresh message.
4. **Environment-specific checks.** Run VoiceOver or another real screen reader through the review dialog, announcements and return focus. Check real phone keyboards, desktop browser zoom and supported browsers. Verify actual email clients including forced dark rendering. Open both files in the target Excel version, confirm no repair prompt and test an analyst's downstream import with numeric points and appended IDs. Check large downloads, memory, temporary files and concurrent user-write latency on the target instance. The five-minute cache is per process. A miss requires review again. Check the server-wide ten-second connection timeout under slow conditions.

## What was exercised

### Data and recovery

See the backend [drill, inputs and measurements](https://github.com/airfork/uts-dpm/blob/0536e742dcc01937546e68c5cf64f1e7942f6b73/docs/rehearsal/README.md). Production metadata reported PostgreSQL 17.11. Local checks ran on 16.13 and 17.12. Each drill used a new cluster, a clean install, a populated synthetic upgrade based on the corrected bootstrap and an independent check of the prior release's initialization order.

| Independent repeat | Clean | Rollback | Commit | Sampled high during commit |
| --- | ---: | ---: | ---: | ---: |
| PostgreSQL 16 | 0.309 s | 0.899 s | 0.880 s | 36,723,735 bytes |
| PostgreSQL 17 | 0.321 s | 0.593 s | 0.611 s | 36,787,891 bytes |

These local timings cannot predict the maintenance window. The high includes indexes and reflects a rollback followed by commit. Rollback preserved facts and left about 11.8 MB additional allocation. Sampling can miss shorter peaks. The 1,004 synthetic users and 20,004 events have repetitive data.

Both preflight and post-commit restores into new databases matched all legacy records and eight sequences. Balances, author and type associations, the four approval/ignore combinations, 5,001 pending records, 7,501 reviewer-event pairs and initial revisions were checked. Five markers occupied three Eastern days including the repeated hour. Unacknowledged conversion was refused. Rollback, restart, retry and old marker cleanup could not silently free a day. No legacy notices were queued.

**Application hold** used a separate PG17 upgraded fixture. Login and queue read succeeded with mutation admission closed. Valid writes received 503. An eligible message stayed unattempted with scheduling held. Closing admission blocked while a delivery was in flight. After restart the stored +3 correction had one effect, receipts survived, and a message accepted by the synthetic sink with lost acknowledgement remained unconfirmed. Retrying it returned 409. The test would fail with the drain synchronization removed. This sequence, the larger SQL restore and the browser suite are separate exercises. They do not prove a single hosted cutover.

### Browser, API and generated output

- All five [integrated journeys](../HANDOFF.md#acceptance-scenarios) were exercised across paired browser and backend tests. Each covered several cases, with races, database invariants and boundary times checked at the API or service layer. The browser suite used fake shifts, a fixed Eastern clock, local mail and a disposable PostgreSQL 16 database.
- Denial keeps its target and unsaved edit through keyboard repetition and a new supervisor submission. Shared approval races, conversion versus reset, reversal, assignment transfer, lost replies, account return and links beyond page one have regression coverage. Reviewed AutoGen includes 20 and 120 rows, outages, changes, ambiguity, exclusions and durable replay. Excel checks include unfinished dates, roster changes, expiry and overlapping requests.
- Old profile and AutoGen GETs previously returned 200 with incompatible response shapes. The current paths are `/api/users/{id}/profile` and `/api/autogen/preview`. Page URLs, command paths and the catalog read remain stable. The retired reads now return 410 with a refresh message for authorized clients. Old report GETs return 410 without files. Admin tests also submitted old reset, mail, profile, approval, reversal, deletion, entry, catalog and batch requests outside the hold. Missing routes can yield a login challenge. The tests prove that a current admin read still works and that tables, sequences and the mail sink remain unchanged.
- Production previously omitted three PNG icons referenced in index.html. The build now ships them and checks their presence. Tailwind used to discover utility names in unrelated files, so a clean build and the working directory produced different CSS. Restricting discovery to src made the full output identical. The rehearsal server rejects the wrong digest and substitutes just the API destination in memory. It returns a strict 404 for missing assets. Firebase's general rewrite can instead serve index.html. Local checks do not prove hosted cache or routing behavior.
- Five pairs of HTML and text messages reached the synthetic inbox. The single action in each HTML message matched its text URL. Captures at 320 and 1280 px under both color preferences kept readable actions and contact information. The HTML retained its light palette in Chromium. The renderings cannot predict a mail client's automatic inversion.
- Five actual browser downloads were read back. Checks cover every header and data row against the seed, cell types, frozen panes, filter ranges, ordering and both copies of the all-user balances. Calc 26.8.3.1 opened the analyst downloads and converted 14 DPM rows and 11 users, preserving 0015 and negative and zero amounts. The preceding Excel automation attempt timed out. No Microsoft Excel pass is claimed.
- I inspected the entry form and denial dialog at 320 × 720, 390 × 844, 720 × 960, 844 × 390 and 1280 × 800 in light and dark themes. The narrow view keeps the person, DPM and proposed point change together. Cancel and confirm remain distinct. Separate checks exercised forced colors, reduced motion, enlarged text, touch, a shorter input viewport and 2× pinch zoom. Keyboard occlusion was simulated. The captures and downloads are local test output and can be regenerated.

## Verification record

| Check | Result |
| --- | --- |
| Angular | 969 passing tests, 94.27% lines and 85.66% branches. Type checks, lint, format, design guide, license, gallery exclusion, icons and dependency tree passed. Optimized initial bundle 935.96 kB. Three static server tests passed. |
| Backend | 310 tests passed, zero skipped. JaCoCo passed. The packaged JAR includes ReportWorkbook and excludes the paired launcher and drill. |
| Chromium development | 95 passed with one worker and zero retries. This includes 19 development gallery tests. This run preceded the final backend change to recognize negative IDs in the retired profile GET. LegacyClientTest covers that correction. |
| Chromium optimized | 88 passed with one worker and zero retries on the final pair. This repeats 76 connected tests and adds 12 visual and interaction tests. The five gallery-only specs are deliberately excluded. Backend source and SQL matched the isolated checkout byte for byte. |
| Dependency follow-up | Frontend production audit returned zero. Full audit still flags one high severity development dependency, tar 7.5.24 through Angular CLI and pacote. No newer 7.x was available at inspection. Keep the toolchain update open. No forced major override was applied. A default-branch warning on GitHub is a separate signal from a scan of this candidate. |

### Repeat locally

Check out the exact commits above. The Angular candidate tree is `0dd5de4933494df09955ba3275e7b6a0f84269dc` and the backend tree is `d69ee996a4b8269e990747f1a9bee8792adffb38`. Use Java 21, Node 22.14.0, Python 3, Docker, cached PostgreSQL images and Playwright Chromium. There must be no live services on the rehearsal ports. Use a clean, disposable copy for installation and a separate disposable backend checkout for pairing. Set JAVA_HOME for the launcher.

From the backend root, run the sentinel separately. Its deliberate mismatch must return 1. The remaining checks must succeed. Inspect the archive listing for unexpected test classes.

```sh
python3 docs/rehearsal/drill.py --sentinel
```

```sh
shasum -a 256 -c docs/rehearsal/schema.sha256
python3 -u docs/rehearsal/drill.py
./mvnw -Dkotlin.compiler.daemon=false clean verify
jar tf target/uts-dpm-1.3.0.jar
shasum -a 256 target/uts-dpm-1.3.0.jar
```

From the frontend root on a clean checkout, compare the final digest with the manifest. Investigate any difference before running the browser suite.

```sh
npm ci --legacy-peer-deps
npm run typecheck
node_modules/.bin/tsc --noEmit --skipLibCheck --moduleResolution bundler --module esnext --target es2022 --strict tests/e2e/*.spec.ts tests/rehearsal/*.ts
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
node --test tests/rehearsal/server.test.cjs
node tests/rehearsal/server.cjs --digest
```

Separately use `npm audit` and `npm ls tar --all` to check the development dependency above. For a second build compare `diff -qr dist/uts-dpm/browser "$CLEAN/dist/uts-dpm/browser"` with CLEAN set to the clean checkout.

In the disposable backend checkout start the test launcher in a separate terminal.

```sh
MAVEN_ARGS='-Dkotlin.compiler.daemon=false' ./paired.sh start
```

From the frontend root set DPM_PAIR to that checkout. Wait for ready to report schema 8 and fixture 8. Stop the launcher even on a failed check. The complete optimized run must precede the output check. Run both browser suites serially.

```sh
export DPM_PAIR=/absolute/path/to/disposable/backend/checkout
"$DPM_PAIR/paired.sh" ready
CI=1 npm run e2e -- --project=chromium --workers=1 --retries=0 --reporter=line
export DPM_WEB_SHA256=30a5ba9fbdd309af7a0539a431ff49f5b6f6d2b6ca56c7dba3c34ee0aeb9e363
CI=1 npm run e2e -- --project=chromium --workers=1 --retries=0 --reporter=line --config tests/rehearsal/playwright.config.ts
python3 tests/rehearsal/check-results.py
"$DPM_PAIR/paired.sh" stop
```

Additional reader check in a disposable container with the analyst files staged under /reports used `libreoffice --headless --convert-to csv /reports/*.xlsx`. For the hosting evidence, inspect only nonsecret metadata. The release history and workflow checks used `heroku pg:info --app utsdpm`, `heroku releases --app utsdpm --num 2 --json`, `gh api 'repos/airfork/uts-dpm/deployments?per_page=3' --jq 'map({ref,sha,environment,via:.creator.login})'` and `gh api repos/airfork/uts-dpm-frontend/actions/workflows --jq '.workflows[] | [.path,.state] | @tsv'`. Reconfirm live settings separately before any authorized release.

## Cutover decision rules

These steps describe the evidence needed to lift the hold. They are conditional on separate authorization.

1. Confirm the blockers above have owners and recorded results. Freeze both builds and prior artifacts, verify the schema checksums, arrange coverage and notify users. Pause incoming work and scheduled jobs together. Drain in-flight mutations and mail, reconcile uncertain outcomes and establish a restore point. Prove it in another database.
2. With admission closed, reconcile before and after the migration. Check identities, relationships, outcomes, pending scope, balances, sequences, occupied days and silent mail. Start the API with workers held. Verify reads and stale client rejection, then stage the matching web build. Check role access, links, cached tabs and mail configuration. Reopen only on explicit agreement. Monitor the first transactions, receipts and deliveries.
3. **Stop immediately** on an unexpected balance, missing or duplicate record, access mismatch, unreconciled receipt, unexpected delivery, changed batch date, insufficient headroom, failed restore or a control that cannot hold traffic.
4. **Before any accepted work**, keep traffic and workers closed. If migration is uncommitted, roll back the transaction and verify the previous schema. After commit restore the verified point into a separate empty database and compare again. Route the previous pair only to a verified compatible database. Check reads before resuming.
5. **After any accepted work**, close admission and drain again. Preserve the current database, receipts, job state and delivery attempts. Reconcile forward unless a lossless reverse migration has been proved. Never overlay an old dump on accepted work or replay ambiguous mail. Keep compatibility structures until a separate retirement decision.
