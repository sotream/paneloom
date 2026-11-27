## Context

Issue #747 (designer). The Figma component is `ActivityRow` (`kind=header | row`), and the screens are "Settings · Activity · Light / Dark · 1440". The API is `audit-log` "Reading the log":

- `GET /api/v1/runs?limit&before&dashboardId&kind` is `admin` only (`roles`), newest first by `at`, then `id`.
- `next` is the id to pass as `before`.
- The entries carry `actor` (`roles`), `displaySql` (`query-dialects`) and `traceId` (from the route).

## Decisions

1. **Two read-only fields (owner, 27 Nov).**
   - `reason` is stored with the entry: the run path knows the class when it writes a `rejected` entry, and the class cannot be recovered later.
   - `widgetTitle` is resolved when the log is read, from the dashboard's current version, in the query of the page. That is the smallest way: no column, no migration, and old entries get a title too. The cost is that a renamed widget shows its new name, and a removed widget shows its id.
2. **Dashboard titles come from the filter's list.** The admin's `GET /api/v1/dashboards` (all pages) fills the "All dashboards" Select. Its titles also name the Dashboard column. A dashboard missing from it (deleted) is "—". There is no read per row.
3. **Filters reset paging.** A change of either Select drops the loaded pages and reads from the first page with the new `kind` and `dashboardId`. "Load older events" passes the same filters with `before`.
4. **Only listed fields reach the page.** The row and the details render a fixed set of fields, not the whole entry. So a field added to the API later does not appear by accident, and `actor.id` never shows. The audit log by spec holds no secret, sample value or address, and the tab adds nothing from elsewhere.
5. **Settings layout.** The toolbar row is the one of `list-page-layout`, placed at the top of the tab's content. Settings' header and tab placement stay as that change leaves them, until the designer answers its open question 1.
6. **Copy SQL** copies `displaySql`, the text shown, as the Query tab's Copy SQL does with what it shows.
