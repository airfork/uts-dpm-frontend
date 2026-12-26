# DPMs Module

DPM (Driver Performance Marker) management features including creation, editing, approval, and viewing.

## Files

| File                      | What                                           | When to read                    |
| ------------------------- | ---------------------------------------------- | ------------------------------- |
| `dpms.routes.ts`          | DPM module routing configuration               | Adding DPM routes, route guards |
| `mixed-date.directive.ts` | Date input directive for flexible date parsing | Date input issues               |

## Directories

| Directory    | What                                    | When to read                 |
| ------------ | --------------------------------------- | ---------------------------- |
| `home/`      | User's DPM list with expandable details | Viewing user's own DPMs      |
| `dpm-page/`  | Entry and admin catalog route           | Creating new DPMs            |
| `new-dpm/`   | New DPM form component                  | DPM form fields, validation  |
| `edit-dpms/` | Ordered catalog with review and undo    | Admin DPM type configuration |
| `approvals/` | DPM approval queue for managers         | Approving/denying DPMs       |
| `autogen/`   | Daily shift review and batch receipts   | Batch DPM operations         |
| `datagen/`   | Authorized DPM and user balance exports | Previewing Excel reports     |
| `dpms/`      | DPMs wrapper component                  | DPM section layout           |
| `shared/`    | Shared DPM utilities and form helpers   | DPM form utilities           |
