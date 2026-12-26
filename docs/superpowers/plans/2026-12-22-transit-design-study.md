# UTS interactive design study

> **Archived study log.** These entries describe prototype revisions and earlier choices. Use the [product brief](../../PRODUCT.md), [workflow specification](../../WORKFLOWS.md), [design system](../../DESIGN.md) and [implementation handoff](../../HANDOFF.md) for current decisions. The [independent critique](../../reviews/2026-12-25-uts-dpm/README.md) is complete. Preserve the original file names below for evidence replay.

## Connected prototype

### Design system · December 25

Use the [redesign guide](../../DESIGN.md), [product brief](../../PRODUCT.md) and [working examples](../../design-system/index.html). The old root reference is historical. This is a design handoff. No application migration or full-product critique has taken place in this step.

The interactive guide reads shared CSS tokens for light and dark themes. It demonstrates selected controls and states, with a native date input and simulated outcomes. Keep the connected calendar, full batch actions, account continuity and detailed recovery behavior from the applicable studies below. The short balance email and setup/reset links take precedence over earlier copy. The latest decision on approvals is pending only.

Run `node docs/design-system/check.cjs` with Playwright available. The checked Orca copy is `uts-system-81df.html`. Chromium passed nine widths in two themes, control sizes, contrast pairs, keyboard lookup, draft undo, list behavior, approval changes, missing receipt and reset. The next design step is an independent whole-product critique covering the connected workflows against this guide.

### Transactional emails · December 25

Open `uts-mail-96c2.html` in this chat’s Orca scratch folder. This design study starts on Balance. All four actions open local examples with fictional data. Use Fill sample login or Fill sample passwords. The scenario selector, theme and plain-text switches belong to the preview. Keep the earlier Excel study for the full admin demo. The proposed link flows here supersede earlier temporary-password designs.

* Use one narrow, single-column layout with a text UTS DPM masthead, navy, a thin orange rule, one action and a contact line. Supply HTML and plain text. Subject and preheader omit the DPM type and points. Clients can still extract body snippets. Keep notes in the signed-in app.
* Notify only after commit of a visible approval. Show the recorded point change after overrides, DPM date and block when present. Carry a record ID through sign-in. Verify the signed-in owner and visibility on the server and gracefully handle a record that’s hidden or outside the six-month window. Never open another driver’s record. Main currently schedules mail before final disposition and lacks the deep link and point change.
* Keep the balance email short in HTML and plain text. Show the balance (including zero), Eastern timestamp, View recent DPMs link and contact. Capture the amount and timestamp together. Keep the explanation of older records and adjustments behind the balance info button in My DPMs, collapsed on arrival. Use the manager’s name when available and a UTS administrator otherwise. Handle absent managers before constructing either email.
* Welcome makes sign-in optional. Replace temporary passwords with single-use setup and reset links. Keep the existing password until a successful save, then return to sign-in. A visit alone doesn’t consume the link. The preview uses seven days for setup and one hour for reset as examples. Support new setup invitations for people who skipped setup, expired or used links, and returning to the intended DPM. Update the admin send actions and authentication contract together. Main still changes the password immediately and emails it.

Checked backend main `cd40d56` and frontend main `18f1389` with independent review. In scratch, `node verify-mail-96c2.cjs` passed in Chromium at 320, 390, 720 and 1280px in both themes for HTML and plain text, with click-through tests at 390px. `node ~/.agents/skills/impeccable/scripts/detect.mjs --json uts-mail-96c2.html` returned no findings. No production code changed or emails sent. Verify real multipart delivery, authorization, link lifecycle, wrapping and dark-mode rendering in native mail clients during implementation.

### Excel formatting · December 25

The latest connected study is `uts-excel-3da9.html` in this chat's Orca scratch folder. Use Download Excel on either report. The workbook generator now uses a navy #232D4B header, a narrow orange #E57200 underline and alternating white and #EFF4FA rows. Keep row 1 filterable and frozen, numeric points signed and centered, and the original column order. Freeze both driver name columns on DPMs, size columns for their content and wrap notes with extra height as needed. Keep each export a single table with no banner or summary rows.

In scratch, `node verify-excel-3da9.cjs` and `uv run --no-project --with openpyxl python verify-excel-3da9.py` passed. Compared all cells in seven synthetic files to the preceding version and checked filters, panes, colors and numeric formats. Rendered both default exports with `node style-exports.mjs after` using the bundled spreadsheet runtime. No live Excel or production backend changes. Replicate this formatting in the server generator at implementation.

