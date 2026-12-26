# Users and My Drivers directory

The same directory opens profiles for admins and read-only staff history for managers.
Load the roster from RosterService. Keep search, page and the selected account in the
owner-bound directory task. Never put a search term in a URL or persistent storage.

| File                           | Responsibility                                                                        |
| ------------------------------ | ------------------------------------------------------------------------------------- |
| `users-list.component.ts`      | Refresh scoped data, filter before paging, restore position and handle admin actions. |
| `users-list.component.html`    | Link to profiles or history, show filters, mount the admin form and confirmations.    |
| `users-list.component.css`     | Arrange secondary details below the name at 680px and narrower.                       |
| `users-list.component.spec.ts` | Exercise access loss, stale responses, paging, keyboard focus and create choices.     |

Run `npm run test:headless -- --include=src/app/users/users-list/users-list.component.spec.ts --no-progress` for the directory tests.
