# Exports

The legacy `/datagen` bookmark opens Exports for Admin, Analyst and Manager.
See [WORKFLOWS](../../../../docs/WORKFLOWS.md#exports) for the report contract.

| File                        | Responsibility                                                                                                                    |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `datagen.component.ts`      | Preserve raw settings in the current account's in-tab task, cancel obsolete requests and bind file release to a reviewed preview. |
| `datagen.component.html`    | Choose a workbook, check the interpreted scope and dates, inspect sample rows and disclose the ordered columns.                   |
| `datagen.component.css`     | Keep dates, points and identity visible across widths using the shared theme.                                                     |
| `datagen.component.spec.ts` | Exercise the screen and its HTTP service, including unfinished input, expired previews and error recovery.                        |

The server chooses the scope, interprets Eastern presets and supplies the filename.
Only valid Custom dates may turn into bounds. A partial edit invalidates the report even if the other bound is valid.
Never persist a snapshot or its sample. A replacement preview requires another explicit download.
