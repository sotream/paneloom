## Why

Deleting a dashboard or a source also deletes its alerts and reports, but the dialogs do not say so. People could stop getting notifications without knowing why. Issue #931 (https://github.com/sotream/paneloom/issues/931) by the designer.

## What Changes

- The dashboard delete dialog names how many alerts and reports go with the dashboard.
- The source delete dialog says, after the list of dashboards, how many alerts and reports of those dashboards go too.
- A count of zero is left out. With no alerts or reports, or if the counts cannot be loaded, the text stays as today.
- Two read-only routes give the counts: `GET /dashboards/{id}/job-counts` and `GET /sources/{id}/job-counts`.
- `source-delete-cascade` no longer says the job text is "pending for the designer".

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `dialog-notice`: the dashboard body of "The danger dialog".
- `source-delete-cascade`: "Deletion dialog" and "Deleting a source deletes the jobs of its dashboards".
- `jobs-api`: adds "Job counts for the delete dialogs".

## Impact

Frontend: `Dashboards.tsx`, `dashboard-header.tsx` (dashboard dialog), `Sources.tsx` (source dialog), `api.ts`. Backend: two GET routes and the OpenAPI document. No schema change, no write path. Counts follow the access rule of the job lists, see design.md.
