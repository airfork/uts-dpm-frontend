# UTS DPM

**December 25, 2026 · Redesign handoff · Ready for implementation planning**

## Register

product

## Product purpose

UTS DPM is an internal tool for University Transit Service at the University of Virginia. A supervisor can record a shift event while working dispatch. A reviewer can see exactly how a decision will affect a driver. A driver can understand a balance and ask about a specific DPM. An analyst can verify what will leave the app.

## Users

| Person | First task | What matters |
| --- | --- | --- |
| Driver | My DPMs | Check a balance, even with no recent entries. Open the exact event from an email. |
| Supervisor | New DPM | Record a shift quickly and know it reached the queue. Review the daily WhenToWork batch. |
| Manager | Approvals | Review assigned people, answer questions in My Drivers and export scoped records. |
| Admin | Approvals | Review across UTS or focus on assigned people. Maintain users, balances and types. Correct mistakes safely. |
| Analyst | Exports | Verify complete reports. Retain supervisor submission tasks. |

All roles can receive DPMs. Staff have personal history under Account. A person's operational responsibilities may differ from their permission level. An admin may manage drivers directly. Keep technical oversight separate from operational roles.

## Brand personality

Calm, direct and compact. UTS has its own identity within UVA. Use the UTS DPM wordmark, navy, restrained orange and Source Sans 3. Preserve the small bus on sign-in and support both themes throughout.

## Anti-references

Avoid official university marks, the Rotunda, UVA Transit branding, generic dashboards, greeting banners, ornamental panels and unrelated palettes.

## Design principles

- Put the frequent task first. Require confirmation where a decision changes, discards or removes something consequential.
- Keep the person, event, signed impact and scope legible on a phone, including during interruption and with enlarged text.
- Preserve valid work. Tell people precisely what was saved, what is pending and what they can do next.
- Distinguish a balance from recent activity, a shift from its entry date and a historical record from today's configuration.
- Keep the existing Angular and Kotlin applications. Validate the decisions across frontend, service, storage and communications before relying on them.

## Reading order

| Reference | Authority |
| --- | --- |
| [Workflow specification](WORKFLOWS.md) | Roles, policies, outcomes, exceptions, messages and export contracts. Use this to resolve differences in earlier examples. |
| [Design system](DESIGN.md) · [Visual examples](design-system/index.html) · [Tokens](design-system/system.css) | Presentation, interaction patterns, keyboard and responsive rules. CSS owns token values. Examples use fictional data. |
| [Implementation handoff](HANDOFF.md) | Dependencies, scenarios to exercise together, baseline and release checks. No production changes are included. |
| [Independent review](reviews/2026-12-25-uts-dpm/README.md) · [Study archive](superpowers/plans/2026-12-22-transit-design-study.md) | Evidence, earlier alternatives, screenshots and replay instructions. Older demos can exhibit the defects under discussion. |

The [root reference](../DESIGN_SYSTEM.md) is legacy documentation. The workflow and handoff documents are sufficient to understand the decisions without the previous chat or a private scratch directory.