### Exports · December 25

Open `uts-exports-79be.html` in this chat's Orca scratch folder. It starts on Exports as an admin and includes the fresh recovery study. This section supersedes the original export mock. No application or database changes.

* Default to **Created date** to keep the meaning of existing reports. Offer **Service date** for shifts worked during the selected period. Show both side by side, sort by the chosen date and include that choice in the filename. The late entry for Marcus Reed is in the default 30-day creation window but outside the service window.
* Use today and the previous 29 Eastern calendar days. Include both endpoints, allow a single bound, and require an explicit All dates choice to clear both. For creation timestamps use an inclusive start and an exclusive next-day boundary in America/New_York. Avoid the main query's strict-after midnight gap. Preserve selections across downloads, tab switches, retries and same-account timeouts.
* Show the full scoped count and the first five rows. The Excel download includes all matching rows. The disclosure lists all columns in workbook order. User balances are a current snapshot with no date controls. Managers get assigned drivers only. Admins and analysts get the full scope. Drivers and supervisors have no Exports entry.
* Preserve the 13 DPM and four user headers and sheet names from backend main. Keep leading-zero times and recorded DPM points even on pending and denied rows. The demo makes points numeric, uses Unassigned for missing managers and maps legacy status text to shorter preview labels. No added email, role or employment columns. Main uses text cells. Verify numeric compatibility with existing workbook consumers before shipping.
* Frontend main `18f1389` and backend main `cd40d56` were checked independently. Main filters by creation time and returns a workbook. Production needs a service-date option, a server-scoped count and sample, and a consistent snapshot for the file. Recheck access at download, reject stale scope, discard outdated responses, and never fetch a whole workforce dataset just to show five rows.

In scratch, `node verify-exports-79be.cjs` passed at 11 widths from 320 to 1280px in both themes with role, range, recovery and file checks. `uv run --no-project --with openpyxl python verify-export-files-79be.py` verified seven synthetic workbooks. `node ~/.agents/skills/impeccable/scripts/detect.mjs --json uts-exports-79be.html` returned no static findings. The browser test allows downloads in its iframe. Orca may restrict them. Sample files include `sample-created.xlsx`, `sample-service.xlsx` and `sample-balances.xlsx`.

### Fresh recovery design · December 25

Use `uts-verified-actions-e4f7.html` in this chat's Orca scratch folder. It supersedes the split point save, manual retry and skipped-shift flow below. Frontend and backend changes are both in scope for the eventual implementation. This round changes the interactive study only.

Start from the two remote main branches, verified at frontend `18f1389` and backend `cd40d56`. Keep unmerged work out of the baseline. Older branches, worktrees and existing data remain intact. Build each behavior across the UI, API and persistence together. No decision to replace the frameworks, change authorization or migrate production data is implied.

**How the interaction changes**

* AutoGen opens on 20 shifts. Match the two possible Alex Kims by email before submitting. Change the choice in place. Refresh clears the choice. The schedule-change example requires a fresh review and shows the changed start time on block 11. No second manual DPM is needed.
* A failed approval keeps the manager's edited value locally. Only a successful decision writes the value and changes the balance. A denial discards the proposed adjustment. A conflict reloads the current decision.
* A definite rejection restores editing. A missing receipt leaves the draft locked. Retry sends the identical request with the same identifier, even through a same-account timeout in this tab. A different account cannot see that draft.

**Proposed API behavior and implementation checks**

