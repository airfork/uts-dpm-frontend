# User Detail Component

Admin profiles retain `?tab=info`, `?tab=detail-actions` and `?tab=dpms`. A `dpm` query opens the shared staff history while an unsaved profile draft remains mounted. Clear private details on lost access or restored pages and fetch a fresh profile before rendering again.

| File                            | Responsibility                                                                     |
| ------------------------------- | ---------------------------------------------------------------------------------- |
| `user-detail.component.ts`      | Profile reads, access confirmation, tab routing and deletion guard                 |
| `user-detail.component.html`    | Profile, staff history, transfers and account actions                              |
| `user-detail.component.css`     | Layout and keyboard tab styling                                                    |
| `user-detail.component.spec.ts` | HTTP and interaction tests for account changes, revisions, access loss and history |

Use `/users/:managerId/reassign?only=:id` for a single reassignment and `/users/:id/reassign` to reassign reports, end review rights or recover a transfer. The server count includes self-assignment.

On Actions, link to `/users/point-balances?email=:id` or `/users/point-balances?delete=:id`. Omit deletion for the signed-in admin. Even with reports, the job page reviews deletion and transfers any surviving reports in the same operation. The profile confirmation dialog is only for account access links.
