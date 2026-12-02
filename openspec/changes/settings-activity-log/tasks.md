Spec first. The code follows after `settings-page-layout` is built, one commit per task, with no AI attribution. The backend group comes first and is its own pull request.

## 1. Spec

- [ ] 1.1 This change: proposal, design, tasks, deltas (spec only)

## 1b. Backend (read-only fields, owner decision 27 Nov)

- [ ] 1b.1 Migration (next free number): nullable `audit.reason text CHECK (reason IN ('budget_exceeded', 'query_rejected'))`, additive; the fixture of the store before it, its README paragraph and `upgrade-<N-1>.integration.test.ts` by the newest-1 rule of `internal-store`
- [ ] 1b.2 The run and export paths (`insertAudit` callers that write `rejected`): pass the class as `reason`. Unit tests: a spent budget → `budget_exceeded`; a compiler refusal → `query_rejected`; other statuses have none
- [ ] 1b.3 `api/runs.ts`: return `reason` when set; resolve `widgetTitle` in the page's query from the dashboard's current version (a join, not a read per entry), leaving the key out when the dashboard or widget is gone. Tests for each scenario of the two `audit-log` requirements
- [ ] 1b.4 `api/openapi.ts`, `docs/api.md`

## 2. Component (design-system)

- [ ] 2.1 `ActivityRow` (`kind=header | row`): the columns and widths of "The Activity list", a two-line Event cell, the chevron as an `IconButton` with `aria-expanded`, and the details slot on `surface-sunken`; table semantics as the job rows have; stories in light and dark; axe test

## 3. Frontend

- [ ] 3.1 `api.ts`: a read-only `ActivityEntry` with the field names of `audit-log` and `roles` (with `reason` and `widgetTitle`); `listActivity({ before, kind, dashboardId })` with `limit=50`
- [ ] 3.2 `activity-texts.ts` (or `job-texts.ts`): the kind words, By, Status (with the fixed set of failure statuses in `status-error`), Dashboard ("Deleted dashboard" muted, "—" for none), Took, day headings in the viewer's zone. Unit tests for each scenario of "The Activity list" and "The event column"
- [ ] 3.3 `screens/Activity.tsx`: the toolbar row with the two `Select`s, the list with paging by `before`, the details with "Copy SQL", "No events match these filters" and "Clear filters", "No events yet.", the failure `Notice` "The activity could not be loaded." with "Try again"
- [ ] 3.4 `screens/Settings.tsx` and the router: the tab "Activity" last in the tab bar, admin only; `#/settings/activity` is not found for other roles and sends no request
- [ ] 3.5 `docs/ui.md` (Activity), `CHANGELOG.md`
- [ ] 3.6 `pnpm check`, then the tester browser suites with `A11Y_BROWSER`; look for orphaned `cli.js serve` processes after the run

## 4. Tests (tester agent, from the specs only)

- [ ] 4.0 Black-box API tests for `audit-log` "A rejected entry names its reason" and "An entry names its widget", and the upgrade from the fixture
- [ ] 4.1 Black-box tests for every scenario of `activity-log` on a test server with entries of several kinds (no billed model call: use the fixture model)
- [ ] 4.2 The "Nothing secret" scenario with the canaries of `audit-log` and a token value; an editor and a viewer get not-found and no `/runs` request
- [ ] 4.3 Browser: the column widths at 1440 px, light and dark, axe with a row open, "Copy SQL" with the clipboard permission
- [ ] 4.4 A bug found is an `it.fails("BUG: ...")` test, reported back; no implementation code is changed by the tester