1. Manual creation. Retain the ID from the existing driver lookup through edit, selection and submission. Clear it whenever the name is typed over. Resolve by ID on the server and recheck eligibility. Return a distinguishing label only to authorized users who need it. The study uses fictional email addresses. Keep the general names endpoint free of a new directory of email addresses.
2. Submission receipts. Give each logical send an immutable client-generated UUID. Enforce uniqueness by authenticated account ID and UUID and commit the receipt with the DPM. Require the same normalized payload on replay. Reject conflicting reuse. Return the original receipt on a duplicate and scope status lookup to its original owner, independent of mutable email or reassigned creator. A missing receipt alone cannot prove a failed write. Check concurrent retries, late success, role loss, sign-out and account deletion. Preserve structured errors through Angular's error handler.
3. Decisions. Require an expected revision and a pending record. Recheck manager scope. Save the final points and decision in one transaction, update the driver's balance once and queue notification after commit. Coordinate writes to both the DPM and driver, including history corrections, resets and bulk changes. Apply the difference between the old and new counted points. Test competing reviewers on one DPM and two DPMs for one driver. Remove the queue row only on confirmation. If confirmation is lost, reconcile before claiming failure.
4. AutoGen. Bind each choice to an authorized, server-issued preview, service date and shift within that snapshot. Check the source shifts, type mappings and selected drivers again before committing. Reject changes and indistinguishable duplicate rows for fresh review. Route unmatched shifts to source or roster correction. Never silently omit them. Persist one complete batch and its receipt per America/New_York service day in a single transaction. Serve the committed snapshot after restart. Check midnight rollover, concurrent submissions, lookup failures and rollback on a failed write.
5. Database readiness. Verify a clean PostgreSQL bootstrap and an upgrade from a populated main schema. The current init script orders DPMs before dependencies and repeats the group script. The user DPM type column lacks a foreign key reference in its declaration. Inspect existing duplicate service dates before adding a unique constraint. Preserve historical data and flag conflicts for review.

An independent design review checked the two main refs. In scratch, `node verify-verified-actions.cjs` passed 13 demo scenarios at 320, 390, 720 and 1280px in light and dark themes, plus targeted interaction tests. `node ~/.agents/skills/impeccable/scripts/detect.mjs --json uts-verified-actions-e4f7.html` returned no static findings. These checks exercise the simulation. They do not verify real database concurrency, delivery, or authorization.

### Errors and recovery

The current Orca scratch prototype is `uts-recovery-5db8.html`. The scenario selector resets fictional data. It opens on a failed approval after an adjusted point value was saved. The DPM stays pending with its saved value and the driver's balance stays unchanged. Retry applies the points once. A decision by another reviewer removes the stale action and explains the outcome. Loading, unavailable, empty and filtered lists have distinct states.

Keep a confirmed failed send editable. For a lost confirmation, prevent resending while the outcome is unknown, including after a timeout. Check status returns either a receipt, the editable draft, or another opportunity to check. Only the original account can resume that check. Duplicate names reveal email in the picker and during review. AutoGen shows 19 submitted shifts and one skipped shift that opens separately in New DPM. Access denied and missing pages lead to My DPMs.

These are simulations in the open page. Production currently removes approval rows on a timer, looks up submitted drivers by name and lacks a reliable per-submission lookup and per-shift result. Use the confirmed decision to update the queue. Prefer saving the adjusted points and approval together. Confirm the API supports a stable submission ID with duplicate prevention, a permitted driver identifier and per-shift results before implementing those paths. No production changes.

In scratch, `node verify-recovery.cjs` passed in a sandboxed Chromium frame, including interaction checks and all 12 scenarios at 320, 390, 720 and 1280px in light and dark themes. `node ~/.agents/skills/impeccable/scripts/detect.mjs --json uts-recovery-5db8.html` reported no static findings.

### Return after a session timeout

The current `uts-resume-c31a.html` opens an admin's fictional draft. Select Expire session → Fill sample login → Sign in. The same account and role return to the interrupted view, including through a required password change. The sign-in screen does not show the draft or name the record. Failed attempts keep the return available. Explicit sign-out, a different signed-in identity, or an ineligible role clears it. A fresh sign-in uses the role's default page.

This demo keeps work in the open page only. Reloading or closing it loses unsaved work. No account details or draft contents are added to a URL or persistent browser storage. Resume preserves the selected record, list position, filters, unsent DPM, point edits, user form, staged type changes and export range. It clears confirmations and lets pending submissions finish once. The design review flagged interrupted sends, identity changes during password setup, and re-rendering page selections. Production integration should recheck current access and record state, and distinguish a completed submission from one with an unknown outcome. No live authentication or Angular changes were made.

In scratch, `node verify-resume.cjs uts-resume-c31a.html` passed in sandboxed desktop and mobile frames, including two managers with different identities. `node verify-resume-signin.cjs uts-resume-c31a.html` covered fresh login destinations and form controls. `node ~/.agents/skills/impeccable/scripts/detect.mjs --json uts-resume-c31a.html` returned no findings. This replaces the earlier draft-clearing behavior on timeout.

### Embedded sign-in correction

Use `uts-sign-in-4bf8.html` in Orca scratch for the current account study. The earlier account test used an unrestricted iframe. Chromium reproduced a blocked Sign in click on `uts-sign-in-72c9.html` in an iframe with scripts enabled and native form submission disabled. Local click and Enter handlers now drive the demo directly, including required password change, manual DPM entry, the user editor and DPM type editing. No changes to Angular, live authentication or frame permissions.

