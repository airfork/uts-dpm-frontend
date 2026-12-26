# DPM types

The admin editor stages changes locally until review. Keep edits, removals and moves tied to stable IDs. Temporary IDs remain in this tab. Keep the original catalog for comparisons when another editor saves.

| File                                             | Purpose                                                                      |
| ------------------------------------------------ | ---------------------------------------------------------------------------- |
| `catalog.ts`                                     | Validation, mapping losses, ordered comparisons and conflict resolution      |
| `edit-dpms.component.ts`                         | Draft, undo, recovery and registration followed by a confirmed save          |
| `edit-dpms.component.html`                       | Group and type list, native position and color controls, review and receipts |
| `edit-dpms.component.css`                        | Responsive layout using the shared design tokens                             |
| `catalog.spec.ts`, `edit-dpms.component.spec.ts` | Merge and editor regressions                                                 |

The contract lives in `../../models/catalog.ts`. `../../services/dpm.service.ts` separates manual entry list reads from catalog requests.
