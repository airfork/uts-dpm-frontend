# User Form Component

The directory provides eligible roster entries for creation. The shared identity lookup binds an explicit numeric manager ID and drops a selection that disappears from the roster. Preserve other draft fields when the roster changes.

The editor sends a partial PATCH. Include the original address revision for an email edit and the original profile revision for a role edit. Assignment changes and loss of review rights belong to the transfer page. A profile refresh during access review must preserve an in-progress draft and its original revisions.

| File                          | Responsibility                                               |
| ----------------------------- | ------------------------------------------------------------ |
| `user-form.component.ts`      | Validation, eligible choices, draft baseline and submissions |
| `user-form.component.html`    | Shared lookup, editable fields and linked errors             |
| `user-form.component.css`     | Responsive form layout                                       |
| `user-form.component.spec.ts` | Creation, editing, validation and stale choice tests         |