Run `node verify-sandbox-signin.cjs uts-sign-in-4bf8.html` and `node verify-account-4bf8.cjs` in scratch. The first exercises all five destinations in a sandboxed frame. The second covers the earlier standalone and embedded account scenarios.

### Sign-in and account navigation

Open `uts-sign-in-72c9.html` in the originating Orca scratch folder. The sign-in screen starts with a fictional driver. The footer fills sample accounts before sign-in and switches preview identities afterward. Temporary password opens the required change step. The demo accepts a fixed sample password and never saves a replacement. Use Fill sample login after sign-out. The bus illustration is a small interpretation of 25331 confined to sign-in. No real credentials, service requests or production authentication changes.

The proposed landing pages are My DPMs for drivers, New DPM for supervisors, Approvals for managers and admins, and Exports for analysts. Angular currently navigates everyone to home after login. The account disclosure contains identity, My DPMs for staff and Sign out. Full names in the study come from fictional staff records. The current Angular session model exposes username and role for display. Verify the display name source before implementation.

Required changes follow an admin reset or new account creation. A reset survives leaving the change screen. The existing backend at cd40d56 only accepts a password change when required. Forgot your password explains how to request an admin reset. Signing out or switching demo roles checks unsaved edits, including off-screen drafts. Demo controls → Expire session clears drafts and returns to sign-in. The Analyst preview uses the existing route list and export scope. The account plan review identified cross-session draft handling, required password state and Analyst access as areas to test.

In scratch, `node verify-account.cjs` passed at 320, 390, 720 and 1280px plus a 940px workflow check and an embedded frame. Coverage includes role navigation, failed sign-in, admin reset, required change errors, keyboard interaction, sign-out, timeout and delayed manual and batch submissions. `node ~/.agents/skills/impeccable/scripts/detect.mjs --json uts-sign-in-72c9.html` returned no findings. The prototype simulates identity changes and does not test real authorization.

### Administrative actions

Open `uts-admin-actions-b73c.html` in the originating Orca scratch folder. Admin → Point balances separates bulk jobs from search and filters. Review emails covers all 27 example accounts. Review reset covers all 22 part-time users, including 15 with zero points. Type RESET to simulate changing seven balances and hiding 29 approved DPMs. Admin history retains those DPMs. Pending DPMs and full-time accounts are unaffected. The counts update with the fictional data. Reload to restore the example.

In Users, open a profile and select the ellipsis beside the pencil. The menu covers a balance email, password reset and deletion. Deletion requires the account email and is unavailable on the signed-in admin's profile. The confirmation lists records removed, reports transferred and authorship reassigned. The demo switches to a remaining example user when a preview identity is deleted. Use Demo controls to simulate a request failing before submission. No requests leave this prototype.

An independent review checked the action scope against backend origin/main at cd40d56. UserService and the two repositories establish the reset and deletion behavior. Resetting a password immediately replaces it and requests a temporary password email. The bulk email method iterates all accounts and assumes each has a manager. Confirm handling of unassigned users and partial sends before integration. The current action endpoints return neither impact previews nor delivery receipts. Production will need a reliable source for these counts and must recheck scope before committing changes.

In scratch, `node verify-admin-actions.cjs` passed at 320, 390, 720 and 1280px, with additional dark mode, failure recovery, destructive action, cross-screen and embedded frame checks. `node ~/.agents/skills/impeccable/scripts/detect.mjs --json uts-admin-actions-b73c.html` returned no static findings. No production changes.

### Paged directory and driver history

Open `uts-paged-lists-61c2.html` in the Orca scratch folder. The Users directory starts with 10 of 27 fictional users. Search and filters apply before pagination. Returning from a profile restores the page and focuses the user. The Driver preview pages the signed-in driver's approved records while keeping the six-month calculation independent of the displayed page. Both lists offer 10, 25 and 50 rows above 680px and use 10 on phones. The admin profile retains its own pagination. AutoGen remains a continuous batch.

In scratch, `node verify-paged-lists.cjs` passed at 320, 390, 720, 960 and 1280px and in an embedded frame. `node ~/.agents/skills/impeccable/scripts/detect.mjs --json uts-paged-lists-61c2.html` returned no findings. This supersedes the continuous driver list below for the prototype only.

### User DPM history

