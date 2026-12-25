# UTS DPM design system

**December 25, 2026 · Consolidated design reference**

A supervisor at a bright dispatch desk needs to record a shift while listening to the radio. A driver checking the same record on a phone after an evening shift needs a quiet dark surface. In both settings the driver, date, action and point impact should be easy to find.

Open [the component guide](design-system/index.html) in a browser. It runs locally with fictional data. Try **Fields → Errors**, **Lists → AutoGen**, then **Decisions → Approval** and edit the points. **Styles** reads the live values for the selected theme. Sample switches, page titles in the examples and the reference footer belong to the guide.

[Product and reading order](PRODUCT.md) · [Workflow specification](WORKFLOWS.md) · [Implementation handoff](HANDOFF.md)

This document governs presentation. [system.css](design-system/system.css) imports the shared [theme tokens](design-system/theme.css). Use the workflow specification for behavior, permissions and copy when examples differ. The study log and root design system are historical. Reuse the existing Angular components selectively and verify their behavior in the development gallery.

## What stays consistent

Use plain **UTS DPM** in the masthead. Keep the slim orange indicator under the active destination. Give the work area to the first task. New DPM starts with the driver and type fields and has a visually hidden page heading in the app. No greeting banner, institutional seal, Rotunda, invented mark, speed stripes or “UVA Transit” lockup. Reserve the small 25331 silhouette for sign-in.

### Color and type

Scope the tokens to `.uts`. Use `data-theme="light"` or `"dark"` on that element. Follow the system preference on first use and honor an explicit selection throughout the app. The navy header remains stable. Body surfaces and controls change together. Use the CSS names below to avoid separate per-page palettes.

| Role       | Tokens                                            | Use                                                                                                                    |
| ---------- | ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Identity   | `--navy` #232D4B, `--orange` #E57200              | Header, selected navigation rule and cross-channel trim. Keep orange out of small body text.                           |
| Surfaces   | `--paper`, `--field`, `--wash`, `--selected`      | Page, input, quiet inset, selected record. Use spacing and rules before adding a panel.                                |
| Reading    | `--text`, `--muted`, `--link`                     | Body, secondary context including examples, text actions. Use the same ink for both signs of a point change.           |
| Boundaries | `--line`, `--edge`, `--focus`                     | Separators, field perimeter, visible keyboard ring. The stronger field edge fixes weak contrast in earlier prototypes. |
| Decisions  | `--primary`, `--on-primary`, `--hover`, `--issue` | One primary action per task. Errors and consequential negative actions use the issue color with visible words.         |

Use **Source Sans 3** with Segoe UI, Arial and sans-serif fallbacks. Use regular for text, semibold for labels, actions and selected values, bold for headings. Use tabular numerals for dates, times, points and counts. At a 16px root the scale is 27 for page titles, 21 for sections, 18 for selected lookup values, 16 for body and controls, 15 for secondary details and 14 for counters. Use rem units. Labels stay visible at every size. Avoid truncating the identity, amount or consequence of a decision.

Use 4, 8, 12, 16, 24 and 32px spacing steps. Keep 8px inside control groups, 16px between related fields and 24px between groups. Controls have 8px corners, floating menus 12px. Only floating content gets elevation. A 120ms color transition is enough for state changes. Remove it with reduced motion. No animation delays an action or receipt.

### Shared components

