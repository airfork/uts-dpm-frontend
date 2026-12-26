# Release preparation implementation plan

**Goal** Reduce the [release hold](../../release/milestone-7.md) through verified controls, a read-only preflight and an operator handoff. Stop before any hosted change. Use independent reviewers and subagent-driven development.

**Architecture** Spring Boot startup control plus external operator holds, PostgreSQL metadata and aggregate-only checks, branch-local GitHub Actions changes. Use Node 22, Java 21, Docker, Python 3 and the existing test harness. Work on the two redesign branches only. No live backup, individual data, credentials, provider calls, external notifications, service change, PR, merge or deployment.

### 1 · Database

- [x] B docs/rehearsal/preflight.sql and preflight-test.py. Start with a broken legacy fixture. Require a single bounded repeatable read, read-only transaction, no schema changes or row values, with stop-on-error. Compare schema shape and constraints with the legacy drill, check migration prerequisites including ambiguous days, references, label and role integrity, extensions and storage. Exercise a populated compatible schema and intentional drift on PG17. Use only aggregate results and schema metadata from the existing authorized Heroku CLI connection if available. No live migration, restore, dry run, or copying records. Hold on uncertainty.
- [x] Reproduce relevant differences synthetically and report implications. Preserve M7 SQL checksums. Do not automatically repair production data.

### 2 · Paused startup

- [x] B src/main/kotlin/com/tunjicus/utsdpm/configs/ReleaseConfig.kt and UtsDpmBackendApplication.kt, paired integration tests under src/test/kotlin/com/tunjicus/utsdpm/paired. Start with an integration test showing the current service admits requests and registers scheduled workers. For production require an explicit release switch at startup to open, otherwise return 503 without dispatch on all HTTP and suppress all schedules. Use one decision for both. Fail closed on invalid settings and profile mistakes. Retain normal isolated paired and local use. No remote toggle or new public endpoint. Prove closed startup, no dispatch of queued mail, and open behavior on isolated restart. Verify the packaged artifact with ./mvnw -Dkotlin.compiler.daemon=false clean verify and rerun optimized paired checks.
- [x] B docs/rehearsal/README.md. Explain the limits of restart-only gating. External pause, full drain, zero old processes, no overlapping rollout and accounting for legacy async work remain mandatory. Never claim a hosted drain proof.

### 3 · Prevent accidental publication

- [x] F .github/workflows/firebase-hosting-merge.yml and firebase-hosting-pull-request.yml. Check trigger behavior before and after. Remove automatic live and preview publication on these branches from the proposed source, retain ordinary CI. Prefer removing the two publishers to adding any new deployment mechanism. Verify with git grep and check current workflow state on remote main. Do not touch GitHub settings. Existing main remains a release risk until independently frozen.

### 4 · Evidence and decision

- [x] Check read-only service metadata, prior artifacts and backup availability using supported tools only. Retry native Excel on synthetic files if possible. Continue independent local verification while blocked on native tools. No changes to external systems. Keep data and screenshots out of git.
- [x] F docs/release/preparation.md and docs/superpowers/plans/redesign-progress.md. Pin the revised candidates, record commands and outcomes, recovery and interruption rules, staffing and support checklist, draft user notice, remaining gates and independent review results. Keep HOLD until evidence and approval. Run git diff --check, verify no publisher on redesign and no PR before pushing redesign only.

## Independent review corrections and amendments

- The live check requires explicit scope confirmation. Use the same aggregate-only SQL locally first. Return aggregate counts of finite Eastern days and duplicates only. Check ordered catalog JSON with guarded parsing, serial defaults, sequence capacity, usable roles, canonical duplicates, assignments and historical references. Treat unknown shape or missing tables as a stop. Never call the installer against live data.
- Only an exact production profile with a deliberate open setting can release production. Isolate development and test profiles. Exercise actual prod-profile fresh starts on one disposable database with fake delivery. Avoid paired restart's manual drain. Smoke the closed packaged artifact separately if feasible.
- A binary hold replaces the proposed hosted read smoke while closed. Verify authorized reads on a separate isolated copy. While held verify 503 and no scheduled activity. Opening allows immediate worker effects even before user admission. Treat opening as the forward-reconciliation boundary. Verify the existing app has stopped and scope old in-flight mail separately.
- Move build stats and gallery checks into ordinary CI before artifact upload. Update the frontend README. Keep a backend commit local unless automatic deploy settings are confirmed safe for this branch. Do not assume removal of source triggers affects existing workflows, previews or prior runs.
- Approved scope for the read-only release check covers schema metadata, counts and sizes only. The independently reviewed amendment for B docs/rehearsal/observed.py uses an isolated fixture with an extra archive, a renamed type sequence and no event-to-type foreign key. Prove preservation across rollback, commit and separate restore. Check a synthetic orphan prevents FK validation and test the correction on a separate clean copy. Keep the pinned installer unchanged.

## Outcome

[Release remains on hold](../../release/preparation.md). Independent specification and code quality reviews covered the startup controls, preflight and publishing changes. Corrections included verifying exact reservations, marker IDs and timestamps, preserving CI checks before upload and excluding local build metadata. The approved live checks were strictly read-only. One extra low-risk, isolated workbook measurement used only disposable test infrastructure and did not change the product or require another planning review. No hosting settings changed. The backend commit remains local pending confirmation of the deploy branch.
