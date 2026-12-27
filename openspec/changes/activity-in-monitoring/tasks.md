## 1. API

- [ ] 1.1 `packages/backend/src/api/runs.ts`: `sourceId` query parameter, same shape as `dashboardId`. Add it to `openapi.ts` (`/api/v1/runs` query) and `docs/api.md`. Integration test beside `runs-widget-title.integration.test.ts`.

## 2. Place

- [ ] 2.1 `packages/frontend/src/router.ts`: `alerts` tab `activity` with optional `?source=`; remove `activity` from `SETTINGS_TABS`; `legacyTarget` sends `#/settings/activity` to `#/alerts/activity`. Update `test/router.test.ts`.
- [ ] 2.2 `screens/Alerts.tsx`: third tab "Activity" for `admin` only, not-found for others (no request); Alerts and Reports reads are not sent on it; the tab counts stay. `screens/Settings.tsx`: remove the tab.

## 3. Log

- [ ] 3.1 `api.ts`: `sourceId` in `ActivityEntry` and `listActivity`.
- [ ] 3.2 `activity-texts.ts`: line 1 names, the second-line table of `design.md`, the Where cell (with the name from the text for deletions). Unit tests for each row of the table.
- [ ] 3.3 `screens/Activity.tsx`: load sources (`listSources`) with the dashboards; the "Where" filter with two groups; initial source from the route. `packages/design-system/src/ActivityRow.tsx`: header "Where". Check `SearchableSelect` draws no heading for an empty group; fix there if it does.
- [ ] 3.4 `screens/Sources.tsx`: menu item "Activity" after "Access…", before the divider. Update `test/sources.test.tsx`, `test/activity.test.tsx`.

## 4. Check

- [ ] 4.1 `docs/ui.md` "Activity" and the source card menu. Run the `verify` skill, including the tester activity suites that open `#/settings/activity`.
