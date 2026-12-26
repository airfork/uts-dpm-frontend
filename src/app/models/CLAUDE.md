# Models

TypeScript interfaces and DTOs for API contracts and data types.

## Files

| File                     | What                                          | When to read             |
| ------------------------ | --------------------------------------------- | ------------------------ |
| `user-data.ts`           | User data interface with role and permissions | User data structure      |
| `user-detail-dto.ts`     | User detail response DTO                      | User detail API response |
| `get-user-detail-dto.ts` | User detail request parameters                | User detail API request  |
| `create-user-dto.ts`     | User creation request DTO                     | Creating users           |
| `username-dto.ts`        | Username lookup DTO                           | Username queries         |
| `dpm-type.ts`            | DPM type with group and point value           | DPM type structure       |
| `dpm-detail-dto.ts`      | DPM detail response DTO                       | DPM detail API response  |
| `dpm-detail-page.ts`     | Paginated DPM list response                   | DPM pagination           |
| `home-dpm-dto.ts`        | Home page DPM display DTO                     | Home page DPMs           |
| `manual.ts`              | ID-based entry and submission receipts        | Creating DPMs            |
| `report.ts`              | Filters and server-authorized previews        | Excel exports            |
| `review.ts`              | Queue, review snapshots and decision receipts | Reviewing DPMs           |
| `history.ts`             | Balance and recent DPMs                       | Personal history         |
| `catalog.ts`             | Ordered catalog, drafts and receipts          | Updating DPM types       |
| `approval-dpm-dto.ts`    | DPM approval data DTO                         | Approval workflow        |
| `approval-dpm-page.ts`   | Paginated approval list response              | Approval pagination      |
| `autogen.ts`             | Reviewed batch, choices and receipts          | Bulk DPM creation        |
| `get-dpm-colors.ts`      | DPM color configuration                       | Color customization      |
| `token-payload.ts`       | JWT token payload interface                   | Token parsing            |
| `change-password-dto.ts` | Password change request DTO                   | Password updates         |
| `user.ts`                | Base user interface                           | User type definition     |
