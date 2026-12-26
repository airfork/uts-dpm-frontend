# AutoGen

One daily WhenToWork batch for authorized staff. See [the workflow](../../../../docs/WORKFLOWS.md#autogen) and [paired acceptance checks](../../../../docs/HANDOFF.md#4-a-daily-batch-is-fully-accounted-for).

- `autogen.component.ts`, template and styles handle review, confirmation, recovery and committed results. Keep in-tab unsent work in the authorized AutoGen task. Never store private shift data in browser storage.
- `batch-review.ts` compares snapshots by company and shift identity. Keep removed mappings visible even when all affected shifts are excluded.
- `match-dialog.component.ts` resolves a WhenToWork employee ID across all their shifts. Names are suggestions. Only admins can replace confirmed links.
- `../../services/autogen.service.ts` checks the original request and response before execution. Registration alone writes no events. Only an explicit confirmation can execute a command.
- `autogen.component.spec.ts` covers the Angular flow. Use synthetic feeds in the paired tests. Never request live shifts to validate a change.