| Pattern           | Contract                                                                                                                                                                       | Where it applies                                                              |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------- |
| Labeled field     | `.field` with `.control`, persistent label, optional hint and linked error. 46px minimum. Examples are placeholders.                                                           | Shift details, account forms, filters, point edits                            |
| Searchable choice | `.picker`, `.lookup`, `.options`. 52px minimum for the two main choices. Use a search glyph on Driver and a trailing chevron on both. Show signed points beside a chosen type. | Driver and DPM type. Share list behavior with other lookups at standard size. |
| Notes             | Three lines, 94px at default scale. Internally scrollable with a visible count out of 250. Optional and initially empty.                                                 | New DPM. One line on who can see notes. Grow at enlarged text sizes.                         |
| Action            | `.action` defaults to a quiet text action. Add `.primary` for the next step, `.outline` for a secondary boundary, `.danger` for destructive operations. 46px minimum.          | Send, approve, confirm, retry, cancel                                         |
| Icon action       | 20px stroke icon in a 44px target. Use an accessible name with the object. Keep the affected amount or action in words when it changes a record.                               | Edit, overflow, show password, theme, previous and next                       |
| Record            | `.ledger.record` is a full-width disclosure with a 62px minimum. Keep amount aligned right and notes in the expanded detail. Directory rows can use 46px.                      | Personal and admin history, directory                                         |
| Batch             | `.scroll` wraps a table with sticky headers and approximately 44px single-line rows. Rows grow as needed.                                                                      | One daily AutoGen preview                                                     |
| Feedback          | `.notice` near the active task, `.error` near the input. Reserve dialogs for decisions that need explicit scope or a discard choice.                                           | Validation, outcomes, conflicts, recovery                                     |

Use your existing Angular building blocks in `src/app/ui` as the starting point. Map the semantics above to form-field, autocomplete, date-picker, button, data-table, collapsible, navbar, modal and confirm-box. Keep the native input or button responsible for keyboard behavior. The reference uses a native date input for portability. Preserve the connected study's calendar with Today, Yesterday and keyboard month navigation. The guide's JS simulates isolated cases. Keep it out of the application bundle.

### Layout and navigation

- Center forms within 960px and wider lists within 1170px. Use 16px minimum phone gutters. Keep keyboard order consistent with reading order. At narrow widths move navigation to a second line or the existing compact menu. Leave theme and account actions reachable.
- Above 784px show date, block, location, start and end together. Below that, give date a row and pair block with location and start with end. Stack the two main choices at 640px and below. Let longer labels wrap and move breakpoints earlier when content needs it.
- **Users, My Drivers, user history and My DPMs** start at 10 entries. Offer 10, 25 and 50 above 680px. Apply filters before paging. Restore the page and focus on return. At 680px and below put secondary details under the name, preserve points on the right and show ten per page. The selected record must stay reachable after reflow.
- **AutoGen** has no search or pagination. Above 640px use remaining height between heading and action for the batch. The guide caps this region to illustrate scrolling. On phones the page scrolls. Show the whole shift, text mapping label and signed numeric suggestion. No “next day” suffix. Use one dated daily confirmation, direct links to exceptions and changes, and an explicit path for a match that cannot be verified.
- **Approvals** contains pending records only. There is no Reviewed tab or shortcut. Read-only manager history lives under My Drivers. Admins use Users and can filter by assignment. Give the driver a direct route to My DPMs. Keep role-specific navigation consistent with access.

