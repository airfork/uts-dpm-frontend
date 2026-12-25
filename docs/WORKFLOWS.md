# UTS DPM · Workflow specification

**December 25, 2026 · Agreed redesign behavior · Pre-implementation**

Start with [Product](PRODUCT.md) for the audience and scope. This document governs behavior when a prototype, older guide or early review recommendation differs. [Design](DESIGN.md) governs presentation. [Handoff](HANDOFF.md) translates these rules into cross-system checks. Examples use fictional people. Nothing here establishes that the deployed app already has these capabilities.

[Access](#access) · [Identity and recovery](#identity-and-recovery) · [Entry](#entry) · [Approvals](#approvals) · [Balances and history](#balances-and-history) · [AutoGen](#autogen) · [Administration](#administration) · [Exports](#exports) · [Account access and mail](#account-access-and-mail) · [Owner visibility](#owner-visibility)

## Access

Every account can receive DPMs, including staff and people who have never signed in. Every account has an assigned Manager or Admin. Eligible reviewers can be assigned to themselves. Preserve the ability to review one's own DPM within the normal queue scope. No new role or separate eligibility switch.

| Role | Fresh sign-in | Available work |
| --- | --- | --- |
| Driver | My DPMs | Own visible history and balance |
| Supervisor | New DPM | Manual entry and AutoGen |
| Manager | Approvals | Supervisor tasks, assigned pending reviews, My Drivers and both exports for currently assigned people |
| Admin | Approvals | Manual entry, AutoGen, all pending reviews, full exports, Users, Point balances and DPM types. Only admins can reverse approvals or change balances. |
| Analyst | Exports | Supervisor tasks and both full exports |

- Show permitted destinations in a stable order. New DPM, AutoGen, Approvals, My Drivers, Exports, Administration. Group Users, Point balances and DPM types under Administration. For admins use **Assigned to me** in Users and Approvals alongside the default full scope. Do not duplicate My Drivers under Admin.
- Staff reach **My DPMs** under Account. Show the signed-in name, email, role and Sign out. Keep theme independently reachable, including before sign-in. The prototype role switcher has no production equivalent.
- Honor an authorized link or interrupted task before the fresh landing. Preserve old bookmarks for `/dpm`, `/dpm?tab=edit`, `/autogen`, `/datagen`, `/approvals` and `/users/:id`. The edit tab goes to DPM types and Datagen goes to Exports. Never grant new access through a redirect.
- Make list → detail and mobile queue → record navigable with Back. Restore search, filters, page, scroll and focus. After reflow or an explicit deep link, locate the record by ID in its current page, expand and focus it. Never substitute the first record.
- **My Drivers** searches the current roster and opens read-only individual history directly, including earlier assignments and all statuses in scope. Show the record reference for an admin correction. No account editor or correction actions. Pending decisions stay in Approvals. After reassignment, recheck access on the server for searches, lists, links, decisions and downloads. Clear inaccessible details and offer a safe return.

## Identity and recovery

**Choose once, verify at commitment.** Names are search terms. Persist stable account, type, group, DPM and source IDs. Editing the lookup label clears the selection. Require an explicit choice even after an exact match. Carry an authorized distinguishing label for collisions through the selection, summary, decision, confirmation and receipt. Reveal only what the viewer needs to distinguish matches. Never publish an email directory through lookup or export.

**Keep receipts distinct from drafts.** Give every logical submission an immutable request ID scoped to the authenticated account. Bind it to the exact normalized payload. Before a send can take effect, make the request identity and frozen submission recoverable to its owner across reload. Store the final receipt with the result. A terminal rejection must rule out later execution of a delayed copy. Repeated delivery must return the same outcome without another write or notification. A changed payload cannot reuse that ID. Check the prior result before treating a retry as a new request against changed data. Recheck authorization before disclosing any result. Receipts do not transfer with names, assignments or deletion.

| Situation | Required behavior |
| --- | --- |
| In progress | Keep the current person and action stable. Prevent repeated activation. Continue unrelated work where safe. |
| Rejected with no write | Explain the problem, preserve valid input, restore editing and focus the first error. Revalidate changed dependencies before a fresh send. |
| Submission unconfirmed | Lead with the original read-only event, reference and **Check status**. A missing receipt alone cannot prove failure. Offer safe replay only with identical ID and payload. Keep an escalation route. Do not offer a fresh send of this event until a definitive rejection. |
| Different task while uncertain | Keep outstanding receipts reachable. Allow **Start a different DPM**. Detect apparent repeats, route known retries to the outstanding result and never block unrelated tasks. |
| Concurrent change | Withdraw the stale action, explain what changed and show the current result or require fresh review. Keep still-valid local edits. |
| Expired session | Conceal private content. Keep the intended route, in-tab unsent work, queue position, edits, filters and report range for the same authorized return. Name restored work and link to it. Revalidate access and revisions. Discard open confirmations. |
| Failed login or required password change | Keep the return intent through failure and password setup. Do not reveal a record or draft at sign-in. |
| Sign-out or changed identity | Warn before discarding unsaved work on deliberate sign-out. Clear private state on sign-out or account change. After a role change, discard work no longer authorized. Offer a safe account switch for a wrong-account link. |

Keep unsent contents out of URLs and persistent browser storage. Reload can lose an unsent draft. Recover outstanding submissions from the service after reload. Distinguish a failed load from an empty result, no matches, access denied and a missing record. Never replace a failed count or balance with zero.

## Entry

1. Require a recipient, active DPM type, service date, block, location, start and end. Leave the type unselected. Show group and signed suggestion for repeated labels. Keep the existing compact five-character manual block and location controls. Preserve longer imported or historical values without clipping the stored data.
2. Use America/New_York for service days. Offer Today, Yesterday and keyboard calendar navigation. Accept typed or pasted `23:15` and `2315`. Validate and display `2315` on blur. Preserve leading zeros. Overnight shifts retain the starting service date. Advance only an untouched default form at midnight.
3. Keep notes optional, three lines at normal scale, with a 250-character counter. Say “Drivers see these notes after approval. Exports include them.” Exports can include notes before approval. **Clear draft** offers Undo, restores IDs and rechecks eligibility.
4. On manual submission, warn for an existing pending or approved event with the same recipient ID, service date, type ID and block. Check both sources. Distinct windows may be legitimate. Show **Go back** and **Submit anyway**. Offer comparison with shift times only to an authorized reader. A warning never grants access. Resolve an outstanding send for the same event before offering an override. Reserve the override for a distinct event. Recheck after editing the match fields. A transport retry follows the receipt rules above.
5. Confirm **Sent for review** with the person, type, date, block, signed suggestion and short reference. A successful send creates pending work without changing the balance.

## Approvals

- Keep one pending queue, oldest **submission** first, with record ID as a stable tie-breaker. Show age. Provide a count and shortcut for older work with the actual age cutoff in the label, without implying a deadline. Keep the full authorized total visible even under Assigned to me. Search the entire authorized queue by person, block or type before paging. Keep active filters after a decision. Show “1 matching of 23 pending” and then **Show all 22 pending** to clear the filter. No Reviewed tab or bulk approval.
- Preserve desktop list and detail, phone list and detail navigation. Keep the selected row visible. Show shift date, time, block, location, notes, submission time, submitter and source, original signed suggestion and actual balance impact. Use “Submitted by Dana Miller via AutoGen”. Keep reviewer and submitter separate.
- **Approve −1 pt** is one action for an unchanged suggestion. Show **Balance after approval +4 → +3 pts**. Keep an edit local and mark its row. Confirm adjusted amounts, including sign changes, and denials. Repeat person, distinguishing label if needed, event, suggestion, proposal and effect. Warn that denial will discard the proposed edit. Discard it only on success. Cancel preserves it. A missing impact disables commitment and offers Retry.
- Keep one decision fixed while unrelated work completes. Announce arrivals separately with **3 new DPMs · Show**. Never replace a confirmation with a different live target under a pointer or held key. Check the pending state, reviewer scope, record and balance revisions together. Save reviewer, time, final amount, disposition and balance effect atomically. Queue mail only for a committed qualifying change.
- Advance only on a confirmed result. Keep a compact receipt separate from the next person and reveal the next surviving row in the same order, including across shrinking page boundaries. Reconcile a lost result before retrying. A second reviewer sees the actual outcome. A changed balance requires fresh impact review.

## Balances and history

A suggestion is the original amount. A proposal is an unsaved edit. Recorded points belong to the event. Applied points describe a change to the stored balance. Keep dated decisions, original and final amounts, actors, sources, reasons and subsequent adjustments separately. Do not reconstruct the current balance by summing visible rows.

| Event | Balance and pending work | Visibility and notification |
| --- | --- | --- |
| Approve | Apply final signed amount once, including zero. Remove from pending. | Show the approval in personal history if within the cutoff. Notify after commit using the appropriate destination below. |
| Deny pending | Apply zero. Retain original recorded amount. Close pending. | Read-only staff history, no driver email. |
| Reverse approval | Admin only. Subtract the recorded amount from the current balance once. Do not reopen. | Hide from driver, retain read-only history and notify of the actual adjustment. |
| Part-time → full-time | Reset to zero. Close pending records for an administrative reason. Future points accrue normally. | Leave approved visibility unchanged. An eligible earlier reversal still changes today's balance. No closure email. |
| Bulk part-time reset | Zero all part-time accounts, including those already at zero. Pending work survives and later approvals count. Leave full-time accounts untouched. | Hide approved part-time records across all dates. Keep them read-only. No automatic email. |
| Adjust balance | Separate admin action with before, change, result and reason. Reject a stale balance. | Preserve prior DPMs. No automatic email. |

**Legacy pending work.** A previously edited amount may be the only known value. Mark the original suggestion **Unavailable**. Show the stored amount and impact and explicitly confirm approval when the original is unknown. Preserve that recorded amount on denial. The new range limits new edits, never a stored legacy value. Block approval if the actual amount or impact cannot be established.

Only approved, non-hidden, unreversed records can be reversed, independent of the six-month personal cutoff. Apply the queue’s pinned record, confirmation, repeat protection, authorization, revision checks and atomic balance rules to denials and reversals in admin history. Confirm the person and record, current balance, signed adjustment, resulting balance, visibility and notification. Reconfirm after a change. Preserve out-of-range historical amounts. Distinguish a reversal, reset, denial and administrative closure on new records. For ambiguous legacy flags use neutral wording such as **Hidden** or **Closed · reason unavailable**. Never invent an actor, reason, original suggestion or decision timestamp.

**My DPMs** shows approved, non-hidden records entered during the last six months, newest entry first. Use one server cutoff of Eastern now minus six calendar months, inclusive, independent of the displayed shift date. Show **Shift date**, with **Entered** in the detail and alongside unusually late entries. Keep the stored current balance prominent, its explanation collapsed and the list independently usable if the balance fails. Keep history failure separate from an empty history. Do not put a second recent total beside the balance.

> **No recent approved DPMs**
>
> There’s nothing to show from the last 6 months. Your balance can include older DPMs.

Show this even with a nonzero balance. Keep contact and the explanation of adjustments and resets accessible. Driver links recheck ownership, approval, visibility and cutoff. If an item is unavailable, explain safely and offer My DPMs.

**Staff history** keeps pending, denied, closed, reversed and hidden records available within scope. Expand to show recorded and applied points, shift details, notes, entered time, submitter, reference and known decision details. Keep the page after correction. Admins can deny pending work and reverse eligible approvals. Denied and hidden items are read-only.

## AutoGen

One authorized staff member reviews one continuous batch for the current Eastern day, usually near the end of service. Do not impose an arbitrary hour. No paging, search, subset send or manual substitute for an uncertain shift.

1. **Account for the feed.** Keep published WhenToWork shifts whose position starts with `[` and whose color has an active mapping. Unpublished, non-block and intentionally unmapped rows are ordinary exclusions. Count exclusions without double counting. A color with no configured mapping is excluded, including after deliberate removal. A configured mapping with a missing or inactive type or conflicting targets is broken and blocks the batch. Highlight removed or changed mappings since preview even if the affected rows are now excluded. Show a distinct unavailable feed, no eligible shifts, no active mappings and invalid configuration. Direct setup to an admin. Never turn a failed fetch into a zero count.
2. **Resolve people.** Link `W2W_EMPLOYEE_ID` to the stable DPM account. Use exact names as suggestions only. Confirm new matches, keep confirmed links across name changes and allow admin corrections. Never infer a match from a reused name. Use `SHIFT_ID` within the WhenToWork company for shift identity. An ambiguous, missing or conflicting match offers **Neither / can't verify** and a source or roster correction path. Never force a guess.
3. **Review.** Keep full shift, person, block, location, mapped type, signed numeric proposal and explicit brace-delimited note together. Preserve deliberate brace notes exactly. Never infer notes from hyphens or spacers. Expose malformed or ambiguous delimiters for correction before submit. Show what drivers and exports will receive. Give direct links to exceptions, resolved identities and changes. Missing amounts block submission.
4. **Confirm once.** Repeat the date, included count, positive, negative and zero counts, exclusions and resolved matches in the confirmation. Use **Submit 20 DPMs for Dec 25**. Revalidate the server preview, shifts, employee assignments, mapping revision, displayed data and service day. Explain additions, removals and old → new values in context. A reassigned shift needs a new recipient review. Reject stale days. Refresh before sending changed work.
5. **Commit together.** Require at least one eligible row. An empty preview cannot submit, create a receipt or consume the day. Offer Refresh after a feed or mapping correction. Block unresolved eligible shifts, invalid mappings and duplicate source identities. Commit every pending DPM, snapshot and receipt together once per Eastern day. On failure write none. On an identical retry, look up the authorized receipt before checking the current day or feed. For a different submission after another batch won, say the day is complete and this submission was not applied. Show only permitted batch details, never the other account’s private receipt. Show the submission time and committed snapshot after restart. Distinguish an unavailable receipt from an unused day. Later feed edits cannot silently rewrite a completed batch or enable another daily submission.

## Administration

**Users.** Search by name or email, filter by role and manager, and show employment status on the profile. Use the pencil for editing and overflow for infrequent actions. Require an eligible manager at creation. Validate name collisions with a distinguishing label. Send only changed profile fields. Name changes never overwrite balances. On conversion show the balance going to zero, affected pending count, approved history impact and future reversal behavior. Return to the updated profile with a specific receipt.

**Reassign drivers.** Support all assigned accounts or a searchable selected subset with one replacement at a time. Show the roster, count, pending work and replacement before saving. Recheck current eligibility, membership and pending counts. Apply all selected transfers together. Repeat for another subset. If an admin or manager loses review rights or leaves, transfer all remaining reports as part of the same change. A departing reviewer cannot be the replacement. Treat a retained self-assignment as needing a replacement on demotion. Never transfer the deleted account itself. Do not change surviving balances, submissions or historical reviewer attribution.

**Delete account.** Keep deletion for departures and other cases. Block self-deletion. Require the account email and show exact counts of the recipient's records to delete, surviving submissions for others and affected reports. Preserve the original submitter's name and stable historical reference on survivors. Never credit the acting admin. Remove access, active links and future authorization without reassigning private receipts. No recovery requirement.

**Point balances.** Directory filters do not limit a bulk operation. Display the audience and recheck the reviewed scope at commitment. A changed preview requires another review.

- **Reset part-time balances** has a searchable read-only impact list. Separate eligible accounts, changed balances, accounts already at zero, newly hidden approved records across all dates and those disappearing from current six-month lists. Show the pending count and state that later approvals affect the new balance. Require `RESET` with scope visible. Do nothing if no balance or visibility changes. Report actual results.
- **Email balances** defaults to All users. Also offer Part-time users and Full-time users. Keep individual sends on profiles. Include zero balances. Preview the recipient count. Use a separate message per person with amount and time captured together. Show job progress after navigation and separate accepted, failed, unattempted and unconfirmed recipients. Keep a stable reference per recipient. Reconcile ambiguous provider timeouts where possible. Never automatically retry an unconfirmed message. Retry only confirmed failures. Never resend accepted messages or claim delivery from acceptance. No arbitrary mailing lists or custom messages.

**DPM types.** Stage edits, moves, renames and removals with Undo. Offer direct position controls, Review changes, one Save and a discard warning. Keep group names unique and type names unique within each group. Distinguish repeated labels across groups. Keep mappings exclusive per WhenToWork color and pair swatches with text. Show total removals and each lost mapping, type and signed amount outside clipped review areas. Allow removal of the last mapping with an explicit warning that AutoGen will stop generating DPMs.

Keep permanent IDs and existing color mappings through moves unless a mapping change was explicitly staged. Retire omitted types from new use. Version changes so pending and historical records retain the original description and suggestion. Fail a stale save with a group-specific comparison and allow reapplication. Revalidate unsent drafts and batch previews without modifying sent work. Allow integer suggestions and reviewer adjustments from **−50 to +50** inclusive, including zero. Confirm sign changes. Validate in both layers. Keep whole-balance corrections separate. Never clamp history.

## Exports

- DPMs default to **Created date** and today plus the previous 29 Eastern calendar days. Offer **Service date**, single-ended ranges and explicit **All dates**. Include both calendar endpoints. Use an inclusive midnight start and exclusive next-day midnight end for timestamps, including daylight-saving changes. Keep shift dates as calendar dates.
- Distinguish unfinished input from an intentionally empty bound. Reject invalid or inverted dates and require All dates to clear both. Invalidate both preview and file on change. Recheck on blur and download. Focus the invalid bound. “Finish the From date or clear it to include earlier records.”
- Show the interpreted range, date basis, **All users** or **My drivers**, full count and first five matches. Show created and service dates, sort by selected date with a stable ID tie-breaker. Disclose all columns in order. Check for name collisions across all matches and show stable IDs in the preview only when needed. User balances have no date controls. Show the Eastern snapshot time.
- Bind preview and complete workbook to the same server snapshot, authorized scope, filters and ordering. Ignore late responses. Recheck permissions and membership on download. Reject stale scope or an expired snapshot and refresh the preview. Preserve selections through navigation, retry and same-account return. Include scope, date basis and range in the DPM filename, scope and Eastern snapshot time in the balance filename.
- Above the DPM download, display “Points include pending and denied DPMs. For current balances, download the User balances report.” Include all scoped statuses. Recorded amounts are not balance contributions.

| Sheet | Column order |
| --- | --- |
| DPMs | First Name, Last Name, Block, Location, Start Time, End Time, Date, Type, Points, Notes, Status, Created, Created By, **Driver ID, Submitter ID** |
| Users | Last Name, First Name, Points, Manager, **User ID** |

Use one format. Append stable internal DPM account identifiers shared between reports, including preserved author references where available. Do not export WhenToWork IDs, emails or a guessed identity for missing history. Keep existing columns in position. Retain legacy date text and explain the preview translation of “Not looked at” to “Pending”. Distinguish ambiguous legacy statuses from known outcomes. Use numeric signed points, four-digit text times, wrapped text notes and literal user-entered text. Check fixed-width consumers and the change from legacy text points before release. See [workbook styling](DESIGN.md#email-and-excel).

## Account access and mail

Administrators create accounts. Welcome mail invites optional setup. There is no public registration. **Forgot your password?** accepts the registered email. Send eligible accounts the appropriate setup or reset link. Use a common response and comparable timing whether or not an account exists. Rate-limit requests. Offer **Resend setup link** and **Send reset link** to admins as applicable.

Setup links last **seven days**, reset links **one hour**. Opening the link never consumes it. On successful password save consume the single-use link and invalidate outstanding alternatives. Bind each link to the account and current email revision. Invalidate old links on address change. Keep the existing password usable until a successful save. Return to sign-in with the original destination. Used or expired links offer **Request a new link**. Distinguish legacy forced changes during migration. Lost mailbox access needs a staffed, identity-verified fallback. Confirm the actual support destination before release.

| Trigger | Subject | Body and destination |
| --- | --- | --- |
| Committed non-hidden approval within the history window | A new DPM is available | Type, final signed point change, shift date, block when available and manager contact. **View this DPM** opens that exact authorized record. |
| Admin reversal of a previous approval | A DPM has been reversed | Type, shift date, block, actual signed balance adjustment and contact. **View my DPMs** opens the list because the item is hidden. |
| Requested balance email | Your UTS point balance | Balance including zero, Eastern snapshot time and contact. **View recent DPMs**. |
| Welcome or setup invitation | Welcome to UTS DPM | Explain optional setup, continued DPM mail and expiry. **Set up my account**. |
| Reset request | Reset your UTS DPM password | Explain expiry and that the current password still works. **Reset my password**. Do not assume who initiated it. |

**Late approval default.** If an approved record is already outside the personal history window, its points still apply. Show the reviewer that consequence before commitment. Use the same approval email with the subject **A DPM was approved**, explain that the entry predates recent history and link to **View my DPMs** for the balance. Do not widen history or promise a detail link. If a previously valid link ages out later, use the safe unavailable state. Suppress an obsolete approval notice if the record is already hidden before dispatch.

Queue one notification per qualifying event after commit. Recheck the recipient and address before dispatch. Hold stale or uncertain sends for reconciliation. No automatic driver mail on pending denial, administrative closure, routine reset or ordinary profile edit. Use the assigned manager where available, otherwise the staffed fallback. Keep notes out of mail and types and amounts out of subjects and preheaders. Clients may generate their own snippets. No passwords in mail. See [email presentation](DESIGN.md#email-and-excel).

## Owner visibility

**Access decision.** If built, System health appears only under Account for the designated technical owner. Provision the owner's stable account ID privately, outside version control. No role grants access. Enforce it for direct links, data requests and reports. Fail closed on missing, disabled or deleted accounts. A reused email never inherits access. Ordinary admins cannot redirect the owner’s recovery address. Require an independently verified owner change outside routine profile editing. Owner visibility grants no additional operational permissions.

**Start with the [on-demand aggregate report](reviews/2026-12-25-uts-dpm/usage.sql).** It reads retained records and current flags. It cannot reconstruct historical reviewer behavior. Keep production results out of the repo. Preserve business history required for decisions separately from usage measurement.

**Optional later measurement.** No general dashboard, persistent clickstream or new logging subscription. If useful, keep anonymous daily totals for completed tasks, empty history, approval search, warnings and overrides, reports, failures and recoveries. Exclude names, account IDs, content, queries and device identifiers. Distinguish attempts from completions. Proposed guardrails are 400 reusable day slots, a 5 MB metrics budget including indexes and suspension at 75% whole-database utilization or failed size checks. Alert the owner on thresholds and recurring failures. Validate physical growth and headroom for business records separately. Never block essential operations on optional telemetry. The limits are planning defaults, not a guarantee against growth elsewhere.
