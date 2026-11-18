## Why

Roadmap item 2 (owner-approved 2026-11-17): "Export of a widget's data to CSV and Excel (xlsx). Check the dependency choice with the lead first." A person who sees a number or a chart wants the rows behind it in a spreadsheet, and today the only way is to copy from the screen or to call the run route with a script.

This change is a specification only. It decides the route, what a file holds, how a cell that starts with `=` is kept from becoming a formula, who may export, what is audited and limited, where the button lives, and which library (if any) writes the `.xlsx` file. The last point is **to be confirmed with the lead before any implementation starts**: `design.md` has the comparison with the registry facts and a recommendation.

Read first: `design.md`.

## What Changes

- **API (new):** `POST /api/v1/dashboards/{id}/widgets/{widgetId}/export?format=csv|xlsx`, body `{ filters? }` exactly as the run route takes it. The answer is a file (`Content-Disposition: attachment`, `Cache-Control: no-store`, `nosniff`), not JSON. It runs the widget's query through the same chokepoints as a run (the compiler's hidden-column refusal, the run slots, the source budget, the run deadline, the row cap) and writes the rows the run would return, under the person's dashboard filters. Nothing else is read from the source.
- **Files:** CSV by RFC 4180 (CRLF, quoting) in UTF-8 with a byte-order mark, written in chunks; `.xlsx` as a workbook with one data sheet and a small "About" sheet. Numbers are numbers at full precision, dates are ISO, headers are the widget's labels. A cell that is text and starts with `=`, `+`, `-`, `@`, tab or carriage return is prefixed with a single quote in CSV; in `.xlsx` every text cell is a string cell, so no formula can exist.
- **Who:** `viewer` and above. The export returns no row that the run route does not already return to a viewer (same query, same cap), so a higher role would protect nothing. A separate limit, `RATE_LIMIT_EXPORT` (30 a minute per actor), and an audit row of kind `export` (format and counts, no data) are added instead.
- **Audit:** new kind `export`; migration (next free number, today `0014_audit_export.sql`) and an upgrade fixture, as for `delete`, `chat` and `replace`.
- **UI:** an "Export data" section at the end of the inspector's Query tab with "Download CSV" and "Download Excel". No header icon is added (the designer's header is fixed). **To confirm with the designer.** The download is a `fetch` with the CSRF header or the bearer token, then a Blob link.
- **Docs and tasks:** `docs/api.md`, `docs/configuration.md`, `docs/operations.md`, `docs/security.md`, `docs/threat-model.md`, `docs/ui.md`, `CHANGELOG.md` (tasks, written with the implementation); `tasks.md` splits the work into a backend and a frontend pull request.

## Capabilities

### New Capabilities

- `widget-export`: the route, what is exported, the CSV and `.xlsx` formats, the formula guard, the file name and headers, truncation, memory, and the errors.

### Modified Capabilities

`roles` (the permission row), `audit-log` (kind `export`), `rate-limits` (`RATE_LIMIT_EXPORT`, exports use the run slots and the source budget), `metrics` (label values), `widget-inspector` (the Export section). All are ADDED requirements, so this change does not collide with the open changes that MODIFY the permission table and the audit kinds.

## Impact

- Backend (when built): new `api/export.ts`, `export/csv.ts`, `export/xlsx.ts`, `export/filename.ts`; the run route's shared part (`executeWidget`) is extracted from `api/dashboards.ts` so the two routes cannot drift; `auth/roles.ts` (one row), `api/index.ts` (the rate window), `limits/index.ts`, `config.ts` (`RATE_LIMIT_EXPORT`), `metrics.ts`, `api/runs.ts` (`KINDS`), `api/access.ts` (`AuditEntry.kind`), `api/budgets.ts` (the kind of the rejected row), `api/openapi.ts`, migration and fixture.
- Frontend (when built): `api.ts` (a call that returns a Blob), `canvas/query-tab.tsx` (the section), `messages.ts`, tests.
- Dependencies: none if the recommendation (a writer on `node:zlib`) is confirmed; otherwise one runtime dependency of the backend, named in `design.md`.
- New variable: `RATE_LIMIT_EXPORT`. No new setting.

## Out of scope

- Exporting more rows than a run returns (an `EXPORT_MAX_ROWS`, lifting the widget's `limit`), exporting a whole dashboard, a scheduled or e-mailed export, PDF or image export, `.xls`, JSON, Parquet.
- A Settings switch "Allow export" (it would not stop a viewer who can run the widget; see decision 4).
- The comparison fields of a KPI card, the "Other" fold of a bar chart and the sort a person made in the table (view state): the file holds the rows of the query.
- Readable column labels for charts (a catalog change): chart columns keep their aliases, as the chart's own table view does.