Open `uts-user-history-81fa.html` in the same Orca scratch folder. It starts on Avery Lindqvist’s admin profile with 30 fictional DPMs. Admin → DPM types returns to the catalog. Pencil buttons edit the profile and group names. Actions that affect points retain explicit labels.

The profile starts with ten rows per page. Above 680px, the table offers 10, 25 and 50 rows. Narrower layouts stack the metadata. Select a row for notes, shift details and available corrections. The Points column shows applied changes only. The page survives canceling a profile edit or reversing an approval. The prototype pages locally. The Angular user detail page requests each page from the server. The Driver preview retains the continuous six-month list of visible approved DPMs.

In scratch, `node verify-user-history.cjs` passed at 320, 390, 720 and 1280px, including paging, expansion, corrections, editing, empty and short histories, plus a driver preview and embedded frame check. `node ~/.agents/skills/impeccable/scripts/detect.mjs --json uts-user-history-81fa.html` returned no findings. Prototype only.

### Earlier catalog entry point

Open `uts-dpm-types-8ea1.html` from the originating Orca scratch folder named below. It starts in Admin → DPM types. The footer switches among Driver, Supervisor, Manager and Admin. Everything resets on reload. No application code changed.

### DPM management

The new Admin menu contains Users and DPM types. DPM types uses six groups, 30 types and 17 WhenToWork colors from the backend repository’s seed SQL. These are examples, not a live configuration. The earlier records remain fictional. The embedded list scrolls within the chat. In a standalone browser the page scrolls.

Select a row to edit the type, group, position, points or WhenToWork color. Edit group changes group names and positions. Changes are staged until Review changes → Save changes. Removal is reversible before saving. The review shows affected types and changes to future AutoGen mappings. Demo controls can simulate a failed save. New DPM revalidates a selected type after saving and preserves the other draft fields. Submitted records retain their values.

An independent design review identified two integration concerns. The backend replaces the full ordered list and deactivates omitted items. It also matches existing types by name and points across groups. The prototype blocks identical name and point pairs across groups as a precaution, while allowing Custom at different values. The backend DTO declares a −50 to +50 range, while the Angular form allows −100 to +100. Resolve the mismatch before implementation. Colors are exclusive. New groups need at least one type before save. Production concurrency and save behavior were not tested.

In scratch, `node verify-types.cjs` covered type and group edits, sorting, validation, undo, discarding edits, simulated save failure and retry, admin navigation, eight widths, embedded scrolling, stale selections, and AutoGen changes. `node verify-types-batch.cjs` verified 20-entry AutoGen across nine viewport cases. `node ~/.agents/skills/impeccable/scripts/detect.mjs --json uts-dpm-types-8ea1.html` returned no static findings.

### Earlier AutoGen study

The earlier `uts-autogen-compact-92dd.html` starts as a supervisor with 20 fictional entries.

AutoGen keeps one continuous batch without pagination or search. Above 640px wide, the table fills the space between its heading and submit action as needed. The header stays in place while the rows scroll. At 1280 × 800 and 720 × 800, 11 full rows fit, up from 7. Phones retain ordinary page scrolling. Run `node verify-autogen-compact.cjs` in scratch to check the nine viewport cases and simulated batch submission. The earlier `uts-my-dpms-53cf.html` uses seven entries and starts on the driver screen. Its verification scripts below target that fixture.

### My DPMs and AutoGen

- The current frontend loads `HomeDpmDto[]` from `/dpms/current`. In backend `origin/main` at `cd40d56`, `UserDpmService.getCurrentDpms` and `UserDpmRepository.getCurrentDpms` use the signed-in user, creation date within six months, approved status and visibility. The date in each row is the service date. A newly entered record with an older service date can still appear.
- The mock uses the fictional user's stored balance. The live home response lacks that value. A production balance needs an authoritative value for the signed-in user. Keep the list usable if the balance is unavailable. Never infer the balance from those rows. The example has +4 points overall and +3 from six recent DPMs. Opening Current balance shows the breakdown. Opening a row reveals the shift, location and notes.
- AutoGen shows a preview, refresh, one daily confirmation and a submitted time. Staff correct the schedule in WhenToWork. The preview returns a type and sign only. The service regenerates the batch at submit and returns no per-row results. After a lost confirmation, check status before allowing another submission. The sample simulates a successful submission with a dropped response. Reliable per-row reporting and guarantees against concurrent submissions require separate backend work.
- In the scratch folder run `node verify-my-dpms.cjs`, then `uv run --no-project --with openpyxl python verify-my-dpms-workbooks.py`. Chromium passed the driver, staff, approval, denial, reversal, error, and batch cases. My DPMs was checked at 12 widths from 320 to 1280 pixels. Both workbook previews matched the downloaded cells. `node ~/.agents/skills/impeccable/scripts/detect.mjs --json uts-my-dpms-53cf.html` reported no static findings. No live API, staff or authorization tests were performed.

