# UTS DPM · Independent whole-product design review

25 December 2026 · Decision before implementation · Fictional prototype records · Separate read-only aggregate follow-up

> **After the review** · Start with the [workflow specification](../../WORKFLOWS.md), [design rules](../../DESIGN.md) and [handoff checks](../../HANDOFF.md). They supersede earlier proposals in this review. Findings, scores and screenshots describe the tested revisions. Later edits to the guide do not retroactively change that evidence.

**Approve the visual direction. The five priority decisions are documented. Their combined behavior still needs verification.** The product has a recognizable identity, a credible working pace and a much better idea of what a driver or supervisor needs first. I would keep most of what is on screen. I would change what happens when someone acts on it.

The clearest example came from a phone-sized browser. I opened **Confirm denial** while another DPM was finishing submission. That submission completed. The confirmation disappeared and **Approve** moved under the same tap. I tapped there and got an approval receipt. The two screens look individually reasonable. Together they permit the opposite decision.

I reproduced this in the connected prototype only. The expensive mistake would be to build shared controls, queues and write operations without specifying what may change under a person's hand.

| Priority | Settle before building the affected workflow | Evidence that will close it |
|---|---|---|
| 1 | Keep an active decision stable and identifiable | A background update, held Enter and two reviewers cannot change or repeat a decision. |
| 2 | Define what counts toward a balance and who can receive, review or change it | The same worked examples balance after approval, full-time conversion, reset, reversal and reassignment. |
| 3 | Preserve the intended record and the original submission through interruptions | A link opens the right row in view. A pending receipt survives same-account return without blocking unrelated work. |
| 4 | Make the daily batch explain its inclusions, exceptions and changes | A reviewer can account for every relevant shift and see the effect of a mapping edit before committing. |
| 5 | Bind the export to an explicit, valid scope | An incomplete date cannot widen a file. Two people with one name remain distinguishable to authorized analysts. |

