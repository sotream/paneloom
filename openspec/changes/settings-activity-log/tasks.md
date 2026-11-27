Spec first. The code follows after `list-page-layout` is merged, one commit per task, with no AI attribution. No backend change.

## 1. Spec

- [ ] 1.1 This change: proposal, design, tasks, deltas (spec only)

## 2. Component (design-system)

- [ ] 2.1 `ActivityRow` (`kind=header | row`): the columns and widths of "The Activity list", a two-line Event cell, the chevron as an `IconButton` with `aria-expanded`, and the details slot on `surface-sunken`; table semantics as the job rows have; stories in light and dark; axe test

## 3. Frontend

- [ ] 3.1 `api.ts`: a read-only `ActivityEntry` with the field names of `audit-log` and `roles`; `listActivity({ before, kind, dashboardId })` with `limit=50`
- [ ] 3.2 `activity-texts.ts` (or `job-texts.ts`): the kind words, By, Status, Took, day headings in the viewer's zone. Unit tests for each scenario of "The Activity list" and "The event column"
- [ ] 3.3 `screens/Activity.tsx`: the toolbar row with the two `Select`s, the list with paging by `before`, the details with "Copy SQL", "No events match these filters." and "Clear filters", "No events yet.", the failure `Notice` with "Try again"
- [ ] 3.4 `screens/Settings.tsx` and the router: the tab "Activity" last, admin only; `#/settings/activity` is not found for other roles and sends no request
- [ ] 3.5 `docs/ui.md` (Activity), `CHANGELOG.md`
- [ ] 3.6 `pnpm check`, then the tester browser suites with `A11Y_BROWSER`; look for orphaned `cli.js serve` processes after the run

## 4. Tests (tester agent, from the specs only)

- [ ] 4.1 Black-box tests for every scenario of `activity-log` on a test server with entries of several kinds (no billed model call: use the fixture model)
- [ ] 4.2 The "Nothing secret" scenario with the canaries of `audit-log` and a token value; an editor and a viewer get not-found and no `/runs` request
- [ ] 4.3 Browser: the column widths at 1440 px, light and dark, axe with a row open, "Copy SQL" with the clipboard permission
- [ ] 4.4 A bug found is an `it.fails("BUG: ...")` test, reported back; no implementation code is changed by the tester
