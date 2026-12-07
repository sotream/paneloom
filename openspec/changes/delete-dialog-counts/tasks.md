## 1. Backend

- [ ] 1.1 `GET /dashboards/{id}/job-counts` and `GET /sources/{id}/job-counts` answering `{ alerts, reports }`, with the checks and the predicate of `jobs-api`, "Job counts for the delete dialogs".
- [ ] 1.2 Add both routes to the OpenAPI document (the route-to-document test must pass).

## 2. Frontend

- [ ] 2.1 `api.ts`: `dashboardJobCounts(id)` and `sourceJobCounts(id)`.
- [ ] 2.2 One helper for the plural text ("1 alert", "2 alerts", zero left out, the joins of `dialog-notice` and `source-delete-cascade`).
- [ ] 2.3 Dashboard dialog (`Dashboards.tsx` card menu and `dashboard-header.tsx` page menu): start the count read when the ⋯ menu opens; after the click on Delete wait at most 500 ms for it; open with today’s text on none, failure or timeout and never change the text once shown.
- [ ] 2.4 Source dialog (`Sources.tsx`): start the count read when the ⋯ menu of the row opens; the dialog still waits for its list of dashboards as today, and for the counts at most 500 ms after the click; the job sentence after the titles (inline or list) and before the connection or data sentence.
- [ ] 2.5 Storybook: the dashboard and source dialog stories with counts and without.

## 3. Checks

- [ ] 3.1 `pnpm -r typecheck`, lint, unit tests, storybook build.
- [ ] 3.2 The tester’s black-box suite: counts by role and access (editor without `edit` on a restricted dashboard, admin), plurals, zero left out, failed count.
- [ ] 3.3 Remove the worktree and the branch after the merge.
