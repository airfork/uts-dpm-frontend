# UTS DPM · Implementation handoff

**December 25, 2026 · Design consolidation complete · [Implementation underway](superpowers/plans/redesign-progress.md)**

Read [Product](PRODUCT.md), [Workflows](WORKFLOWS.md) and [Design](DESIGN.md) together. This is the bridge from decisions to verification. The [independent critique](reviews/2026-12-25-uts-dpm/README.md) explains the evidence behind each change. Its 27/40 score belongs to the reviewed prototypes. No new score, staff study, delivery test or production migration is implied.

Start with the [cross-repository implementation plan](superpowers/plans/2026-12-25-redesign-implementation.md). It links the first two work packages, defines the first connected demonstration and separates implementation from release.

## Baseline and boundaries

| Layer | Retain | Change during implementation |
| --- | --- | --- |
| Frontend main `18f1389` | Angular 21, TypeScript, CDK, Router, Reactive Forms, Tailwind 4, Firebase Hosting | Replace legacy visual rules with the [tokens](design-system/system.css) and Source Sans 3. Reuse existing components selectively. |
| Backend main `35e9444` | Kotlin, Spring Boot, PostgreSQL, Heroku | Extend the services and stored history for stable identity, outcomes, access, previews and receipts. The difference from the study’s `cd40d56` is bootstrap and supporting files, with no change under `src`. |
| Existing studies | Visual comparisons, sample content, failure reproductions | Treat only the consolidated rules as current. Keep simulated role switches, sample data and prototype scripts out of the app. |

Recheck both main heads when implementation starts. Do not base work on unrelated branches. The old [architecture overview](ARCHITECTURE.md) describes an earlier application. Do not replace either framework, introduce a parallel component library or require another logging service.

## Dependencies