### Entry, approvals and administration

The [independent critique](../../../.impeccable/critique/2026-12-22T20-06-07Z__uts-entry-6d3a-html.md) covers the earlier entry study, `uts-entry-6d3a.html`. The 26/40 score applies only to that study. Keep the compact design. Mark examples as examples, accept pasted times, preserve the suggested score and show the exact change before approval.

- Approvals contains only pending DPMs. The count is plain text. An unchanged approval advances immediately. Adjustments and denials require confirmation. There is no Reviewed tab or shortcut. The current records identify the submitter and do not capture reviewer or decision time.
- Users opens an individual record with a balance and expandable DPMs. Admins can deny a pending DPM or reverse an approval after seeing the balance change. Reversal hides the record from the driver and keeps it out of Approvals. Denied and hidden entries are read-only. The label “Reverse approval” clarifies the existing Deny action on an approved record.
- Users supports finding, adding and editing staff. The form warns before a full-time change resets the balance. Unsaved edits require a decision before leaving. Account deletion and password administration are outside this study.
- Exports previews the same rows used to generate two real XLSX downloads with fictional data. Dates are inclusive. Manager views are restricted to assigned drivers in this demonstration. Actual export permissions, supported ranges and workbook columns need confirmation before implementation.

The demo combines a points edit and approval into one action. The current service sends separate requests. Design for partial failure before integrating. Individual import exceptions and disambiguation of duplicate names still require product decisions. Login and account flows remain to be designed.

## Earlier design direction

Use a plain **UTS DPM** title. This unofficial tool should retain a navy and orange palette while avoiding the Rotunda, institutional marks and “UVA Transit” branding. The slanted lettering and speed stripes were rejected. If a later easter egg uses buses, vary the vehicle model or silhouette. Paint changes alone miss the idea.

The revised study is `uts-entry-6d3a.html` in the same chat scratch folder. Run `node verify-entry.cjs` there. The critique target was its predecessor, `uts-dpm-controls-e92b.html`. Keep the field labels, searchable choices, calendar and fixed-height notes. The driver, block, location and times use the existing app’s placeholders. Examples must leave the underlying fields empty. Omit the type tag icon and the notes disclaimer. Removing that text has no effect on who can see notes. The production app has not been modified.

**Goal**
Test one supervisor-to-manager handoff with synthetic records before proposing any production changes. See the December 22 critique in `.impeccable/critique` for rationale.

**Scope**
One self-contained HTML study in Orca chat scratch, `transit-dpm-desk-c17a.html`. No API, credentials, user data or persistence. The linked browser check `verify-dpm.cjs` uses Playwright and synthetic inputs. No changes to Angular. An independent review found no blockers and flagged ambiguous names, send recovery, and background focus.

- [x] Verify the empty form, required driver and type choices, exact-name replacement without selection, duplicate names, error recovery and undo after clearing. Preserve leading zeros and allow overnight entries.
- [x] Exercise the AutoGen batch and manual draft independently. Send with a simulated failure, retry, and switch views during submission. Confirm one record and preserve keyboard focus.
- [x] Check manager review, point edits, decisions and the separation between a pending submission and approval.
- [x] Inspect desktop and phone renders in light and dark, verify keyboard selection, run `node verify-dpm.cjs` in scratch and check the final repository status.

This is a design study. A future integration must check driver identity support on the server, current role rules, point values, and actual WhenToWork inputs. Do not infer support for synthetic features from this demonstration.

## Review outcome

The Chromium walkthrough passed with keyboard and simulated touch, including recovery from an unavailable type list, an overnight block and a failed send. Screenshots at 375, 720 and 1280 CSS pixels informed the final layout. Impeccable's static detector reported no findings on the final file. No production usability or backend testing was performed.

The prototype and verification script live in the originating chat scratch folder `4a8c205460bcd954d4607cbc571f4ed4`, outside the application. The script uses this machine’s Playwright installation. Refreshing the page discards demo data. A repeated name blocks submission in this study until the service can distinguish drivers.