Follow the [navigation and access matrix](WORKFLOWS.md#access). Keep the mobile header on two lines while it fits, then switch to a compact menu before any destination clips. Retain the active task label, account identity, role, sign-out and theme access. Back restores the filtered page and focus. For a deep link or changed page size, resolve the page containing the selected ID and reveal it.

## Interaction decisions

**Entry.** Arrow keys navigate a lookup, Enter commits, Escape closes and Tab moves forward. Free text never establishes a driver's identity. Editing a selected label clears the saved ID. Use an authorized distinguishing attribute for duplicate names. Allow selections to wrap, with an accessible Change action if the input cannot show the full choice. Keep the amount visible. Accept typed or pasted 23:15 and 2315 and preserve leading zeros. Display four-digit times and the service date. Clear draft offers Undo. After validation, focus the first issue and retain all valid input. A successful submission means pending review. Show the short reference and event in the receipt. Use “Drivers see these notes after approval. Exports include them.” below Notes.

**Points.** Show +2 pts, −1 pt and 0 pts explicitly. Use a true minus sign, tabular numerals and singular “pt” at ±1. Validate whole-point suggestions and review edits from −50 to +50. A missing value reads “Unavailable”. Keep suggested points separate from the proposed change and actual applied amount. Show the balance impact before committing. One click approves the unchanged suggestion. Confirm a change or denial. Denial discards the proposed edit. An admin reversal keeps the record out of the queue. Denied and hidden records remain read-only. A driver’s stored balance is independent of the current page and six-month window. Use “Approved DPMs entered in the last 6 months” and “Shift date”. Keep a real balance visible when the list is empty.

**Administration.** Use a pencil for edit and an overflow menu for infrequent profile actions. Stage type and group changes with undo, then review and save together. Retain existing values on historical records. Label WhenToWork colors with text and reserve them for mappings. For bulk actions preview eligible accounts, affected balances and records. Require RESET for a bulk reset and the account email for deletion. Keep the confirmation close to the scope. Do not infer delivery from a queued email.

**Dialog accessibility.** Before reusing `ui/modal`, remove the `aria-hidden` ancestor that currently hides the dialog. Expose a named modal with a readable title, scope and actions. Keep background content inert. Verify the accessibility tree and the spoken experience in the Angular build.

**Status and recovery.** Announce ordinary outcomes politely and failures once. Keep actions aligned and preserve input during requests. Return focus to the trigger after cancellation. Keep a keyboard path out of menus and dialogs. Focus Cancel on short confirmations and the title on overflowing ones. Contain focus, repeat the scope by the challenge, suppress held-key repeats and never move an unrelated action under the pointer. Keep the active lookup option outlined in forced colors and announce its name and position.

| Situation                      | Response                                                                                                                                                                 |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Loading or in progress         | Preserve structure, name the action in progress, prevent duplicate activation.                                                                                           |
| Empty list or no matches       | Distinguish no records from a filter with no matches. Offer clear filters when relevant.                                                                                 |
| Definite rejection             | Explain what failed. Restore editing and retain values.                                                                                                                  |
| No receipt                     | Lock the original submission and check status. Replay only the same request with the original ID. Keep unrelated work available.                                                                |
| Stale approval or schedule     | Show the current state, require fresh review and avoid applying a change twice.                                                                                          |
| Session expired                | Keep the intended destination and in-tab draft for the same authorized account. Recheck pending work. Clear confirmations, sign-out state and any other account's draft. |
| Inaccessible or missing record | Give a safe route back to the user's own records. Keep private details off sign-in and error pages.                                                                      |

## Email and Excel

Use a compact navy UTS DPM masthead, thin orange rule, single column, Arial fallback, one clear action and a contact line. Include equivalent plain text. Write “−1 point” and “+2 points” in email. Keep the subject and preheader neutral. See [all five email triggers, links and expiry rules](WORKFLOWS.md#account-access-and-mail).

Use a single worksheet table per export, row-one filters and freeze panes, and a navy header with an orange underline. Freeze the DPM name columns. Alternate white and #EFF4FA rows. Keep times as four-digit text, points numeric and signed, and notes wrapped. Show scope and count above the five-row preview. See [exact columns, IDs and date behavior](WORKFLOWS.md#exports).

## Handoff checks

Run `node docs/design-system/check.cjs` from the project with Playwright and Chromium available. It checks the standalone guide and a sandboxed copy, 320–1280px, both themes, contrast pairs, lookup identity, draft recovery, pagination, batch and decision examples. Set `UTS_PREVIEW` to a new HTML path to write the checked offline version. The bundled Latin variable font comes from `@fontsource-variable/source-sans-3` 6.0.0 under the [SIL Open Font License](design-system/OFL.txt).

Before shipping, check actual focus order, zoom, touch, assistive technology, forced colors, real mail clients and spreadsheet readers. Test both boundaries of the agreed point range and the service behavior in the [acceptance scenarios](HANDOFF.md#acceptance-scenarios). A working example does not establish production support.