1. **Agree the contracts before building shared interactions.** Work through the first five [acceptance scenarios](#acceptance-scenarios) with fictional data. Pin the request and response states, authorization boundaries, examples of balance arithmetic and handling of historical records. Keep the approved policies in [Workflows](WORKFLOWS.md).
2. **Build the Angular foundations.** Theme and type → buttons and fields → searchable choices, calendar and time → dialogs, notices and recovery → responsive lists → navigation and account shell. Use a development-only gallery with real components, loading, failure, stale and uncertain examples. No gallery code in the production bundle.
3. **Deliver complete workflows across both applications.** Prioritize the manual submission → review → My DPMs → notification path, including session return. Use the same identity and receipt rules for AutoGen, the same balance rules in admin corrections, and the same scope in exports and My Drivers. Introduce revised mail actions alongside their service support. Keep optional measurement separate.
4. **Rehearse compatibility and release.** Use a clean PostgreSQL bootstrap and an isolated populated upgrade fixture. Exercise the same acceptance cases against the actual services, screens and generated artifacts. Verify rollback and storage headroom before deployment. This document authorizes no production changes.

## Service contracts

The following are externally observable requirements. Endpoint names and schema layout can be decided in implementation planning.

| Boundary | Required information and guarantees |
| --- | --- |
| Account and lookup | Stable account ID, authorized distinguishing label, role, assignment, current eligibility and scope. Enforce access on the server at read and commit. Clear the chosen ID on label edit. |
| Entry and recovery | Request ID, authenticated owner, frozen event, status and durable result. Distinguish pending processing, committed, final rejection and unknown. A later arrival cannot undo a terminal rejection. Preserve structured field errors. |
| Decisions and corrections | Original suggestion when known, stored amount, actual balance, before/after, revisions, reviewer, actor, time, reason and immutable outcome. Compare revisions and write exactly once with the balance. Coordinate concurrent changes on the same account. |
| History and navigation | Entry and shift dates, record identity, visibility, source, attribution, server cutoff, independent balance response and a route to the correct page. Stable order and focus when lists shrink or reflow. |
| AutoGen | Authorized preview tied to Eastern day, source company and shift IDs, linked employee IDs, catalog revision, reviewed assignments and shift contents. Persist one complete batch and its receipt. Check for pre-existing or conflicting days before enforcing uniqueness. |
| Admin jobs | Review the exact account and record membership, verify the same scope at commit, retain the outcome. Keep profile edits independent from corrections. Persist recipient-specific states for mail. |
| Reports | Authorized snapshot, scope, date basis, interpreted bounds, count, sample and matching workbook. Ensure download cannot race a role or assignment change. |
| Account access and notices | Single-use setup and reset links, address revision, private return intent, legacy transition and post-commit notifications. Use an isolated mail sink during testing. |

**Migration cautions.** Keep original identifiers, dates, signed values and flags. Check duplicate service dates, catalog collisions, unlinked employees, missing manager references and out-of-range amounts before enforcing constraints. Do not convert ambiguous legacy flags into invented denials or reversals. Do not substitute the deleting administrator for a missing author. Existing data may already have lost attribution. Preserve observable facts, label uncertainty and record explicit facts going forward. Verify count and balance reconciliation on the upgrade fixture, including retries and rollback.

## Acceptance scenarios

These are test specifications, not passing test results. The first five connect the original high-priority findings. Exercise them before freezing contracts, then repeat with integrated software. Use fictional identities and a controlled Eastern clock.

### 1. A decision remains attached to its record

Open **Deny** on a −1 record at +4 while another send completes. Hold Enter, release it, and allow an arrival. No other action replaces the target. Cancel keeps a local edit. Race two reviewers. Only one decision commits and the second sees the outcome. An unchanged approval gives +3 once. A denial leaves +4. Run two different DPMs for the same person and require fresh impact review after the first commit. Check the same safeguards on admin reversal. In a shrinking filtered queue, visit every remaining record once.

### 2. A balance survives administrative changes

Use separate starting fixtures.

| Setup | Action | Expected result |
| --- | --- | --- |
| +4, a counted +2 and one pending −1 | Convert to full-time, then reverse the +2 | Conversion yields 0, closes the pending item administratively and keeps approved history. Admin sees 0 → −2 before reversal. One correction notice follows. |
| Part-time +4, a counted +2 and one pending −1 | Reset, then approve the −1 | Balance goes to 0, earlier approved items become hidden and read-only, pending survives. Approval yields −1. An already-zero account can still have items hidden. |
| +4 in a profile editor | Approve +2 elsewhere, then save a name edit | +6 remains. A stale balance adjustment requires new review. |
| Unknown legacy suggestion with a known recorded amount | Review and deny | Preserve recorded points, show unavailable original, apply zero. Do not backfill a suggestion. |

Transfer a subset and then the remaining roster on demotion or deletion. The new reviewer can see the assigned history, the previous reviewer loses assignment-scoped access, and surviving submissions retain the original author. Confirm the admin's broader authority remains while the role is unchanged.

### 3. The right person, draft and link survive interruption

Choose the second of two identically named recipients, type 23:15 and paste 01:30. Cross midnight, submit and lose the response. Reload or expire the session. Wrong-account sign-in discloses nothing. Same-account recovery returns exactly one pending DPM even if the type was renamed. Starting an unrelated send remains possible. A separate same-block event shows a warning, with **Submit anyway** only for a distinct event. An approval email link at 320px opens the intended row beyond page one. Recheck after reflow, reassignment, reversal and cutoff. A nonzero balance with no recent history remains understandable.

Check an approval exactly at the inclusive six-month cutoff and another one second earlier. Both change the balance once. Only the first appears in personal history and receives an event link. The older one explains the cutoff and links to the balance. Verify a once-valid link again after the cutoff advances.

### 4. A daily batch is fully accounted for

Start with an empty feed and then a disabled mapping configuration. Neither consumes the day or leaves a submission receipt. Restore eligible shifts on the same day. Use 20 rows, then a synthetic 120. Include an unpublished row, an unmapped color, a zero value, an overnight shift, an ambiguous account and a note in braces. Check exclusion counts separately from errors. Correct a malformed import at source. Change 0600 to 0630, reassign a shift and remove a mapping during review. Require a useful comparison and new confirmation. Test two submitters, a failed row, restart and Eastern midnight. A failure leaves no partial submissions. A committed pre-midnight retry returns its original receipt. A competing preview cannot claim that its edits won.

### 5. The file matches the reviewed result

Choose Custom after All dates. Leave the From year unfinished. No file is available. Check one-sided dates, inclusive midnight, daylight-saving transitions, late entry, same-name recipients, a stale response and a manager reassignment between preview and download. Verify every header and row against [the export contract](WORKFLOWS.md#exports), including 15 DPM columns, five balance columns, stable IDs, literal notes, numeric amounts, text times, dates, status translation, filenames, panes and filters. Open both files in a native workbook reader.

### Additional release checks

- **Access.** Test every [role](WORKFLOWS.md#access) through navigation, bookmarks and direct requests. Include self-assignment, an Analyst submitting a batch and a Manager opening another roster. System health, if built, remains inaccessible to other admins even through profile or recovery changes.
- **Catalog.** Move a mapped type without changing its mapping. Rename, retire and reorder it. Submit concurrent edits. Check −51, −50, 0, +50, +51, a sign change, an existing outlier and an unavailable balance. Staged changes never mutate saved events.
- **Mail.** Exercise all five templates in HTML and plain text, mobile, desktop and dark mode. Test expired, visited, reused and superseded links, password changes and return destinations. Simulate a job with accepted, failed, unattempted and uncertain recipients. Retry only a proven failure.
- **Accessibility.** Test 320px, 390px, 720px, 844×390 landscape and 1280px or wider, in both themes. Include enlarged text, zoom, forced colors, reduced motion, keyboard-only interaction, touch keyboard and real screen readers. Verify full selected values, focus return, visible dialog scope and scroll position. In the Angular modal confirm the title, scope and actions are announced, with no hidden ancestor or interactive background. A page that fits can still hide a choice.
- **Operations.** Identify a staffed account-recovery contact before launch. If enabling System health, bind the designated owner privately. Measure storage headroom on representative data and test that failure or suspension of optional counters does not interrupt a DPM.

## Review coverage

| Review discussion | Current reference |
| --- | --- |
| 1–3 · Stable decisions, balance policy and interrupted work | [Approvals](WORKFLOWS.md#approvals), [balance rules](WORKFLOWS.md#balances-and-history) and [recovery](WORKFLOWS.md#identity-and-recovery) |
| 4–5 · Daily batch and files | [AutoGen](WORKFLOWS.md#autogen) and [exports](WORKFLOWS.md#exports) |
| 6–9 · Navigation, entry, queue and driver experience | [Access](WORKFLOWS.md#access), [entry](WORKFLOWS.md#entry), [queue](WORKFLOWS.md#approvals) and [personal history](WORKFLOWS.md#balances-and-history) |
| 10–12 · Reassignment, balances and catalog | [Administration](WORKFLOWS.md#administration) |
| 13–14 · Setup, recovery and notifications | [Account access and mail](WORKFLOWS.md#account-access-and-mail) |
| 15–17 · Responsive behavior, architecture and polish | [Design system](DESIGN.md), [dependencies](#dependencies) and [optional refinements](reviews/2026-12-25-uts-dpm/README.md#optional-polish--p3) |
| Production follow-up | [Owner visibility](WORKFLOWS.md#owner-visibility) and [historical interpretation](reviews/2026-12-25-uts-dpm/README.md#historical-check--approval-flags) |

## What can be checked today

Run `node docs/design-system/check.cjs` with Playwright and Chromium available. It checks isolated design examples. The [review evidence](reviews/2026-12-25-uts-dpm/README.md#evidence-and-replay) describes the original prototype replay, including reproducible failures. Neither substitutes for the integrated scenarios above. Keep private prototype paths, operational figures, owner configuration and credentials out of distributed fixtures.