[Impeccable scores](#impeccable-critique) · [Must fix](#must-fix-before-implementation) · [During implementation](#should-fix-during-implementation) · [Keep](#deliberately-leave-alone) · [Remaining input](#remaining-operational-input) · [Readiness test](#readiness-test-and-verdict) · [Evidence](#evidence-and-replay)

## Impeccable critique

### Does this look generated?

**No.** It feels like someone spent time at a dispatch desk. The first things a supervisor sees are a person and an event. A driver gets a balance and a list. A manager gets the queue. A familiar form is the right expression of this particular product. The small 25331 bus on sign-in carries more personality than a permanent decorative navigation rail would.

**The biggest opportunity is to make the last line of every task as specific as the first.** The picker knows which Alex Kim. The profile should know too. The email knows which October deduction. The screen after sign-in should show it. The catalog knows a mapping was removed. AutoGen should explain the resulting smaller batch.

### Design health · 27/40 · Acceptable

I ran Impeccable’s product-register critique. A design director assessed the rendered experience independently of a second reviewer who ran the detector and browser overlays. I read the detector results only after the first assessment finished. Seven further independent reviews covered operations, accessibility, navigation, product parity, components, administration and email/Excel. I tested the connected journeys myself and adjudicated against the latest applicable design and both local main branches.

The score rates the **proposed connected experience** using expert judgment. We did not measure task success with staff. Impeccable scores each Nielsen heuristic from 0 (absent or broken) to 4 (excellent). The bands are 0–11 critical, 12–19 poor, 20–27 acceptable, 28–35 good and 36–40 excellent. The independent visual assessment scored 26. I raised consistency from 2 to 3 because the guide and later email work explicitly settle several older discrepancies. I retained the lower prevention and recognition scores because real decisions still rely on memory.

| # | Heuristic | /4 | Judgment |
|---|---|---:|---|
| 1 | Visibility of system status | 3 | Useful pending counts, progress, receipts and retry states. A restored locked form can look inert because the explanation is below it. |
| 2 | Match with the real world | 3 | Blocks, four-digit times and signs feel natural. A service date is easy to mistake for the date governing history. |
| 3 | User control and freedom | 3 | Clear with Undo, staged edits and cancellation work well. An unresolved send can take over the only form. |
| 4 | Consistency and standards | 3 | Common shell, fields and records. The guide resolves older variants. Identity and impact still vary at handoffs. |
| 5 | Error prevention | 2 | Good initial disambiguation and typed destructive checks. A changing action target and a silently widened report outweigh those strengths. |
| 6 | Recognition rather than recall | 2 | Search and disclosure help. Users must remember changed shifts, hidden edits and the person behind a duplicate name. |
| 7 | Flexibility and efficiency | 3 | Keyboard lookup, one-step ordinary approval and one daily batch are fast. Large queues lose the current row. |
| 8 | Aesthetic and minimalist design | 3 | Excellent restraint and readable density. Long selected values, compact-height confirmations and competing accents still weaken hierarchy. |
| 9 | Error recognition and recovery | 3 | Rejection and uncertainty lead to different actions. Changed data during retry still needs a way out. |
| 10 | Help and documentation | 2 | Good balance disclosure and column guide. Missing note audience, support route and explanation of excluded shifts. |
| | **Total** | **27** | **Acceptable. The risk is concentrated in consequential transitions.** |

**Detector results.** The CLI found zero issues in each of `docs/design-system/index.html`, `uts-excel-3da9.html`, `uts-verified-actions-e4f7.html` and `uts-mail-96c2.html`. In five rendered views the browser detector flagged five nodes with seven messages. Fields and Decisions each triggered `single-font` and `flat-type-hierarchy` (system.css lines 39–46, 84–94). Exports and AutoGen each triggered `single-font` (their HTML line 5). AutoGen also triggered `side-tab` on the EB1 warning (verified actions lines 1037, 1619). Balance mail was clear.

I reject the type warnings. A single family and a 27-to-14 scale are appropriate here. The runtime scan counted declared fonts in a local-only browser. A 1.9× size ratio says little about the weight, position and alignment that actually separate these labels. The orange warning stripe is real and redundant beside its icon, heading and tint. Drop it, keep the navigation underline. These scans say nothing about scope, focus retention or safe submission.

### Visual direction worth preserving

At a bright desk, the alignment of Driver and DPM type lets the eye check the two consequential choices together. The five small shift fields form a second pass. Notes then action reads well without an introductory heading. At night, dark blue surfaces leave the amount and action easy to find without turning a negative event into a wall of red.

- **Identity and color.** Keep the plain UTS DPM wordmark, stable #232D4B masthead and narrow #E57200 rule. Keep orange out of small text and reserve the issue color for errors or consequential actions. Keep the minus sign with the amount in every theme. The pale primary button in dark mode is easy to locate. Use the same masthead treatment in mail and the same restrained trim in Excel. No official marks, extra logo, hero, panels of metrics or decorative motion.
- **Type and hierarchy.** Keep Source Sans 3, tabular figures, 27/21px titles, 18px committed choices, 16px controls and 14–15px secondary text at the default root. Signed amounts and names deserve semibold. Give helper copy one job. Left-align task content and right-align comparable amounts. In the connected approval detail the event title looks like a link in blue. Use heading ink if it does nothing.
- **Spacing and structure.** Keep 16px phone gutters, the 8/16/24 spacing rhythm, 46px controls, 52px lookups and taller disclosure rows. They make rapid entry and dense review compatible. The 960px form and 1170px list limits are sensible. Use the list width for the decision workspace so the header, count and queue move together. Let notes and labels grow before compressing the text. Preserve the calm 120ms state change and reduced-motion option.
- **One place to spend visual emphasis.** Keep one clear next action. In a decision, that is the signed action and resulting balance. In a batch, emphasize unresolved exceptions. When a receipt appears over the next record, give the receipt its own compact line headed “Approved” or “Denied” and keep the new person's name visually dominant below it.

Frontend Design’s specificity test favored the shift vocabulary, sign-in silhouette and work-first layouts. UI/UX Pro Max supported scan density, unobscured focus, retained form input and predictable Back behavior. I rejected its generic sidebar, extra metrics and replacement palette. None would help distinguish two shifts.

### Cognitive load and the moments people remember

I used the eight Impeccable checks. Single focus, grouping, hierarchy and sequencing generally pass. Chunking, visible choice count, working memory and progressive disclosure break down in the most demanding flows. **Four weak checks in the hardest cases** warrants attention, especially after interruption. Counting choices alone would give the wrong prescription. Keep the five familiar admin destinations and five related shift inputs. Give the 30-type, six-group catalog and 17 colors plus “No color” search, clear group context and an impact summary. Never ask someone to compare two 20-row previews from memory.

| Walkthrough | Moment of doubt | Better ending |
|---|---|---|
| Alex, frequent manager | Two Custom rows for one driver and block look identical. The previous receipt sits above the next decision. | Show signed suggestions, entry time and a stable reference. Keep the next row visible. |
| Sam, keyboard user | Enter opens a denial with the destructive button focused. A repeat can commit it. | Start on Cancel in a short confirmation. Escape restores the trigger. |
| Jordan, first-time driver after an evening shift | A deduction email leads to a list beginning with a commendation. | Focus and reveal the exact shift, with the current balance clearly separate. |
| Supervisor interrupted by radio traffic | A draft returns intact but disabled. The explanation and retry are below the phone viewport. | Lead with the unresolved status, original event and one safe next action. |

The best emotional moment is “Received for review. No need to resend.” It resolves uncertainty without pretending the driver already received points. The weakest is being asked to trust a changed schedule or decision without being shown the difference. Give those moments the same specificity.

## Must fix before implementation

These are five **P1 major** findings. Resolve the interaction and data rules before freezing the design. The implementation and production tests can follow. I found no P0 failure that universally prevents a primary task in the proposed design. Some demonstrations can get stuck in a specific case. I distinguish those cases from live behavior below.

Evidence shorthand uses **Connected** for `uts-excel-3da9.html`, **Recovery** for `uts-verified-actions-e4f7.html`, **Mail** for `uts-mail-96c2.html` and **Guide** for the repo guide and its offline copy. Frontend paths start under `src/app/`. Backend Kotlin paths start under `src/main/kotlin/com/tunjicus/utsdpm/`. Line numbers refer to the reviewed versions.

### 1 · P1 · Keep the active decision stable

![The same marked point first covers Confirm denial and then Approve. The receipt says approved.](evidence/decision.png)

**Observed in Connected.** At 390×680, select Manager, New DPM, Fill sample DPM, Send. Immediately open Approvals, the first record, then Deny. The unrelated 950ms completion rebuilds the detail. Focus falls to the body. At (342, 453) the target changes from Confirm denial to Approve. A click there approved Avery’s −1 Off route. The window is reproducible. Its frequency in real work is unknown. See lines 1821–25, 1944–2009 and 2820–44. Another path requires no competing request. Two Enter keydowns before keyup on Deny committed a denial as focus moved to Confirm denial. The Guide focuses Cancel.

**Decision.** Keep one-step approval of an unchanged suggestion. Do not add a universal confirmation or bulk approval. Both would make the common case worse. Instead, make this the invariant across Approvals and admin corrections.

1. Keep the selected record, revision, current draft and controls in place. Announce unrelated arrivals separately, for example “3 new DPMs · Show”. If the selected record, balance or authorization changes, withdraw the action and show the new facts. Never replace a confirmation with another live action under the pointer.
2. Use the Guide’s **Approve −1 pt** and **Balance after approval +4 → +3 pts**. Prefer the read-first suggestion and Edit points control over the permanently editable number in Connected. Confirm changes and denial. Repeat person, authorized discriminator when needed, service date, block, suggested and proposed amounts in the confirmation. Include “Your +2 edit will be discarded” on denial when relevant. Cancel preserves the draft. Suppress repeat activation. Escape returns focus.
3. Show pending progress in place. Advance only on a confirmed outcome, keep the receipt separate and reveal the next selected row. Distinguish a lost response from a rejection. Never substitute zero for a missing balance or apply a change against a stale balance. Show the record read-only with Retry when impact cannot be obtained.
4. Keep the entered value local until the decision. Write decision, final amount and balance effect together, once. Record reviewer and time separately from submitter. Queue notification only after a visible approval commits. Reconcile ambiguous outcomes before offering another write.

**Why this is early work.** Main’s `dpms/approvals/approvals.component.ts:111–174` saves edits separately and removes rows on a timer. `dtos/ApprovalDpmDto.kt:6–17` has one amount and no balance or revision. `services/UserDpmService.kt:85–166` checks manager scope but updates points and flags separately and starts mail before the final save. The study already proposes an atomic decision. Add the missing interaction rule for background updates and test both two reviewers on one DPM and two DPMs for the same driver. Impeccable follow-up `harden`.

### 2 · P1 · Make the balance and the person explainable

![Full-time save warns only about the balance. The study reopens at zero with Off route still pending.](evidence/status.png)

**Observed in Connected.** Users → Avery Lindqvist → pencil → Full-time. The old amount stays in a disabled box. Save changes returns “updated” and a filtered directory. Reopening shows 0 pts and Off route EB2 still pending. Reversing the pre-conversion +2 commendation now offers 0 → −2. The review confirmed that balance effect. The pending record should have closed on conversion.

**Main behaves differently.** Compare `services/UserService.kt:50–77,109–129`, `repositories/UserDpmRepository.kt:73–91`, `helpers/MiscHelpers.kt:4–8` and Connected lines 2122–61, 2191–2235.

| Action | What happens today on main | Recommendation |
|---|---|---|
| Part-time to full-time | Zeros the balance, ignores unapproved records with approved=false, leaves approved visibility alone. Former pending records can read as Denied. | Show the exact pending count and effect before save. Preserve history and record an administrative closure separately from a reviewer denial. |
| Bulk part-time reset | Zeros part-time balances and hides approved records, including for people already at zero. Pending work remains. | Retain that scope. Record a dated reset and distinguish its effect from reversal. |
| Reverse approval | Ignoring a previously counted approval can subtract the stored points. | Admin only. Preserve the current balance effect for eligible approvals, including those predating full-time conversion. Show the exact resulting balance before confirmation. Already hidden records remain read-only. |
| Edit profile | Absolute points can travel with a name or email change. | Separate **Adjust balance** from profile maintenance. Show current, change, result and a short reason. Reject stale edits. |

The last row matters even if the UI looks unchanged. An admin opens +4, a manager approves +2, then the admin corrects a name. A payload carrying the old +4 can overwrite +6 (`users/user-form/user-form.component.ts:239–49`). Send only changed profile fields. A zeroing action should show **+4 → 0**, affected records, visibility and pending work together, then give a specific receipt.

**Keep four facts distinct.** Suggested points are the original recommendation. Proposed points are the reviewer's unsaved edit. Recorded points are retained on the DPM. Applied points describe the effect on the balance. Preserve a dated history of approvals, corrections, adjustments and resets. The current balance remains authoritative. For a denied −3, show “Recorded −3 pts · Applied 0 pts” in detail. A missing amount reads “Unavailable”. For an old hidden approval without a known reason say “Hidden” and show the recorded amount. Do not invent a reset, reviewer or reversal from two flags.

**Identity breaks in the same places.** An Alex Kim email survived my keyboard choice, receipt and approval header. It disappeared in the profile, admin denial and adjusted approval prompt. Two Robin Ellis managers produced identical assignment choices. Use a stable account ID everywhere, with the minimum authorized distinguishing label repeated where someone commits. Profile headers should include email and employment status. Keep the distinction visible when the header has scrolled away.

- Main returns IDs with names but the forced-selection Angular control handles strings. Changing A to another exact valid name without selecting it can leave A bound. The backend resolves names again. See `ui/autocomplete/autocomplete.component.ts:72–110`, `dpms/new-dpm/new-dpm.component.ts:46–51,238–47` and `services/UserDpmService.kt:33–59`. Preserve the Guide rule that editing clears the ID. Undo restores both fields and IDs, then rechecks eligibility.
- The study limits recipients to Driver accounts. Main’s name service lists all users (`services/UserService.kt:33–42`). Preserve eligibility for every role.
- Remove Unassigned from the editor. Every account needs an assigned manager or admin, including staff with review permissions. Preserve self-assignment for eligible reviewers. Main’s create path requires a manager by name, a null update leaves the assignment alone, and the bootstrap declares `managerid` non-null (`dtos/CreateUserDto.kt:15`, `services/UserService.kt:71–85`, `db_scripts/scripts/create_users.sql:6`).

**Confirmed deletion behavior.** Deleting Dana Miller warns that 29 other DPMs will name Sam Ortiz as submitter. The resulting statement “Submitted by Sam Ortiz” is misleading. Keep authorized deletion and preserve the original submitter’s name on surviving records. Transfer review responsibility separately. Keep self-delete protection, typed email, exact counts and a review of transferred reports. Impeccable follow-up `clarify` and `harden`.

### 3 · P1 · Return people to the exact work they came for

![An October deduction email leads to a December commendation at the top. Only scrolling reveals the correct expanded record.](evidence/destination.png)

**Observed in Mail.** New DPM → Adjusted points → View this DPM → sample sign-in at 320×640. The correct October 15 Off route −2 record was open, beginning at y=673. Focus was on main. The next Tab went to balance help. Crossing to 844×390 opened a different +2 record. A test that only checks for an expanded row passes the first half of this failure.

This is also a list problem. In the Guide, expand item 12 with 25 per page, then narrow to 390px. Rows 1–10 replace it and focus falls to the body. An admin opening Avery’s row 19 sees the same loss. See Mail lines 3483–3513, Connected lines 2068–73, 2273–85 and `guide.js:423–32,467–74`.

**Decision.** Anchor navigation to an authorized record ID. Resolve the page from that ID after filters, reflow or sign-in. Bring the summary into view, open it and focus it for an explicit link. Preserve a person's reading position on ordinary refresh. If hidden, expired, deleted or inaccessible, explain availability without naming private details and link to the account’s own list. Never substitute the first row as though it were the target. A staff member following a balance link also needs My DPMs before the normal role landing page. Main’s `dtos/HomeDpmDto.kt` lacks a record ID and balance. `auth/auth.guard.ts` and `auth/login/login.component.ts:37–41` route away without this return context.

**Recovery needs a separate place for an unresolved submission.** In Recovery, Lost confirmation → Retry safely → Check status → expire → same-account sign-in → Retry left exactly one EB4 item. Keep that behavior. However, changing the Off-Route type from −2 to −3 while the receipt was unresolved left a disabled field asking for a new choice. Check status and retry could cycle indefinitely. A driver rename also reproduced the loop. The same lock could block an unrelated admin email. See Connected lines 1879–1929, 2704–28 and 3169.

Put “Submission unconfirmed” above the original, read-only event. Show the person, service date, block, type, original points, reference and a usable escalation path. Lock just that send. Permit **Start a different DPM** while keeping the unresolved one reachable. Warn on an apparent repeat. Bind replay to the original account, request identifier and frozen payload. Check for a committed receipt before testing changed eligibility. Allow a replacement only after the service can establish a terminal rejection. Keep unsent notes in the authorized tab. After a reload, recover outstanding receipts from the service without exposing another account’s drafts.

On same-account return, locate edits as well as failures. A manager who leaves Jordan Chen at −5, changes to Exports and times out gets “Unsaved changes restored” with no way to see which row changed. Use “1 edited approval · Return to Jordan Chen” and an Edited marker on that row. Clear confirmations and recheck access. Sign-out or a different account clears private local state. Impeccable follow-up `adapt` and `harden`.

### 4 · P1 · Account for the whole daily batch

![Removing Type G and Type D leaves the Red impact below a scroll boundary. AutoGen then reports no matching shifts.](evidence/mapping.png)

**Observed across Catalog and AutoGen.** At 320×640, removing groups G and D staged seven removals and two mapping losses. The 288px review region held 387px of content. The Red warning was scrollable but completely out of sight, with Save changes fully visible. Saving took the 20-shift preview to zero. “No matching shifts in WhenToWork today” gives no hint the configuration changed. Removing only Gold left four negative entries. Changing Picked Up Block from +1 to −1 to 0 left the connected row visually identical.

**Observed in Recovery.** Resolve EB1 as the second Alex Kim. Submit daily batch removes the matched-person summary. At 1280×800 the row is below the visible group of shifts. The confirmation names neither the driver nor the count. In Schedule changed, block 11 shifts from 0600 to 0630. Refresh removes the warning without marking the difference. An Eastern midnight simulation also allowed a yesterday batch to report submission at 0000.

**Scale check.** I repeated the 20 fictional shifts six times in memory with distinct record IDs and block prefixes. At 390×680 the submit action began about 8,967 CSS pixels down the document. The generic confirmation was over 13 screen heights from the date. This stress case tests layout only. Actual daily UTS volume was not measured. After submission, the 126-item queue showed the detail for item 121 with its row far outside the visible list. The ordinary 20-shift fixture already reproduced the same issue at 21 of 26.

**Decision.** Keep a single continuous daily batch with one confirmation. Keep the full shift and signed amount together. Link directly to exceptions and changes. Keep the entire batch in scope. A reviewer should be able to answer four questions without remembering the original feed.

| Question | What to show |
|---|---|
| What will submit? | Eastern service date, count, numeric change per row and totals by positive, negative and zero. Unavailable is a separate blocking state. Repeat the date and count in **Submit 20 DPMs for Dec 25**. |
| What will not submit? | Separate normal exclusions such as unpublished shifts from missing mappings, an unavailable feed, no eligible shifts and unmatched people. Show counts and a route to the responsible person. No active mappings needs setup guidance. |
| What did I resolve? | Carry “EB1 · Alex Kim · alex.kim2@example.org” into the confirmation. Offer **Neither / can't verify** and a source or roster correction path. Do not require a guess to unlock the batch. |
| What changed? | “Block 11 start changed from 0600 to 0630.” Link to the changed row. Summarize additions, removals and mapping differences. Require fresh review. Explain why a previous choice needs reconfirmation. |

**Challenge the no-disclaimer decision.** A note I entered for a Nov 25 shift appeared verbatim in driver history after approval and in J2 of the analyst download. Main also takes text in braces from a WhenToWork description, including the remainder after an unmatched opening brace, and copies it to Notes. Neither the current preview DTO nor the connected batch shows it. A supervisor can unintentionally publish a scheduling comment.

Use **Notes (optional)** with one persistent line, “Drivers see these notes after approval. Exports include them.” Exports can include them even before approval. For imported notes, mark only affected rows, disclose the exact note and location, and stop malformed imports for correction. Keep notes out of mail. No long disclaimer or second notes system.

**What the handoff must retain.** The Guide already restores direction. Go further and include the numeric proposal because the current boolean cannot separate zero from negative. Tie each resolved identity to the reviewed shift, mapping version and Eastern day. Reject a stale day or unverified change. Give a complete batch one durable result, including the saved snapshot after restart. Do not offer a second manual send for an uncertain shift.

See Connected lines 1710–77, 2704–28, `services/AutogenService.kt:26–87,115–153`, `models/Shift.kt`, `models/AutogenDpm.kt:18–74`, `dtos/AutogenDpmDto.kt` and `dtos/HomeDpmDto.kt`. Main filters shifts and regenerates at submission. It can regenerate the displayed list after restart. A name in the feed is insufficient proof of a staff identity. Impeccable follow-up `clarify` and `harden`.

**Agreed follow-up on AutoGen identity.** The live assigned-shifts response includes both identifiers described in the [WhenToWork API documentation](https://when2work.com/help/mgr/api-calls/). Use `W2W_EMPLOYEE_ID` to link a WhenToWork employee to a DPM account. Exact names can suggest initial links. Require confirmation for ambiguous or missing matches and let admins correct saved links. Keep a confirmed link through name changes. A new employee ID requires a fresh match, even for a familiar name. Use `SHIFT_ID` within the WhenToWork company to compare shifts across previews and prevent duplicate submissions. If a shift changes hands, show the reassignment and review the new recipient before submission.

### 5 · P1 · Make the file mean exactly what the analyst saw

![With the year missing from From, the download remains active for 38 DPMs. Completing 2026 reduces the same preview to 12.](evidence/dates.png)

**Observed in Connected.** Choose All dates, then Custom. Set Through to Dec 25, 2026. Type 1201 into From, leaving the year unfinished, then Tab. Chromium reported invalid input with an empty underlying value. Download Excel remained enabled. The actual workbook contained 38 records, including entries from 2025. Completing Dec 1, 2026 gave 12. The first five rows looked the same. This widened the requested period within authorized data. It did not demonstrate unauthorized access.

**Decision.** Treat incomplete, intentionally blank and valid bounds as different states. On change, invalidate the previous preview and file. Check native validity again on blur and at Download, focus the invalid bound and say “Finish the From date or clear it to include earlier records.” Keep single-ended ranges and explicit All dates. Show the interpreted range in words beside the count. Bind count, sample and download to the same scoped snapshot, reject stale scope and ignore late responses. Keep inclusive calendar dates, an exclusive next-day upper boundary in Eastern time and a deterministic tie-breaker.

**Agreed export format.** Two sample sends for distinct Alex Kims in the same minute produced two identical 13-cell records in a reviewer's download. Preserve the existing columns in order and append **Driver ID** and **Submitter ID** to DPMs and **User ID** to balances. Use the same stable internal DPM account identifier across both reports. Keep email addresses and WhenToWork IDs out of these columns. Check the whole result for duplicate names and show IDs in the preview only where needed to distinguish people. Use one format. Downstream usage is unknown, so consumers requiring exactly 13 or four columns may need adjustment.

Move “Recorded points include pending and denied DPMs” out of the column disclosure. State that summing this column does not give the current balance. Show **All users** or **My drivers** beside both report counts. The 27-user admin and 20-user manager balance files had identical first five rows and the same name. Put scope and an Eastern snapshot time in the filename, and show that time alongside the balance preview.

**Keep the workbook design.** I inspected the two rendered sheets and checked seven generated files. The navy header, orange hairline, restrained banding, wrapped notes, sign formatting and frozen name columns are useful across 13 columns. Keep a single table, row-one filters, text times with leading zeros and numeric points. The existing sheet names and order matter more than adding a title. Long Notes sat close to Status in the render. A little inset or a quiet dividing rule there is optional. Check real workbooks before changing the legacy text dates, numeric representation or “Not looked at” status. The shorter “Pending” belongs in the preview with the translation in the column guide.

**Agreed date and scope defaults.** Default to Created date and offer Service date. Disable download until both bounds are valid or intentionally blank and the preview is current. Include scope in both filenames, the selected range in the DPM filename and Eastern snapshot time in the balance filename. Above the DPM download, say “Points include pending and denied DPMs. For current balances, download the User balances report.”

Connected lines 2960–3038 govern the preview and cached download. Main’s `services/DataGenService.kt:30–79`, `repositories/UserDpmRepository.kt:66–69` and `models/excel/DpmRow.kt` establish created-time filtering, manager scope, workbook fields and legacy text points. Main’s strict-after lower bound can omit midnight. Service date, a server preview and scoped snapshot are deliberate additions. Impeccable follow-up `harden`.

## Follow-up · What the production database changes

The [aggregate check](usage.sql) reads existing state in one read-only transaction. The prototype walkthroughs still use fictional data. Keep live results out of the repository. Account deletion removes recipient records and reattributes submissions, so retained counts can understate historical activity. Assignment and employment status reflect today. A creation date tells us when a record entered the system, not when someone acted on it.

### Decisions affected

- **Who actually reviews work.** Operational managers can hold the Admin role. Give admins **All pending** by default and a one-click **Assigned to me** filter using the recipient’s current assignment. Keep the total visible in either scope. Give admins the corresponding assignment filter in Users. Keep the Manager role restricted to its own roster. Check transfers whenever an admin or manager loses review rights or leaves. A transfer preview should count affected people and pending work, name the new reviewer and prevent an ineligible assignment. Today a deletion transfers reports to the acting admin, while a role edit can leave them assigned to someone without review access.
- **What a decision means.** A pronounced change in the share of retained submissions marked approved warrants checking with a current reviewer before finalizing the decision flow. Ask what happens to a valid report when no points should be applied. A legacy unapproved, ignored record could mean denial or administrative closure. An approved, ignored record may reflect a reset or reversal. Never infer a historical reason or reviewer from these flags. Do not assume a new disposition is necessary until the practice is understood.
- **What a driver sees.** Treat a balance with an empty six-month list as an ordinary first visit. Show the balance and say “No approved DPMs to show from the last 6 months. Your balance can include older DPMs.” Keep the balance explanation and contact available. Distinguish this from a failed request.
- **Finding work.** Show age and a count of older pending items. Offer direct access to those items without implying a deadline. Keep driver search available across the queue. Show the shift times in a possible-duplicate comparison where authorized. Matching driver, type, day and block can still describe separate shifts.

### Historical check · Approval flags

[Reproduce the comparison](approval-history.sql) with the same read-only client as the usage report. The periods are exploratory, and the first and last periods share the same recipients in the final two columns.

Both main branches have a gap from May 27, 2023 until spring 2025. The March 2 manager assignment fix (backend `8b84cb1`) checked the selected manager’s role. The May 27 pagination changes (frontend `17dd7f7`, backend `5275f22`) moved paging to the server and retained the same approval and denial requests. The share of records still marked approved was similar immediately before and after that change. It fell later, including among recipients present in both early 2023 and April–December 2024. Git alone cannot establish when a version reached production or what happened outside the app.

**Correction to the historical interpretation.** In the 2023 backend, reversing a previous approval set `approved=false` and `ignored=true`. Backend `cc2d291` stopped clearing that first flag on January 21, 2026. The old state can therefore represent reversal as well as denial or automatic closure. The part-time bulk reset preserved the approval flag. Report **currently marked approved by entry period**. Never use those counts as the historical approval rate or assign a reason to an ambiguous legacy record. Preserve the stored flags through migration.

### Low-maintenance visibility for the owner

**Confirmed access rule.** If built, System health is a private destination under Account for the single technical owner. Configure the designated account outside the repository using its stable account ID. Enforce that restriction on every report request, including direct links. No role grants access, including Admin. If the account is deleted, disabled or missing, deny access. Creating an account with the same email must not inherit the permission. Keep this reporting permission separate from operational permissions.

Start with the on-demand report below. It requires no new tables, service or dashboard. The current schema cannot establish how often people sign in, search, export, visit a history, or abandon a task. It cannot establish review order, turnaround time, reasons for closing records or reliable per-shift AutoGen success. The scheduled cleanup normally removes batch markers over a month old. Partial failures can still leave a marker.

1. **Keep consequential facts with the work.** Preserve original and final amounts, entry source, decision time, actor, explicit outcome and subsequent correction or reset reason. Distinguish automatic closure from reviewer decisions. Keep batch counts and failures. These facts support correction and recovery even if usage measurement is disabled. Leave missing legacy facts unknown.
2. **Measure only questions that guide changes.** If needed, keep one fixed-width row per Eastern day with counts for successful history loads and empty results, approval searches and decisions, report generation by report type, duplicate warnings and overrides, and AutoGen failures. Count completed operations separately from attempts and retries. A generated workbook does not prove anyone opened it. Exclude identities, search strings, notes, locations and device details. Avoid per-click records, per-person comparisons and arbitrary labels.
3. **Bound the optional data.** Reuse 400 dated slots and reset each slot on reuse. Even 32 eight-byte counters per slot amount to 102,400 bytes of counter payload before database overhead. A row cap alone cannot bound physical storage. Measure total relation size including indexes and total database size. Proposed limits are a 5 MB budget for optional metrics and a 75% whole-database stop threshold. Suspend optional writes if either limit is reached or size checks fail. Keep essential operations independent. Alert the technical owner on threshold crossings or repeated batch failures. Include operational history in capacity planning separately. The limits reduce risk and cannot guarantee that other writes will never fill the database.

Run from an authorized shell with the Heroku CLI and PostgreSQL client. The second command uses the primary database for the selected app. The script returns counts, time ranges and sizes, then rolls back.

```sh
heroku pg:info --app "$APP"
heroku pg:psql DATABASE_URL --app "$APP" < docs/reviews/2026-12-25-uts-dpm/usage.sql
```

## Should fix during implementation

Treat the following as acceptance requirements for the affected screens. Give priority to actions, visibility and access. P2 issues such as terminology and extra navigation have workarounds and can follow in the same implementation pass. The priorities above explain why the data and interaction rules come first.

### Navigation, account and role transitions

| Role | First task | Keep reachable |
|---|---|---|
| Driver | My DPMs | Own visible approved history, balance, account and theme |
| Supervisor | New DPM | AutoGen and personal history, no Exports |
| Manager | Approvals | New DPM, AutoGen, Approvals, My Drivers and Exports. Personal history stays under Account. |
| Administrator | Approvals | All operational work, full exports, Users, Point balances and DPM types |
| Analyst | Exports | All supervisor tasks, including New DPM, AutoGen and personal history, plus organization-wide exports |

Keep the task-first sign-in, plain labels and staff My DPMs under Account. “Exports” is much clearer than “Datagen”. Keep AutoGen for experienced staff but pair it with “WhenToWork shifts” on the page. Avoid a generic Home. Preserve stable navigation order even though landing pages vary. Keep Users admin-only. Map existing bookmarks for `/dpm`, its edit tab, `/autogen`, `/datagen`, `/approvals` and `/users/:id` to their authorized destinations.

**Confirmed manager access · My Drivers.** Managers answer drivers’ questions about past DPMs. Give them a searchable list of their currently assigned drivers. Selecting a driver opens read-only DPM history directly. Reuse the history list and expanded details without the admin profile, edit controls, balance adjustments or reversals. Keep approval decisions in Approvals. Include a record reference a manager can pass to an admin for correction.

**Recommended history scope.** Match the records available in the manager’s DPM export, including events before reassignment. Show the shift date, type, status and signed recorded points. Expand for block, location, times, notes, submitter and entry time. Explain when a record was hidden from the driver after a reset. Keep the driver’s personal six-month view separate. Back restores the roster search, page and focus. Test the additional navigation item on narrow phones and with enlarged text.

**Access check for handoff.** Main’s `DpmController.kt:189–199` restricts individual history to admins. Enforce current assignment on the server for manager lists, searches and individual history requests, following the scope in `DataGenService.kt:65,76`. After reassignment, the new manager can find the history. The previous manager’s saved link must reveal no driver details. Clear stale results on access loss and offer **Back to My Drivers**. Verify that direct links cannot open admin profiles or grant correction rights.

**Confirmed analyst permissions.** Analysts have the same permissions as supervisors plus organization-wide exports. They can submit manual DPMs and daily AutoGen batches. Approvals and Administration remain unavailable. Exports remains the proposed fresh sign-in destination. Main’s role scope is visible in `dpms/dpms.routes.ts:17–58`, `users/users.routes.ts`, `ui/navbar/navbar.component.ts` and the backend controllers. The prototype footer switches fictional identities and should stay out of the application.

Use real destinations with Back support for list → profile and phone queue → detail. Restore query, page, scroll and focus. Prefer the two-line phone header while it fits. Move to the compact menu before crowding or clipping a destination under enlarged text. Keep the current task identifiable and account name, role and sign-out available in the disclosure. Keep the theme setting across sign-in and the app.

### Entry, review and history

- **Entry.** Preserve no default type, explicit driver selection, familiar placeholders, Today and Yesterday, keyboard month changes, fixed three-line notes at normal scale, 250 counter, draft Undo and clear validation. Main’s `dpms/shared/dpm-form.utils.ts` selects the first type. Removing that shortcut prevents an accidental valid choice. Pasted 23:15 and 01:30 became 2315 and 0130 in my test. Plain entry with a colon hit the four-character limit. Accept both input methods and normalize on blur. Retain the service date through overnight work. Only roll forward an untouched default after midnight. Keep valid values on rejection.
- **Confirmed duplicate warning.** On manual submission, warn when the same driver, service date, DPM type and block match an existing DPM. Legitimate repeats are rare but possible. Keep the draft intact and offer **Go back** and **Submit anyway**. No extra step for a clear submission.
- **Recommended safeguards.** Check pending and approved records from manual entry and AutoGen using driver and type IDs. Repeat the matching details from the draft. Offer **View existing DPM** only with permission to read that record. The warning grants no new history access. Recheck if the match fields change. A retry of an unconfirmed send still uses the original request ID and cannot create a second DPM.
- **Receipt.** Include date, block, signed suggestion and a short reference. Two same-day Custom events at +5 and −5 produced identical send receipts and queue descriptions. Keep “Sent for review” distinct from “Approved”.
- **Approvals.** Preserve pending-only, search and desktop list/detail. Show “1 matching of 23 pending”. After the last filtered action, offer **Show all 22 pending** and actually clear the filter. Highlight edited rows, bring the current item into view on Next, and let arrivals wait off to the side. Search the authorized queue before paging, with stable ordering across same-time records. Keep the guide's amount label, but restore submitter, created time, location and notes from full detail. Distinguish “Submitted by Dana Miller via AutoGen” from the reviewer. Connected’s `author()` at line 1663 substitutes AutoGen for a person. Main records the submitter.
- **Recommended queue order.** Both pending queries on backend main in `UserDpmRepository.kt` return newest submissions first. For Approvals, use **Oldest submitted first** with record ID as the tie-breaker. A large end-of-day AutoGen batch then follows manual entries already waiting for review. Use submission time even for backdated shifts. Let reviewers search by driver, type or block and select any matching record. Keep that search active after each decision. Typical review habits are unknown, so defer separate grouping modes and custom sort controls. Test that finishing a page of approvals skips no pending records as the queue shrinks.
- **My DPMs.** Keep the stored +4 separate from the +3 net across all recent visible entries. Title the list **Approved DPMs entered in the last 6 months** and label the displayed date **Shift date**. In my test a Nov 25 DPM entered Dec 25 sorted ahead of Dec 15. Show “Entered Dec 25” in the disclosure or beside unusually late entries. Main uses an exact six-month Eastern timestamp, the study compares calendar days. Use one server cutoff for the list, total and email link. Keep the balance explanation collapsed, including reset effects when known. If the balance fails, show “Current balance unavailable” with Retry and keep history usable.
- **Admin history.** Keep the ten-row default, 25/50 on larger screens, search before paging and in-place expansion. Preserve the page after a correction. Restore Created at and recorded points in expanded details, including read-only denied and hidden items. Main exposes both in `users/user-detail/user-detail.component.html:126–55`. Keep **Reverse approval** distinct from **Deny**, with no return to pending.

### People, catalog and consequential actions

- **Directory and profile.** Keep search by name or email, role and manager filters, pencil for edit and overflow for infrequent actions. Show employment status in the profile. Return to the edited profile with its new state and a clear way back to the filtered list.
- **Confirmed reassignment.** Include **Reassign drivers** in the admin profile overflow for managers and admins. Support the entire assigned roster or a searchable, selectable subset, with one eligible replacement per operation. Preview affected people and pending DPMs together with the new reviewer. Repeat for another subset if needed. When deletion or a role change removes review access, require a replacement for all remaining assignments and complete the final transfer and account change together. Recheck eligibility and assignments before saving. Show the new reviewer in the receipt. Reassignment preserves balances, DPM history and original submission and review attribution.
- **Confirmed balance reset.** Keep the part-time reset separate from email. Keep RESET. The prototype distinguishes 22 part-time accounts, seven changing balances, 15 already at zero and 29 approved records hidden. Add a searchable, read-only list of eligible accounts, balance changes and affected records. Recheck the scope at commit and return to review if it changed.
- **Confirmed balance emails.** Default to **All users** and offer **Part-time users** and **Full-time users**. Keep individual sends on profiles. Directory filters do not affect the audience. Show the selected group and exact count before sending, including recipients with zero balances. Preserve job progress across navigation. Distinguish accepted, failed and unattempted messages. Retry only confirmed failures. Never resend accepted messages or imply that acceptance confirms delivery. Omit arbitrary mailing lists and custom messages.
- **Reset preview refinement.** The backend applies the hidden flag to approved records across all dates. Count only records newly hidden. Show separately how many of those are currently visible in the six-month list. Include the pending count and explain that later approvals can still change balances. Test a roster where many older DPMs change and just one disappears from current lists.
- **DPM types and groups.** Retain staged edits, direct position controls, removal with Undo, Review changes and a single save. Keep color labels alongside swatches. Distinguish repeated Custom options with group and signed amount. Summarize total removals and mapping impact outside any scrollable detail. Explain that historical values stay fixed. Protect changes with stable IDs and a catalog revision. Show conflicts by group with a chance to reapply local changes. Main replaces an ordered configuration, deactivates omissions and matches names plus points across groups (`services/DpmService.kt:43–112,129–45`). Reordering or renaming must not silently relink historical records. Revalidate ordinary drafts on a catalog save and keep already-sent requests immutable.
- **Confirmed catalog behavior.** Keep permanent group and type IDs. Moving a type retains its identity and mapping. Renames, changed suggestions and removals preserve the original descriptions and suggested amounts on pending and historical DPMs. Retire removed types from new submissions. List lost WhenToWork mappings by color name, type and signed points before saving. Allow removal of the last mapping with an explicit warning that AutoGen will stop generating DPMs. Recheck open previews before submission.
- **Confirmed point boundaries.** Use whole numbers from −50 through +50 inclusive for new catalog suggestions and reviewer adjustments. Allow zero and explicitly confirm a change of sign. Apply the same validation on the client and server. Keep administrative balance corrections separate. Preserve historical values outside the range. Frontend `dpms/edit-dpms/edit-dpms.component.ts:67` currently allows ±100. Backend `dtos/PutDpmTypeDto.kt:10` declares ±50. Nested enforcement was not proven.

### Authentication, mail and recovery copy

**Confirmed self-service setup and recovery.** Administrators create accounts. Account holders can receive DPMs and emails without completing setup. **Forgot your password?** accepts the account email. For an eligible account, send a setup link if setup is incomplete or a reset link otherwise. Use the same public response and comparable timing for every address. Rate-limit requests. Keep **Resend setup link** and **Send reset link** available to admins as appropriate. Never create an account from a recovery request.

Setup links expire after seven days and reset links after one hour. A visit alone never consumes either link. Consume it on successful password save, keeping any existing password usable until then. Return to sign-in with the intended destination intact. Offer **Request a new link** on expired and used links. Provide an administrator-assisted, identity-verified fallback for people who have lost access to their registered email.

The four reviewed mail layouts are restrained and useful. Keep the single-column navy masthead, orange rule, one action, plain-text equivalent and Arial fallback. Keep types, notes and amounts out of subjects and preheaders. The body of a new DPM message should give the signed **final** change, shift date and block. Keep notes in the signed-in app. A neutral subject cannot control every client's preview snippet.

**Confirmed fifth email · Reversal.** Automatically notify the driver once after an administrator successfully reverses an approval. Use **A DPM has been reversed** as the subject. Give the original type, shift date, block when available, actual signed balance adjustment and manager contact. For example, reversing a −10 point penalty restores +10 points. Link to **View my DPMs** because the reversed item is hidden. Do not send this notification for a pending denial, an ordinary reset, an account edit or an automatic closure on full-time conversion. This additional template still needs the same HTML, plain-text, mobile, dark mode and link checks as the original four.

| Message or state | Retain | Close the remaining gap |
|---|---|---|
| New DPM | Send after a visible approval commits, with a specific link | Recheck owner and visibility after login. Explain a now-hidden, expired or missing item without leaking its contents. |
| Balance | Short amount, including zero, Eastern time, contact and recent history link | Capture amount and time together. Handle a missing manager. A later app balance can differ. |
| Optional setup | Welcome email with a seven-day setup link, no emailed password | Link directly to the self-service request form for a replacement. |
| Password reset | One-hour link consumed only on save, existing password usable until then | Use wording that works for both self-service and admin requests. Carry the intended destination through setup and sign-in. |
| Sign-in failure, timeout, wrong account | Conceal draft contents and private record details | Keep the return on failed login. Clear unauthorized drafts. Let people switch accounts and reopen the original link safely. |

Reserve “Contact a UTS administrator” for cases that need human help and provide a monitored contact or staffed request path. Keep sign-in friendly to paste and password managers. Distinguish existing users required to change a password from new link recipients during transition. The older admin temporary-password flow has been superseded.

Main’s `services/AuthService.kt:46–70`, `UserService.kt:82–108,131–161`, `EmailService.kt:30–60` and `UserDpmService.kt:132–45` show the migration required. Existing flows send temporary passwords, assume a manager in some messages and send HTML with the type in the DPM subject. No real email was sent during review.

**Keep different failures different.** The prototype already distinguishes an unavailable queue, zero pending and a search with no matches. Preserve that distinction across reports, directory and batch. A rejected save restores editing. An uncertain save offers status. A competing decision shows the actual outcome. A missing or forbidden route offers My DPMs. Use one local, polite result announcement, one failure announcement, linked inline errors and first-invalid-field focus. Use a linked summary for multiple errors on longer forms. Never show “0 pending” when the count failed.

### Responsive behavior, keyboard and shared components

![Customer commendation is cut short at normal phone size. With doubled browser text, both the driver and selected type are ambiguous.](evidence/selection.png)

A viewport overflow test passed while a meaningful choice disappeared. At 320px the Guide’s chosen **Customer commendation** needed 196px inside 177px. At a 32px browser default on a 390px screen it needed 392px inside 106px. “Custom” is also a real catalog label. Treat this as a correctness problem. After selection, use a wrapping read-only value with a clear Change action or a multiline summary when the field would clip. Leave the amount visible. Let the shift pairs stack earlier with large text. A fixed-height notes area can grow at enlarged text settings.

| Test | Observed boundary | Implementation requirement |
|---|---|---|
| Keyboard and forced colors | Down twice on Alex in Connected changed the active option while the visible list stayed identical under forced colors. The Guide’s outline moved. | Port the Guide outline and readable highlighted search text. Announce the full option and position. Keep arrows, Enter, Escape and Tab predictable. |
| Short landscape | At 844×390, Review reset opened 107px down because Cancel received focus. The title and 22-person scope were above the visible area. | Start overflowing dialogs at a focusable title. Repeat the cohort at the challenge. For short dialogs prefer Cancel. Contain focus and restore it on exit. |
| Enlarged type | A 320px Guide decision with a doubled default could reach 384px document width. | Bound fixed-width amount and RESET inputs to their container. Test reflow separately from ordinary phone widths. |
| Dark mode and motion | The system’s tested token pairs passed both themes. Short guide views can end in white below the dark root. | Cover the viewport, include overlays and native controls, retain the high-contrast masthead focus ring, and honor reduced motion. The white tail belongs to the guide, not a finding about the app. |

**Confirmed architecture.** Rebuild incrementally in the existing Angular application. Retain Angular CDK, Router, Reactive Forms and Tailwind. Keep the Kotlin and Spring Boot backend, PostgreSQL and existing hosting. Extend service contracts where the decisions require it. Start with tokens, themes, Source Sans 3 and icons. Follow with form controls, lookups, dates, dialogs, tables and navigation. Use a development-only Angular gallery to exercise the same components shipped in the workflows.

**Implementation suitability.** Use [the guide](../../design-system/index.html) and [system.css](../../design-system/system.css) as the visual source. The semantic colors, bundled variable face, spacing and size tokens are strong. The examples are useful fixtures. They leave several Angular component behaviors unspecified. Do not port the concatenated prototype styles or demo JavaScript. Make these dependencies explicit before reusing the existing library.

| Shared primitive | Handoff condition |
|---|---|
| Theme and icon | Put the theme and `.uts` on the same root, including overlays. Keep first-paint preference handling in `src/index.html` aligned with `ui/navbar/navbar.component.ts`. Scope generic SVG rules to UI glyphs so the bus is intact. |
| Lookup and date | Separate query, chosen ID and display text. Preserve the connected calendar, pasted times and Eastern date-only values. Main’s `ui/date-picker/date-picker.component.ts:133–39,225–26` uses local dates and string parsing. Test users outside Eastern time. |
| Ledger and queue | Track by record ID, preserve expanded state and keyboard location, keep table associations on mobile and show the selected row. Main’s `ui/data-table/data-table.component.html:68` tracks by index. Use server filtering and stable paging where the dataset requires it. |
| Confirmation and notice | Main’s `ui/modal/modal.component.html:3–17` puts the dialog inside an aria-hidden ancestor. The generic `ui/confirm-box` closes on choice. Repair those semantics and support in-progress, uncertain, stale and rejected outcomes before using them for consequential actions. |
| Component examples | Add the duplicate-name decision, long selected value, changed batch, offscreen linked record, unknown send, failed bulk subset and short reset dialog to the checked guide. Test them with the actual Angular primitives too. |

Design for the 44px icon target and 46px field rhythm already chosen. Validate focus order, touch with the on-screen keyboard, zoom, forced colors, large browser text, real screen readers and reduced motion in the built product. Passing the guide's contrast and width checks does not certify accessibility.

## Optional polish · P3

- Standardize true minus signs and singular “pt” in app copy. Keep the compact signs, restrained ink and text mapping labels.
- Remove redundant warning stripes, trailing decorative arrows and heavier shadows where the guide already supplies a clear action. Preserve meaningful disclosure chevrons.
- Try a little more separation between long workbook notes and status. Test in a native reader first. Leave row banding and density alone if the columns already read distinctly.

## Deliberately leave alone

Keep the wordmark, navy/orange, small bus only at sign-in, Source Sans 3, light and dark modes and direct task landings. Do not spend another cycle exploring branding. Keep the compact entry surface, keyboard calendar, one-step unchanged approval, pending-only queue, separate admin corrections, ten-row personal lists, continuous AutoGen batch, concise balance email and single-table Excel reports. The repeated ledger is helpful familiarity. Avoid approval shortcuts that bypass review, universal confirmation dialogs and an administrative dashboard.

## Remaining operational input

The support address or staffed fallback needs an operational owner before release. The visual design can proceed independently.

## Readiness test and verdict

**Ready for implementation planning.** Use the decisions here wherever the older prototypes differ. Before committing to the shared components and service contracts, exercise the following five scenarios together using fictional data. A walkthrough with representative staff would help validate the operational assumptions if staff are available. No participant study has been conducted yet.

1. **Supervisor and manager.** Select the second Alex Kim, paste an overnight shift and add a driver-visible note. Interrupt the send. Resume it while another reviewer is denying a similar record. Require one pending item, the correct identity, no change under the pointer and one attributable decision.
2. **Administrator.** Start at +4 with one pending and an earlier +2 approval. Convert to full-time, correct the old item and compare a separate part-time reset. Ask the admin to predict the queue, balance, visibility and receipt before confirming. Compare to the agreed rules.
3. **Driver.** Follow the adjusted −2 email at 320px, authenticate, rotate and use Back. The same event must remain visible and focused. Repeat with an expired link and a different account. Explain why +4 can coexist with a recent net of +3.
4. **Batch reviewer.** Resolve two ambiguous names, one unverifiable match, imported notes, a start-time change and a missing mapping. Repeat near midnight and with 120 shifts. Ask which shifts will submit and why. Require an accurate count and a single recoverable outcome.
5. **Analyst.** Compare created and service dates, incomplete and deliberately open bounds, duplicate names and a manager reassignment between preview and download. Verify the actual file and its audience. Require no silent widening.

If the user can identify the person, event, impact and outcome in those scenarios, proceed. Treat actual API concurrency, mail delivery, accessibility and workbook interoperability as release checks. A clean visual scan cannot answer those questions.

## Evidence and replay

**Scope.** I read the [product brief](../../PRODUCT.md), [design guide](../../DESIGN.md), [examples](../../design-system/index.html), [shared CSS](../../design-system/system.css) and [study log](../../superpowers/plans/2026-12-22-transit-design-study.md). The guide owns current visual and component rules. The connected study supplies complete workflows, Recovery supplies the latest transaction cases and Mail supersedes older invitations and resets. The root legacy design system and superseded studies were not treated as the redesign. The six figures are cropped captures of the supplied studies. Captions, dots and red outlines are review annotations.

**Production baseline.** Frontend local main and origin/main were `18f1389f0b478a65f358eea94c1ba77c1cbe5b00`. Backend local main was `35e94444415c8fb1f2fe78fc121c2680171ed229`. Its local commit beyond the study’s `cd40d56` changes bootstrap, SQL, Compose and documentation. The source comparison under `src` was empty. The older bootstrap-order and missing foreign-key warnings are therefore not carried forward as new findings. I did not run a migration or start either application. Main was inspected from Git objects, without switching branches.

**Observed versus inferred.** These are expert walkthroughs, source comparisons and Chromium simulations. Layout checks used phones from 320 and 390px, tablets including 720 and 768px, short landscape and desktop through 1440px. Checks included both themes, pointer and keyboard paths, emulated touch, forced colors, enlarged text, standalone and sandboxed views. The 120-row case enlarged the fixture in memory only. No real accounts, production writes, physical devices, native mail delivery, native Excel, screen-reader speech or database concurrency were tested. Backend risks come from source and proposed contracts. Branch names do not establish what is deployed.

**Results.** The guide passed nine widths, nine examples and selected contrast pairs in both themes. The 13 Recovery scenarios passed their four-width checks and targeted flows. All four mail types passed HTML and plain-text checks at four widths, plus the scripted link flows. Exports passed 11 widths in both themes and the range, role, failure, retry and session checks. Seven workbooks matched the earlier sample cells and expected formatting. The DPM files had 12 created-date, 11 service-date, 38 all-date, 11 manager and five retry rows. Balance files had 27 all-user and 20 assigned rows. The two default sheets were rendered and visually inspected with the bundled spreadsheet runtime. These checks are consistent with the defects above because they exercise different transitions.

**Reproduce the key observations.** [replay.cjs](replay.cjs) is a read-only review harness for the original four studies. It fixes the fixture date, blocks network loads and runs in Playwright 1.61.1 Chromium. Passing means the observed behavior was reproduced, including the defects. The timing case depends on completing the clicks within 950ms. The studies and their existing verification scripts remain in the supplied Orca scratch directory.

```sh
P='/Users/tunji/Library/Application Support/orca/chat-scratch/4a8c205460bcd954d4607cbc571f4ed4'
B='/Users/tunji/code/uts-dpm/uts-dpm'
export NODE_PATH="$HOME/.npm/_npx/e41f203b7505f1fb/node_modules"
git rev-parse main origin/main
git -C "$B" rev-parse main origin/main
git -C "$B" diff --stat origin/main main
git -C "$B" diff --quiet origin/main..main -- src
node docs/design-system/check.cjs
node docs/reviews/2026-12-25-uts-dpm/replay.cjs "$P"
```

The Impeccable command sequence used the installed context loader, product and critique references, and the following markup scans. The browser pass also covered Fields, Approval, Exports, AutoGen and Balance in independent local tabs.

```sh
s="$HOME/.agents/skills/impeccable/scripts"
node "$s/load-context.mjs"
for f in docs/design-system/index.html "$P"/{uts-excel-3da9,uts-verified-actions-e4f7,uts-mail-96c2}.html; do
  node "$s/detect.mjs" --json "$f"
done
```

The previous study checks write outputs. I ran these commands in an isolated copy with the three applicable HTML files, scripts, seven original sample workbooks, their expected output directory and the bundled spreadsheet runtime linked locally.

```sh
node verify-verified-actions.cjs
node verify-mail-96c2.cjs
node verify-excel-3da9.cjs
uv run --no-project --with openpyxl python verify-excel-3da9.py
"$HOME/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin/node" style-exports.mjs after
```
