## Context

Issue #747 (designer). The Figma component is `ActivityRow` (`kind=header | row`), and the screens are "Settings · Activity · Light / Dark · 1440". The API is `audit-log` "Reading the log":

- `GET /api/v1/runs?limit&before&dashboardId&kind` is `admin` only (`roles`), newest first by `at`, then `id`.
- `next` is the id to pass as `before`.
- The entries carry `actor` (`roles`), `displaySql` (`query-dialects`) and `traceId` (from the route).

## Decisions

1. **Two read-only fields (owner, 27 Nov).**
   - `reason` is stored with the entry: the run path knows the class when it writes a `rejected` entry, and the class cannot be recovered later.
   - `widgetTitle` is resolved when the log is read, from the dashboard's current version, in the query of the page. That is the smallest way: no column, no migration, and old entries get a title too. The cost is that a renamed widget shows its new name, and a removed widget shows its id.
2. **Dashboard titles come from the filter's list.** The admin's `GET /api/v1/dashboards` (all pages) fills the "All dashboards" Select. Its titles also name the Dashboard column. A `dashboardId` missing from it (the dashboard was deleted) reads "Deleted dashboard" in `text-muted`; "—" stays for an entry with no dashboard, so the two cases differ (designer, #747). There is no read per row.
3. **Filters reset paging.** A change of either Select drops the loaded pages and reads from the first page with the new `kind` and `dashboardId`. "Load older events" passes the same filters with `before`.
4. **Only listed fields reach the page.** The row and the details render a fixed set of fields, not the whole entry. So a field added to the API later does not appear by accident, and `actor.id` never shows. The audit log by spec holds no secret, sample value or address, and the tab adds nothing from elsewhere.
5. **Settings layout.** Activity is the last tab of the Settings tab bar of `settings-page-layout` (#744). Its toolbar row is the one of `app-navigation` "List page layout", the first row of the tab's content.
6. **Only failures are red (designer, #747).** `error`, `failed`, `timeout`, `unreachable` and `refused` are `status-error`. "Rejected: <reason>" stays neutral: nothing broke, a rule worked. The set is a fixed list in the texts module, not a guess from the word.
7. **Copy SQL** copies `displaySql`, the text shown, as the Query tab's Copy SQL does with what it shows.
