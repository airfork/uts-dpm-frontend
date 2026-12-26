# Users Module

Admins manage profiles at `/users`. Managers use `/drivers` and `/drivers/:id` with the same directory and history components. Keep private profiles and reassignment under the admin guard. Use `RosterService` for current assignments, staff history and transfer receipts.

## Directories

| Directory         | What                                  | When to read                       |
| ----------------- | ------------------------------------- | ---------------------------------- |
| `users/`          | Users wrapper component               | User section layout                |
| `users-list/`     | Paginated user table                  | User listing, pagination           |
| `staff-history/`  | Scoped DPM ledger and saved record    | Manager view and admin DPMs tab    |
| `transfer/`       | Review, execute and recover transfers | Reassignment and reviewer demotion |
| `point-balances/` | Admin jobs and recovery               | Resets, balance mail and deletion  |
| `user-detail/`    | User profile with DPM history tabs    | Viewing user details               |
| `user-form/`      | User create/edit form                 | User CRUD operations               |
| `shared/`         | Shared user types and utilities       | Reusable user logic                |
